# app/db/models/channel.py
from datetime import datetime

from sqlalchemy import Boolean, DateTime, BigInteger, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class Channel(Base):
    __tablename__ = "channels"

    channel_id: Mapped[str] = mapped_column(String, primary_key=True)
    channel_name: Mapped[str] = mapped_column(String(255), nullable=False)
    channel_url: Mapped[str] = mapped_column(String(255), nullable=False)
    profile_pic: Mapped[str | None] = mapped_column(String(255), nullable=True)

    video_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_views: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    sub_count: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)

    date_created: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    is_bot: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    videos = relationship(
        "Video",
        back_populates="channel",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    moderators = relationship(
        "Moderator",
        back_populates="channel",
    )