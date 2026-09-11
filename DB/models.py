from sqlalchemy import String, Integer, Text, ForeignKey, DateTime, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from DB.db import Base


class Video(Base):
    __tablename__ = "videos"

    # Core resource fields
    id: Mapped[str] = mapped_column(String, primary_key=True)  # YouTube video ID
    kind: Mapped[str | None] = mapped_column(String, nullable=True)
    etag: Mapped[str | None] = mapped_column(String, nullable=True)

    # Basic identity / display
    url: Mapped[str] = mapped_column(String, nullable=False)
    title: Mapped[str | None] = mapped_column(String, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Channel / publishing
    channel_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    channel_title: Mapped[str | None] = mapped_column(String, nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    category_id: Mapped[str | None] = mapped_column(String, nullable=True)
    live_broadcast_content: Mapped[str | None] = mapped_column(String, nullable=True)
    default_language: Mapped[str | None] = mapped_column(String, nullable=True)
    default_audio_language: Mapped[str | None] = mapped_column(String, nullable=True)

    # JSON-ish snippet metadata
    thumbnails_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    tags_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    localizations_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Localized snippet
    localized_title: Mapped[str | None] = mapped_column(String, nullable=True)
    localized_description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Content details
    duration: Mapped[str | None] = mapped_column(String, nullable=True)
    dimension: Mapped[str | None] = mapped_column(String, nullable=True)
    definition: Mapped[str | None] = mapped_column(String, nullable=True)
    caption: Mapped[str | None] = mapped_column(String, nullable=True)
    licensed_content: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    projection: Mapped[str | None] = mapped_column(String, nullable=True)
    has_custom_thumbnail: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    # Region restrictions
    region_allowed_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    region_blocked_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Status
    upload_status: Mapped[str | None] = mapped_column(String, nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String, nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(String, nullable=True)
    privacy_status: Mapped[str | None] = mapped_column(String, nullable=True)
    publish_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    license: Mapped[str | None] = mapped_column(String, nullable=True)
    embeddable: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    public_stats_viewable: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    made_for_kids: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    self_declared_made_for_kids: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    contains_synthetic_media: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    # Statistics
    view_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    like_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    favorite_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    comment_count: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Paid product placement
    has_paid_product_placement: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    # Player / embed
    embed_html: Mapped[str | None] = mapped_column(Text, nullable=True)
    embed_height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    embed_width: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Topic details
    topic_ids_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    relevant_topic_ids_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic_categories_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Recording details
    recording_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Live streaming details
    actual_start_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    actual_end_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    scheduled_start_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    scheduled_end_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    concurrent_viewers: Mapped[int | None] = mapped_column(Integer, nullable=True)
    active_live_chat_id: Mapped[str | None] = mapped_column(String, nullable=True)

    # Local fetch timestamp
    fetched_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    completed_scrape: Mapped[bool] = mapped_column(Boolean, default=False)

    comments = relationship("Comment", back_populates="video", cascade="all, delete-orphan")


class Comment(Base):
    __tablename__ = "comments"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    kind: Mapped[str | None] = mapped_column(String, nullable=True)
    etag: Mapped[str | None] = mapped_column(String, nullable=True)

    video_id: Mapped[str] = mapped_column(ForeignKey("videos.id"), nullable=False, index=True)
    channel_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    parent_id: Mapped[str | None] = mapped_column(ForeignKey("comments.id"), nullable=True, index=True)

    author_display_name: Mapped[str | None] = mapped_column(String, nullable=True)
    author_profile_image_url: Mapped[str | None] = mapped_column(String, nullable=True)
    author_channel_url: Mapped[str | None] = mapped_column(String, nullable=True)
    author_channel_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)

    text_display: Mapped[str | None] = mapped_column(Text, nullable=True)
    text_original: Mapped[str | None] = mapped_column(Text, nullable=True)

    can_rate: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    viewer_rating: Mapped[str | None] = mapped_column(String, nullable=True)
    like_count: Mapped[int] = mapped_column(Integer, default=0)
    moderation_status: Mapped[str | None] = mapped_column(String, nullable=True)

    published_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    video = relationship("Video", back_populates="comments")
    parent = relationship("Comment", remote_side=[id], back_populates="replies")
    replies = relationship("Comment", back_populates="parent", cascade="all, delete-orphan")
