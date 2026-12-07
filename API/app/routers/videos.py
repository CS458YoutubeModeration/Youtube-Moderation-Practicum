# app/routers/videos.py
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.models import (
    Account,
    Comment,
    Video,
    WorkspaceCommentState,
    WorkspaceVideoState,
)
from app.db.schemas.video import (
    PaginatedVideosResponse,
    VideoResponse,
)
from app.services.workspace_access import get_accessible_channel_ids
from app.services.permission_service import require_channel_permission
from app.services.ModLogService import (
    VIDEO_EXCLUDED,
    VIDEO_INCLUDED,
    log_action,
)

router = APIRouter(
    prefix="/videos",
    tags=["Videos"],
)


class VideoUpdate(BaseModel):
    is_excluded: bool


def _get_channel_access(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> list[str]:
    try:
        return get_accessible_channel_ids(
            db,
            account_id,
            workspace_id,
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=403,
            detail=str(exc),
        ) from exc


def _split_filter_terms(value: str | None) -> list[str]:
    if not value:
        return []

    return [
        term.strip()
        for term in value.split(",")
        if term.strip()
    ]


def _serialize_video(
    video: Video,
    is_excluded: bool,
    comments_collected_count: int = 0,
    comments_unreviewed_count: int = 0,
    comments_flagged_count: int = 0,
) -> dict:
    data = {
        column.key: getattr(video, column.key)
        for column in Video.__table__.columns
    }
    data["is_excluded"] = is_excluded
    data["comments_collected_count"] = comments_collected_count
    data["comments_unreviewed_count"] = comments_unreviewed_count
    data["comments_flagged_count"] = comments_flagged_count
    return data


def _video_with_workspace_state(workspace_id: int):
    return (
        select(
            Video,
            func.coalesce(
                WorkspaceVideoState.is_excluded,
                False,
            ).label("is_excluded"),
        )
        .outerjoin(
            WorkspaceVideoState,
            and_(
                WorkspaceVideoState.video_id == Video.id,
                WorkspaceVideoState.workspace_id == workspace_id,
            ),
        )
    )


def _comment_counts_for_videos(
    db: Session,
    workspace_id: int,
    video_ids: list[str],
) -> dict[str, tuple[int, int, int]]:
    if not video_ids:
        return {}

    rows = db.execute(
        select(
            Comment.video_id,
            func.count(Comment.id),
            func.sum(
                case(
                    (
                        func.coalesce(
                            WorkspaceCommentState.is_reviewed,
                            False,
                        ).is_(False),
                        1,
                    ),
                    else_=0,
                )
            ),
            func.sum(
                case(
                    (
                        func.coalesce(
                            WorkspaceCommentState.needs_review,
                            False,
                        ).is_(True),
                        1,
                    ),
                    else_=0,
                )
            ),
        )
        .select_from(Comment)
        .outerjoin(
            WorkspaceCommentState,
            and_(
                WorkspaceCommentState.comment_id == Comment.id,
                WorkspaceCommentState.workspace_id == workspace_id,
            ),
        )
        .where(Comment.video_id.in_(video_ids))
        .group_by(Comment.video_id)
    ).all()

    return {
        video_id: (
            collected_count or 0,
            unreviewed_count or 0,
            flagged_count or 0,
        )
        for (
            video_id,
            collected_count,
            unreviewed_count,
            flagged_count,
        ) in rows
    }


@router.get(
    "/",
    response_model=PaginatedVideosResponse,
)
def get_videos(
    workspace_id: int = Query(...),

    ch: str | None = None,
    q: str | None = None,
    title_operator: Literal["AND", "OR", "NOT"] = "OR",
    title_case_sensitive: bool = False,

    sort: Literal[
        "newest",
        "oldest",
        "views",
        "likes",
    ] = "newest",

    visibility: Literal[
        "all",
        "public",
        "unlisted",
        "private",
        "unknown",
    ] = "all",

    excluded: bool | None = None,

    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=100),

    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_channel_access(
        db,
        current_account.account_id,
        workspace_id,
    )

    query = _video_with_workspace_state(workspace_id)

    query = query.where(
        Video.channel_id.in_(accessible_channel_ids)
    )

    if ch:
        query = query.where(Video.channel_id == ch)

    title_terms = _split_filter_terms(q)

    if title_terms:
        title_conditions = []

        for term in title_terms:
            title_column = func.coalesce(Video.title, "")
            pattern = f"%{term}%"

            condition = (
                title_column.like(pattern)
                if title_case_sensitive
                else title_column.ilike(pattern)
            )

            title_conditions.append(condition)

        if title_operator == "AND":
            query = query.where(*title_conditions)
        elif title_operator == "NOT":
            query = query.where(~or_(*title_conditions))
        else:
            query = query.where(or_(*title_conditions))

    if visibility == "unknown":
        query = query.where(
            Video.privacy_status.is_(None)
        )
    elif visibility != "all":
        query = query.where(
            Video.privacy_status == visibility
        )

    if excluded is not None:
        query = query.where(
            func.coalesce(
                WorkspaceVideoState.is_excluded,
                False,
            ) == excluded
        )

    count_query = (
        select(func.count())
        .select_from(query.order_by(None).subquery())
    )

    total = db.scalar(count_query) or 0

    sort_columns = {
        "newest": Video.published_at.desc().nullslast(),
        "oldest": Video.published_at.asc().nullslast(),
        "views": Video.view_count.desc().nullslast(),
        "likes": Video.like_count.desc().nullslast(),
    }

    query = query.order_by(
        sort_columns[sort],
        Video.id.asc(),
    )

    offset = (page - 1) * page_size

    rows = db.execute(
        query.offset(offset).limit(page_size)
    ).all()
    comment_counts = _comment_counts_for_videos(
        db,
        workspace_id,
        [video.id for video, _ in rows],
    )

    items = [
        _serialize_video(
            video,
            is_excluded,
            *comment_counts.get(video.id, (0, 0, 0)),
        )
        for video, is_excluded in rows
    ]

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (
            (total + page_size - 1) // page_size
        ),
    }


