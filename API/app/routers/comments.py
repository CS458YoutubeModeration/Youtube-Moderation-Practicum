# app/routers/comments.py
from datetime import datetime, timezone
from math import ceil
from typing import Literal

from fastapi import (
    APIRouter,
    Body,
    Depends,
    HTTPException,
    Query,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import (
    Account,
    Comment,
    Video,
    WorkspaceCommentState,
)
from app.db.schemas.comment import (
    CommentContextRequest,
    CommentResponse,
)
from app.core.dependencies import get_current_account
from app.services.workspace_access import (
    get_accessible_channel_ids,
)
from app.services.comment_service import (
    search_comments,
    get_comment_parents,
)


router = APIRouter(prefix="/comments", tags=["Comments"])


class ReviewUpdate(BaseModel):
    reviewed: bool


class CommentFlagUpdate(BaseModel):
    flagged: bool


def _get_accessible_channels(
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
    

def _has_filter_terms(value: str | None) -> bool:
    return any(
        term.strip()
        for term in (value or "").split(",")
    )


def _get_accessible_comment(
    db: Session,
    comment_id: str,
    accessible_channel_ids: list[str],
) -> Comment:
    """
    Retrieve a comment only if its video belongs to a channel
    accessible in the active workspace.
    """
    comment = (
        db.query(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(
            Comment.id == comment_id,
            Video.channel_id.in_(accessible_channel_ids),
        )
        .first()
    )

    if comment is None:
        raise HTTPException(
            status_code=404,
            detail="Comment not found",
        )

    return comment


def _get_comment_state(
    db: Session,
    workspace_id: int,
    comment_id: str,
) -> WorkspaceCommentState | None:
    return (
        db.query(WorkspaceCommentState)
        .filter(
            WorkspaceCommentState.workspace_id == workspace_id,
            WorkspaceCommentState.comment_id == comment_id,
        )
        .first()
    )


def _get_or_create_comment_state(
    db: Session,
    workspace_id: int,
    comment_id: str,
) -> WorkspaceCommentState:
    state = _get_comment_state(
        db,
        workspace_id,
        comment_id,
    )

    if state is None:
        state = WorkspaceCommentState(
            workspace_id=workspace_id,
            comment_id=comment_id,
        )
        db.add(state)
        db.flush()

    return state


def _serialize_comment(
    comment: Comment,
    state: WorkspaceCommentState | None,
) -> dict:
    """
    Combine canonical YouTube comment data with workspace-specific
    moderation state.
    """
    data = CommentResponse.model_validate(comment).model_dump()

    data.update({
        "is_reviewed": state.is_reviewed if state else False,
        "needs_review": state.needs_review if state else False,
        "is_hidden": state.is_hidden if state else False,
    })

    return data


@router.get("/")
def get_comments(
    workspace_id: int = Query(..., ge=1),
    channel_id: str | None = None,
    video_id: str | None = None,
    text: str | None = None,
    text_operator: Literal["AND", "OR", "NOT"] = "OR",
    text_case_sensitive: bool = False,
    handle: str | None = None,
    handle_operator: Literal["AND", "OR", "NOT"] = "OR",
    exact_handle: bool = False,
    author_channel_id: str | None = None,
    status: str = "all",
    visibility: str = "all",
    edited: str = "all",
    date_range: str = "any",
    collected_within: str = "any",
    min_likes: int | None = Query(None, ge=0),
    max_likes: int | None = Query(None, ge=0),
    sort: str = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    show_replies: bool = False,
    show_parents: bool = False,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
        # Author Handle and Comment Author ID are mutually exclusive.
    if (
        _has_filter_terms(handle)
        and _has_filter_terms(author_channel_id)
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "Author Handle and Comment Author ID "
                "cannot be used together."
            ),
        )
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    return search_comments(
        db=db,
        workspace_id=workspace_id,
        accessible_channel_ids=accessible_channel_ids,
        channel_id=channel_id,
        video_id=video_id,
        text=text,
        text_operator=text_operator,
        text_case_sensitive=text_case_sensitive,
        handle=handle,
        handle_operator=handle_operator,
        exact_handle=exact_handle,
        author_channel_id=author_channel_id,
        status=status,
        visibility=visibility,
        edited=edited,
        date_range=date_range,
        collected_within=collected_within,
        min_likes=min_likes,
        max_likes=max_likes,
        sort=sort,
        page=page,
        page_size=page_size,
        show_replies=show_replies,
        show_parents=show_parents,
    )


@router.get("/review-queue")
def get_review_queue(
    workspace_id: int = Query(..., ge=1),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    query = (
        db.query(Comment, WorkspaceCommentState)
        .join(Video, Video.id == Comment.video_id)
        .join(
            WorkspaceCommentState,
            WorkspaceCommentState.comment_id == Comment.id,
        )
        .filter(
            Video.channel_id.in_(accessible_channel_ids),
            WorkspaceCommentState.workspace_id == workspace_id,
            WorkspaceCommentState.needs_review.is_(True),
        )
        .order_by(
            Comment.published_at.asc().nulls_last(),
            Comment.id.asc(),
        )
    )

    total = query.count()

    results = (
        query
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    items = [
        _serialize_comment(comment, state)
        for comment, state in results
    ]

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/{comment_id}")
def get_comment(
    comment_id: str,
    workspace_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    comment = _get_accessible_comment(
        db,
        comment_id,
        accessible_channel_ids,
    )

    state = _get_comment_state(
        db,
        workspace_id,
        comment_id,
    )

    return _serialize_comment(comment, state)


@router.patch("/{comment_id}/review")
def update_comment_review(
    comment_id: str,
    workspace_id: int = Query(..., ge=1),
    payload: ReviewUpdate = Body(...),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    comment = _get_accessible_comment(
        db,
        comment_id,
        accessible_channel_ids,
    )

    state = _get_or_create_comment_state(
        db,
        workspace_id,
        comment_id,
    )

    state.is_reviewed = payload.reviewed
    state.reviewer_account_id = current_account.account_id
    state.reviewed_at = (
        datetime.now(timezone.utc)
        if payload.reviewed
        else None
    )

    try:
        db.commit()
        db.refresh(state)
    except Exception:
        db.rollback()
        raise

    return _serialize_comment(comment, state)


@router.patch("/{comment_id}/flag")
def update_comment_flag(
    comment_id: str,
    workspace_id: int = Query(..., ge=1),
    payload: CommentFlagUpdate = Body(...),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    comment = _get_accessible_comment(
        db,
        comment_id,
        accessible_channel_ids,
    )

    state = _get_or_create_comment_state(
        db,
        workspace_id,
        comment_id,
    )

    state.needs_review = payload.flagged

    try:
        db.commit()
        db.refresh(state)
    except Exception:
        db.rollback()
        raise

    return _serialize_comment(comment, state)


@router.get("/{comment_id}/replies")
def get_comment_replies(
    comment_id: str,
    workspace_id: int = Query(..., ge=1),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    exclude_ids: list[str] = Query(default=[]),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    parent = _get_accessible_comment(
        db,
        comment_id,
        accessible_channel_ids,
    )

    if parent.parent_id is not None:
        raise HTTPException(
            status_code=400,
            detail="Replies can only be loaded for top-level comments.",
        )

    query = (
        db.query(Comment)
        .join(Video, Video.id == Comment.video_id)
        .filter(
            Comment.parent_id == comment_id,
            Video.channel_id.in_(accessible_channel_ids),
        )
    )

    if exclude_ids:
        query = query.filter(
            ~Comment.id.in_(exclude_ids)
        )

    total = query.count()

    replies = (
        query
        .order_by(
            Comment.published_at.asc().nulls_last(),
            Comment.id.asc(),
        )
        .offset(0 if exclude_ids else (page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    reply_ids = [reply.id for reply in replies]

    states = (
        db.query(WorkspaceCommentState)
        .filter(
            WorkspaceCommentState.workspace_id == workspace_id,
            WorkspaceCommentState.comment_id.in_(reply_ids),
        )
        .all()
    ) if reply_ids else []

    states_by_comment_id = {
        state.comment_id: state
        for state in states
    }

    items = []

    for reply in replies:
        item = _serialize_comment(
            reply,
            states_by_comment_id.get(reply.id),
        )

        item.update({
            "is_matched": False,
            "is_context": True,
            "reply_count": 0,
            "reply_page": 0,
            "replies": [],
        })

        items.append(item)

    remaining = max(0, total - len(replies))

    return {
        "items": items,
        "total": total,
        "remaining": remaining,
        "has_more": remaining > 0,
        "page": page,
        "page_size": page_size,
        "total_pages": ceil(total / page_size) if total else 0,
    }


@router.post(
    "/context/parents",
    response_model=list[CommentResponse],
)
def fetch_comment_parents(
    payload: CommentContextRequest,
    workspace_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    # Verify that every requested comment belongs to an accessible channel.
    accessible_comments = (
        db.query(Comment.id)
        .join(Video, Video.id == Comment.video_id)
        .filter(
            Comment.id.in_(payload.comment_ids),
            Video.channel_id.in_(accessible_channel_ids),
        )
        .all()
    )

    accessible_ids = {row[0] for row in accessible_comments}

    if accessible_ids != set(payload.comment_ids):
        raise HTTPException(
            status_code=404,
            detail="One or more comments were not found",
        )

    return get_comment_parents(
        db,
        payload.comment_ids,
        workspace_id=workspace_id,
        accessible_channel_ids=accessible_channel_ids,
    )