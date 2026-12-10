# app/routers/comments.py
from datetime import datetime, timezone
from math import ceil
from typing import Literal, Any

from fastapi import (
    APIRouter,
    Body,
    Depends,
    HTTPException,
    Query,
)
from pydantic import BaseModel, Field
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
    BulkCommentFlagRequest,
    SelectedCommentStatusRequest,
)
from app.core.dependencies import get_current_account
from app.services.workspace_access import (
    get_accessible_channel_ids,
)
from app.services.comment_service import (
    search_comments,
    get_comment_parents,
    get_comment_replies,
    bulk_flag_comments,
    update_selected_comment_status,
    get_top_commenters,
    SELECTED_STATUS_PERMISSIONS,
)
from app.services.permission_service import require_channel_permission
from app.services.ModLogService import (
    log_bulk_comment_flag_change,
    log_bulk_comment_review_change,
    log_comment_flag_change,
    log_comment_review_change,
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
    db: Session,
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
        "reviewer_account_id": state.reviewer_account_id if state else None,
        "reviewer_username": (
            db.query(Account.username)
            .filter(Account.account_id == state.reviewer_account_id)
            .scalar()
            if state and state.reviewer_account_id is not None
            else None
        ),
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
    show_all_context: bool = False,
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
        show_all_context=show_all_context,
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
        _serialize_comment(db, comment, state)
        for comment, state in results
    ]

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/top-commenters")
def get_top_commenters_route(
    workspace_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    return get_top_commenters(db, accessible_channel_ids)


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

    return _serialize_comment(db, comment, state)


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
    try:
        require_channel_permission(
            db,
            current_account.account_id,
            workspace_id,
            comment.channel_id,
            "mark_comments_reviewed",
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    state = _get_or_create_comment_state(
        db,
        workspace_id,
        comment_id,
    )

    review_changed = bool(state.is_reviewed) != payload.reviewed

    state.is_reviewed = payload.reviewed

    if payload.reviewed:
        # Clearing the flag is part of the review; no unflag entry is logged.
        state.needs_review = False

    if review_changed:
        log_comment_review_change(
            db,
            workspace_id=workspace_id,
            account_id=current_account.account_id,
            reviewed=payload.reviewed,
            comment=comment,
        )

    state.reviewer_account_id = (
        current_account.account_id if payload.reviewed else None
    )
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

    return _serialize_comment(db, comment, state)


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
    try:
        require_channel_permission(
            db,
            current_account.account_id,
            workspace_id,
            comment.channel_id,
            "mark_comments_flagged",
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    state = _get_or_create_comment_state(
        db,
        workspace_id,
        comment_id,
    )

    flag_changed = bool(state.needs_review) != payload.flagged

    state.needs_review = payload.flagged

    if flag_changed:
        log_comment_flag_change(
            db,
            workspace_id=workspace_id,
            account_id=current_account.account_id,
            flagged=payload.flagged,
            comments=[comment],
        )

    if payload.flagged:
        state.is_reviewed = False
        state.reviewer_account_id = None
        state.reviewed_at = None

    try:
        db.commit()
        db.refresh(state)
    except Exception:
        db.rollback()
        raise

    return _serialize_comment(db, comment, state)


@router.get("/{comment_id}/replies")
def get_comment_replies_route(
    comment_id: str,
    workspace_id: int = Query(..., ge=1),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    exclude_ids: list[str] = Query(default=[]),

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

    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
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

    result = get_comment_replies(
        db=db,
        workspace_id=workspace_id,
        accessible_channel_ids=accessible_channel_ids,
        comment_id=comment_id,
        page_size=page_size,
        exclude_ids=exclude_ids,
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
    )

    items = []

    for reply, state, is_matched in result["rows"]:
        item = _serialize_comment(db, reply, state)

        item.update({
            "is_matched": is_matched,
            "is_context": not is_matched,
            "reply_count": 0,
            "reply_page": 0,
            "replies": [],
        })

        items.append(item)

    total = result["total"]
    remaining = result["remaining"]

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


@router.post("/bulk-flag")
def update_bulk_comment_flags(
    workspace_id: int = Query(..., ge=1),
    payload: BulkCommentFlagRequest = Body(...),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    def has_flag_permission(channel_id: str) -> bool:
        try:
            require_channel_permission(
                db,
                current_account.account_id,
                workspace_id,
                channel_id,
                "mark_comments_flagged",
            )
            return True
        except PermissionError:
            return False

    try:
        result = bulk_flag_comments(
            db=db,
            workspace_id=workspace_id,
            accessible_channel_ids=accessible_channel_ids,
            flagged=payload.flagged,
            scope=payload.scope,
            filters=payload.filters,
            include_parent_context=payload.include_parent_context,
            include_reply_context=payload.include_reply_context,
            channel_id=payload.channel_id,
            can_flag_channel=has_flag_permission,
        )

        log_bulk_comment_flag_change(
            db,
            workspace_id=workspace_id,
            account_id=current_account.account_id,
            flagged=payload.flagged,
            comments=result.pop("changed_comments", []),
        )

        db.commit()

        return result

    except PermissionError as exc:
        db.rollback()
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception:
        db.rollback()
        raise


@router.post("/selected-status")
def update_selected_comments_status(
    workspace_id: int = Query(..., ge=1),
    payload: SelectedCommentStatusRequest = Body(...),
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    """Flag, unflag, review or unreview the selected comments."""
    accessible_channel_ids = _get_accessible_channels(
        db,
        current_account.account_id,
        workspace_id,
    )

    permission = SELECTED_STATUS_PERMISSIONS[payload.action]

    def has_permission(channel_id: str) -> bool:
        try:
            require_channel_permission(
                db,
                current_account.account_id,
                workspace_id,
                channel_id,
                permission,
            )
            return True
        except PermissionError:
            return False

    try:
        result = update_selected_comment_status(
            db=db,
            workspace_id=workspace_id,
            accessible_channel_ids=accessible_channel_ids,
            comment_ids=payload.comment_ids,
            action=payload.action,
            reviewer_account_id=current_account.account_id,
            can_update_channel=has_permission,
        )

        changed_comments = result.pop("changed_comments")

        if payload.action in ("flag", "unflag"):
            log_bulk_comment_flag_change(
                db,
                workspace_id=workspace_id,
                account_id=current_account.account_id,
                flagged=payload.action == "flag",
                comments=changed_comments,
            )
        else:
            log_bulk_comment_review_change(
                db,
                workspace_id=workspace_id,
                account_id=current_account.account_id,
                reviewed=payload.action == "review",
                comments=changed_comments,
            )

        db.commit()
        return result

    except LookupError as exc:
        db.rollback()
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        db.rollback()
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception:
        db.rollback()
        raise