@router.get(
    "/{video_id}",
    response_model=VideoResponse,
)
def get_video(
    video_id: str,
    workspace_id: int = Query(...),

    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_channel_access(
        db,
        current_account.account_id,
        workspace_id,
    )

    query = _video_with_workspace_state(workspace_id).where(
        Video.id == video_id,
        Video.channel_id.in_(accessible_channel_ids),
    )

    row = db.execute(query).one_or_none()

    if row is None:
        raise HTTPException(
            status_code=404,
            detail="Video not found",
        )

    video, is_excluded = row
    comment_counts = _comment_counts_for_videos(
        db,
        workspace_id,
        [video.id],
    ).get(video.id, (0, 0, 0))

    return _serialize_video(
        video,
        is_excluded,
        *comment_counts,
    )


@router.patch(
    "/{video_id}",
    response_model=VideoResponse,
)
def update_video(
    video_id: str,
    update: VideoUpdate,
    workspace_id: int = Query(...),

    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_channel_access(
        db,
        current_account.account_id,
        workspace_id,
    )

    video = db.scalar(
        select(Video).where(
            Video.id == video_id,
            Video.channel_id.in_(accessible_channel_ids),
        )
    )

    if video is None:
        raise HTTPException(
            status_code=404,
            detail="Video not found",
        )

    try:
        require_channel_permission(
            db,
            current_account.account_id,
            workspace_id,
            video.channel_id,
            "exclude_videos",
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    state = db.scalar(
        select(WorkspaceVideoState).where(
            WorkspaceVideoState.workspace_id == workspace_id,
            WorkspaceVideoState.video_id == video_id,
        )
    )

    was_excluded = bool(state.is_excluded) if state is not None else False

    if state is None:
        state = WorkspaceVideoState(
            workspace_id=workspace_id,
            video_id=video_id,
            is_excluded=update.is_excluded,
        )
        db.add(state)
    else:
        state.is_excluded = update.is_excluded

    if was_excluded != update.is_excluded:
        title = video.title or video.id
        log_action(
            db,
            action=VIDEO_EXCLUDED if update.is_excluded else VIDEO_INCLUDED,
            content=(
                f'{"Excluded" if update.is_excluded else "Included"} '
                f'video "{title}"'
            ),
            workspace_id=workspace_id,
            account_id=current_account.account_id,
            details={
                "video_ids": [video.id],
                "videos": [{
                    "id": video.id,
                    "title": video.title,
                    "channel_id": video.channel_id,
                }],
            },
        )

    db.commit()

    row = db.execute(
        _video_with_workspace_state(workspace_id).where(Video.id == video_id)
    ).one()
    video, is_excluded = row
    comment_counts = _comment_counts_for_videos(
        db,
        workspace_id,
        [video.id],
    ).get(video.id, (0, 0, 0))

    return _serialize_video(
        video,
        is_excluded,
        *comment_counts,
    )
