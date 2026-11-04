# app/routers/comments.py
from __future__ import annotations
from fastapi import APIRouter, Depends, Query, Body, HTTPException
from sqlalchemy.orm import Session

from pydantic import BaseModel

from app.db.database import get_db
from app.db.models.comment import Comment
from app.services.comment_service import search_comments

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
    )


@router.patch("/{comment_id}/review")
def update_comment_review(
    comment_id: str,
    payload: ReviewUpdate = Body(...),
    db: Session = Depends(get_db),
):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()

    if comment is None:
        raise HTTPException(status_code=404, detail="Comment not found")

    comment.is_reviewed = payload.reviewed

    db.commit()
    db.refresh(comment)

    return comment


@router.get("/{comment_id}")
def get_comment(
    comment_id: str,
    db: Session = Depends(get_db),
):
    comment = db.query(Comment).filter(Comment.id == comment_id).first()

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