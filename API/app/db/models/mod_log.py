from datetime import datetime

from sqlalchemy import DateTime, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.database import Base


class ModLog(Base):
    __tablename__ = "mod_logs"

    log_id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    log_content: Mapped[str | None] = mapped_column(Text, nullable=True)
    date_changed: Mapped[datetime] = mapped_column(DateTime, nullable=False)