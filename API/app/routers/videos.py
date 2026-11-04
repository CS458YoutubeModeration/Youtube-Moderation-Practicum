from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from pydantic import BaseModel

from app.db.database import get_db
from app.db.models import Video
from app.db.schemas.video import (
    PaginatedVideosResponse,
    VideoResponse,
)

router = APIRouter(
    prefix="/videos",
    tags=["Videos"],
)

class VideoUpdate(BaseModel):
    is_excluded: bool


@router.get(
    "/",
    response_model=PaginatedVideosResponse,
)
def get_videos(
    ch: str | None = None,
    q: str | None = None,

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
):
    query = select(Video)

    if ch:
        query = query.where(Video.channel_id == ch)

    if q:
        query = query.where(
            Video.title.ilike(f"%{q.strip()}%")
        )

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
            Video.is_excluded == excluded
        )

    count_query = select(
        func.count()
    ).select_from(
        query.order_by(None).subquery()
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

    # Pagination
    offset = (page - 1) * page_size

    videos = db.scalars(
        query.offset(offset).limit(page_size)
    ).all()

    return {
        "items": videos,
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
    db: Session = Depends(get_db),
):
    video = db.get(Video, video_id)

    if video is None:
        raise HTTPException(
            status_code=404,
            detail="Video not found",
        )

    return video


@router.patch(
    "/{video_id}",
    response_model=VideoResponse,
)
def update_video(
    video_id: str,
    update: VideoUpdate,
    db: Session = Depends(get_db),
):
    video = db.get(Video, video_id)

    if video is None:
        raise HTTPException(
            status_code=404,
            detail="Video not found",
        )

    video.is_excluded = update.is_excluded

    db.commit()
    db.refresh(video)

    return video