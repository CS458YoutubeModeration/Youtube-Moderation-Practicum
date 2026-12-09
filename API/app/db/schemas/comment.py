# app/db/schemas/comment.py
from datetime import datetime

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    video_id: str
    channel_id: str | None = None
    parent_id: str | None = None

    author_display_name: str | None = None
    author_profile_image_url: str | None = None
    author_channel_url: str | None = None
    author_channel_id: str | None = None

    text_display: str | None = None
    text_original: str | None = None

    like_count: int = 0
    published_at: datetime | None = None
    updated_at: datetime | None = None

    is_reviewed: bool = False
    needs_review: bool = False
    is_hidden: bool = False

    # Response-only context metadata
    is_matched: bool = False
    is_context: bool = False

    # Calculated dynamically for each search response
    reply_count: int = 0
    reply_page: int = 0


class CommentSearchResponse(BaseModel):
    items: list[CommentResponse]
    total: int
    page: int
    page_size: int


class CommentContextRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    comment_ids: list[str] = Field(
        min_length=1,
        max_length=1000,
    )


class BulkCommentFlagRequest(BaseModel):
    scope: Literal["comments", "videos"] = "comments"
    flagged: bool
    filters: dict[str, object] = Field(default_factory=dict)
    include_parent_context: bool = False
    include_reply_context: bool = False
    channel_id: str | None = None


class SelectedCommentStatusRequest(BaseModel):
    comment_ids: list[str] = Field(..., min_length=1, max_length=500)
    action: Literal["flag", "unflag", "review", "unreview"]
