from sqlalchemy import String, Integer, Text, ForeignKey, DateTime, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from DB.db import Base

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
