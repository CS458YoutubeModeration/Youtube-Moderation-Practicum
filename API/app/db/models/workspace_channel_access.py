# app/db/models/workspace_channel_access.py
from sqlalchemy import (
    Integer, Boolean, ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class WorkspaceChannelAccess(Base):
    __tablename__ = "workspace_channel_access"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    workspace_member_id: Mapped[int] = mapped_column(
        ForeignKey("workspace_members.id"),
        nullable=False,
    )

    workspace_channel_id: Mapped[int] = mapped_column(
        ForeignKey("workspace_channels.id"),
        nullable=False,
    )

    can_access: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "workspace_member_id",
            "workspace_channel_id",
        ),
    )