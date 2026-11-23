# app/db/models/moderator.py
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class Moderator(Base):
    __tablename__ = "moderators"

    moderator_id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )

    mod_name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    username: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)

    # Store a password hash, never a plaintext password.
    password: Mapped[str] = mapped_column(String(255), nullable=False)

    channel_id: Mapped[str] = mapped_column(
        ForeignKey("channels.channel_id"),
        nullable=False,
    )
    date_created: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    is_owner: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    channel = relationship("Channel", back_populates="moderators")
    reviewed_comments = relationship("Comment", back_populates="reviewer")