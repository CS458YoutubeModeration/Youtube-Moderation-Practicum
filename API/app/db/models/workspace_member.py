# app/db/models/workspace_member.py
from datetime import datetime, timezone

from sqlalchemy import (
    Integer, String, DateTime, ForeignKey,
    UniqueConstraint, CheckConstraint
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class WorkspaceMember(Base):
    __tablename__ = "workspace_members"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)

    workspace_id: Mapped[int] = mapped_column(
        ForeignKey("workspaces.id"),
        nullable=False,
    )

    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.account_id"),
        nullable=False,
    )

    role: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default="active", nullable=False
    )

    # How this member's personal API key may be used in this workspace:
    #   "shared": as a backup for anyone's scans
    #   "own":    only for this member's own scans, as the last resort
    #   "never":  not at all, even for this member's own scans
    personal_key_use: Mapped[str] = mapped_column(
        String(10), default="own", nullable=False
    )

    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    __table_args__ = (
        UniqueConstraint("workspace_id", "account_id"),
        CheckConstraint(
            "role IN ('owner', 'moderator')",
            name="ck_workspace_member_role",
        ),
        CheckConstraint(
            "status IN ('active', 'suspended', 'removed')",
            name="ck_workspace_member_status",
        ),
        CheckConstraint(
            "personal_key_use IN ('shared', 'own', 'never')",
            name="ck_workspace_member_personal_key_use",
        ),
    )