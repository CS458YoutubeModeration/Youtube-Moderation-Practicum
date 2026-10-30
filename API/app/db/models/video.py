from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class Video(Base):
    __tablename__ = "videos"

    # YouTube video ID
    id: Mapped[str] = mapped_column(String, primary_key=True)

    url: Mapped[str] = mapped_column(String(255), nullable=False)
    title: Mapped[str | None] = mapped_column(String, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    channel_id: Mapped[str | None] = mapped_column(
        ForeignKey("channels.channel_id"),
        nullable=True,
        index=True,
    )
    channel_title: Mapped[str | None] = mapped_column(String, nullable=True)

    published_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    view_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    like_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    comment_count: Mapped[int | None] = mapped_column(Integer, nullable=True)

    fetched_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    completed_scrape: Mapped[bool] = mapped_column(default=False, nullable=False)

    channel_id: Mapped[str] = mapped_column(
        ForeignKey("channels.channel_id", ondelete="CASCADE"),
        nullable=False,
    )
    channel = relationship(
        "Channel",
        back_populates="videos",
    )