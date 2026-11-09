# app/routers/comments.py
from math import ceil

from fastapi import APIRouter, Depends, Query, Body, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models.comment import Comment
from app.db.schemas.comment import (
    CommentContextRequest,
    CommentResponse,
)
from app.services.comment_service import (
    search_comments,
    get_comment_parents,
    get_comment_replies,
)


router = APIRouter(prefix="/comments", tags=["Comments"])


class ReviewUpdate(BaseModel):
    reviewed: bool


class CommentFlagUpdate(BaseModel):
    flagged: bool


@router.get("/")
def get_comments(
    channel_id: str | None = None,
    video_id: str | None = None,
    text: str | None = None,
    handle: str | None = None,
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
):
    return search_comments(
        db=db,
        channel_id=channel_id,
        video_id=video_id,
        text=text,
        handle=handle,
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


@router.patch("/{comment_id}/review")
def update_comment_review(
    comment_id: str,
    payload: ReviewUpdate = Body(...),
    db: Session = Depends(get_db),
):
    comment = (
        db.query(Comment)
        .filter(Comment.id == comment_id)
        .first()
    )

    if comment is None:
        raise HTTPException(
            status_code=404,
            detail="Comment not found",
        )

    comment.is_reviewed = payload.reviewed

    db.commit()
    db.refresh(comment)

    return comment


@router.get("/review-queue")
def get_review_queue(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Comment)
        .filter(Comment.needs_review.is_(True))
        .order_by(Comment.published_at.asc(), Comment.id.asc())
    )

    total = query.count()

    items = (
        query
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": [
            CommentResponse.model_validate(comment)
            for comment in items
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/{comment_id}")
def get_comment(
    comment_id: str,
    db: Session = Depends(get_db),
):
    comment = (
        db.query(Comment)
        .filter(Comment.id == comment_id)
        .first()
    )

    if comment is None:
        raise HTTPException(
            status_code=404,
            detail="Comment not found",
        )

    return comment


@router.patch("/{comment_id}/flag")
def update_comment_flag(
    comment_id: str,
    payload: CommentFlagUpdate,
    db: Session = Depends(get_db),
):
    comment = (
        db.query(Comment)
        .filter(Comment.id == comment_id)
        .first()
    )

    if comment is None:
        raise HTTPException(
            status_code=404,
            detail="Comment not found",
        )

    comment.needs_review = payload.flagged

    db.commit()
    db.refresh(comment)

    return comment


@router.get("/{comment_id}/replies")
def get_comment_replies(
    comment_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    exclude_ids: list[str] = Query(default=[]),
    db: Session = Depends(get_db),
):
    parent = (
        db.query(Comment)
        .filter(Comment.id == comment_id)
        .first()
    )

    if parent is None:
        raise HTTPException(
            status_code=404,
            detail="Comment not found",
        )

    # Replies can only be loaded for top-level comments.
    if parent.parent_id is not None:
        raise HTTPException(
            status_code=400,
            detail="Replies can only be loaded for top-level comments.",
        )

    query = db.query(Comment).filter(
        Comment.parent_id == comment_id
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

    remaining = max(0, total - len(replies))

    items = []

    for reply in replies:
        item = CommentResponse.model_validate(reply).model_dump()

        item.update({
            "is_matched": False,
            "is_context": True,
            "reply_count": 0,
            "reply_page": 0,
            "replies": [],
        })

        items.append(item)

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
    db: Session = Depends(get_db),
):
    return get_comment_parents(db, payload.comment_ids)