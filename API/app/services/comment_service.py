# app/integrations/youtube/comments.py
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.db.models.comment import Comment


DATE_RANGES = {
    "day": 1,
    "week": 7,
    "month": 30,
    "year": 365,
}


def search_comments(
    db: Session,
    channel_id=None,
    video_id=None,
    text=None,
    handle=None,
    exact_handle=False,
    author_channel_id=None,
    status="all",
    visibility="all",
    edited="all",
    date_range="any",
    collected_within="any",
    min_likes=None,
    max_likes=None,
    sort="newest",
    page=1,
    page_size=50,
):
    query = db.query(Comment)

    if channel_id:
        query = query.filter(Comment.channel_id == channel_id)

    if video_id:
        query = query.filter(Comment.video_id == video_id)

    if text:
        query = query.filter(
            or_(
                Comment.text_display.ilike(f"%{text}%"),
                Comment.text_original.ilike(f"%{text}%"),
            )
        )

    if author_channel_id:
        query = query.filter(
            Comment.author_channel_id == author_channel_id
        )

    if handle:
        handle = handle.lstrip("@")

        if exact_handle:
            query = query.filter(
                Comment.author_display_name == handle
            )
        else:
            query = query.filter(
                Comment.author_display_name.ilike(f"%{handle}%")
            )

    if status == "review":
        query = query.filter(Comment.is_reviewed.is_(True))
    elif status == "unreviewed":
        query = query.filter(Comment.is_reviewed.is_(False))

    if min_likes is not None:
        query = query.filter(Comment.like_count >= min_likes)

    if max_likes is not None:
        query = query.filter(Comment.like_count <= max_likes)

    now = datetime.now(timezone.utc)

    if date_range in DATE_RANGES:
        cutoff = now - timedelta(days=DATE_RANGES[date_range])
        query = query.filter(Comment.published_at >= cutoff)

    if collected_within in DATE_RANGES:
        cutoff = now - timedelta(days=DATE_RANGES[collected_within])
        query = query.filter(Comment.updated_at >= cutoff)

    if sort == "oldest":
        query = query.order_by(Comment.published_at.asc())
    elif sort == "mostLiked":
        query = query.order_by(Comment.like_count.desc())
    elif sort == "leastLiked":
        query = query.order_by(Comment.like_count.asc())
    elif sort == "recentlyCollected":
        query = query.order_by(Comment.updated_at.desc())
    else:
        query = query.order_by(Comment.published_at.desc())

    total = query.count()

    items = (
        query.offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
    }
