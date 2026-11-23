# app/routers/videos.py
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.models import Account, Video, WorkspaceVideoState
from app.db.schemas.video import (
    PaginatedVideosResponse,
    VideoResponse,
)
from app.services.workspace_access import get_accessible_channel_ids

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


def _serialize_video(video: Video, is_excluded: bool) -> dict:
    data = {
        column.key: getattr(video, column.key)
        for column in Video.__table__.columns
    }
    data["is_excluded"] = is_excluded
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

    items = [
        _serialize_video(video, is_excluded)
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

    return _serialize_video(video, is_excluded)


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

    state = db.scalar(
        select(WorkspaceVideoState).where(
            WorkspaceVideoState.workspace_id == workspace_id,
            WorkspaceVideoState.video_id == video_id,
        )
    )

    if state is None:
        state = WorkspaceVideoState(
            workspace_id=workspace_id,
            video_id=video_id,
            is_excluded=update.is_excluded,
        )
        db.add(state)
    else:
        state.is_excluded = update.is_excluded

    db.commit()

    return _serialize_video(video, state.is_excluded)