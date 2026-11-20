# app/db/models/workspace_permission.py
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import (
    Integer, String, DateTime, ForeignKey,
    UniqueConstraint, CheckConstraint
)
from datetime import datetime, timezone

from app.db.database import Base

class WorkspacePermission(Base):
    __tablename__ = "workspace_permissions"

    id = mapped_column(Integer, primary_key=True)

    workspace_member_id = mapped_column(
        ForeignKey("workspace_members.id"),
        nullable=False
    )

    permission = mapped_column(String(100), nullable=False)

    scope_type = mapped_column(String(20), default="workspace")
    scope_id = mapped_column(Integer, nullable=True)

    granted_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    granted_by = mapped_column(ForeignKey("accounts.account_id"), nullable=False)