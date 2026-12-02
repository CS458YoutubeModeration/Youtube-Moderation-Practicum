"""Add per-video comment scan timestamps.

Revision ID: b47d2c92e113
Revises: 3a34f1ee3c55
Create Date: 2026-12-02 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Revision identifiers, used by Alembic.
revision: str = "b47d2c92e113"
down_revision: Union[str, Sequence[str], None] = "3a34f1ee3c55"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "videos",
        sa.Column("comments_scanned_at", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("videos", "comments_scanned_at")
