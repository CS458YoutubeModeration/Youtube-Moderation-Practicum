from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ScanJob(Base):
    __tablename__ = "scan_jobs"

    scan_id: Mapped[str] = mapped_column(String(36), primary_key=True)

    # "channel" or "all_channels"
    resource_type: Mapped[str] = mapped_column(String(32), nullable=False)

    resource_id: Mapped[str | None] = mapped_column(
        ForeignKey("channels.channel_id", ondelete="SET NULL"),
        nullable=True,
    )

    scans: Mapped[list] = mapped_column(JSON, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="pending",
    )

    results: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=utc_now_naive,
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)