# app/db/models/workspace_channel.py
from datetime import datetime, timezone

from sqlalchemy import (
    Integer, DateTime, ForeignKey, String, UniqueConstraint
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class WorkspaceChannel(Base):
    __tablename__ = "workspace_channels"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id"),
        nullable=False,
    )

    channel_id: Mapped[str] = mapped_column(
        String,
        ForeignKey("channels.channel_id"),
        nullable=False,
    )

    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint("workspace_id", "channel_id"),
    )
