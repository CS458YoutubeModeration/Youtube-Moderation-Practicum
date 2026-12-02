# app/db/schemas/video.py
from datetime import datetime

from pydantic import BaseModel


class VideoResponse(BaseModel):
    id: str
    url: str
    title: str | None
    description: str | None

    channel_id: str
    channel_title: str | None

    published_at: datetime | None
    thumbnail_url: str | None

    privacy_status: str | None

    view_count: int | None
    like_count: int | None
    comment_count: int | None

    last_scanned_at: datetime | None = None
    comments_collected_count: int = 0
    comments_unreviewed_count: int = 0
    comments_flagged_count: int = 0

    fetched_at: datetime | None
    completed_scrape: bool
    is_excluded: bool


class PaginatedVideosResponse(BaseModel):
    items: list[VideoResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
