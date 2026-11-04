# app/db/models/comment.py

from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    BigInteger,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class Comment(Base):
    __tablename__ = "comments"

    # YouTube comment ID
    id: Mapped[str] = mapped_column(String, primary_key=True)

    video_id: Mapped[str] = mapped_column(
        ForeignKey("videos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    channel_id: Mapped[str | None] = mapped_column(
        String,
        nullable=True,
        index=True,
    )

    parent_id: Mapped[str | None] = mapped_column(
        ForeignKey("comments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    author_display_name: Mapped[str | None] = mapped_column(String, nullable=True)
    author_profile_image_url: Mapped[str | None] = mapped_column(String, nullable=True)
    author_channel_url: Mapped[str | None] = mapped_column(String, nullable=True)
    author_channel_id: Mapped[str | None] = mapped_column(
        String,
        nullable=True,
        index=True,
    )

    text_display: Mapped[str | None] = mapped_column(Text, nullable=True)
    text_original: Mapped[str | None] = mapped_column(Text, nullable=True)

    like_count: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)

    can_rate: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    viewer_rating: Mapped[str | None] = mapped_column(String, nullable=True)
    moderation_status: Mapped[str | None] = mapped_column(String, nullable=True)

    published_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Local moderation tracking
    needs_review: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
        server_default="false",
    )

    is_reviewed: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )

    reviewer_id: Mapped[int | None] = mapped_column(
        ForeignKey("moderators.moderator_id"),
        nullable=True,
    )

    parent = relationship(
        "Comment",
        remote_side="Comment.id",
        back_populates="replies",
    )

    replies = relationship(
        "Comment",
        back_populates="parent",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    reviewer = relationship(
        "Moderator",
        back_populates="reviewed_comments",
    )