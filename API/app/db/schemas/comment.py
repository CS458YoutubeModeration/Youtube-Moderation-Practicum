# app/db/schemas/comment.py
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    video_id: str
    channel_id: str | None = None

    author_display_name: str | None = None
    author_profile_image_url: str | None = None

    text_display: str | None = None
    text_original: str | None = None

    like_count: int = 0
    published_at: datetime | None = None
    updated_at: datetime | None = None
    is_reviewed: bool = False
