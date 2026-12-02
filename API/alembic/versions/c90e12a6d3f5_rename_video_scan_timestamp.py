"""Rename the per-video scan timestamp.

Revision ID: c90e12a6d3f5
Revises: b47d2c92e113
Create Date: 2026-12-02 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# Revision identifiers, used by Alembic.
revision: str = "c90e12a6d3f5"
down_revision: Union[str, Sequence[str], None] = "b47d2c92e113"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column(
        "videos",
        "comments_scanned_at",
        new_column_name="last_scanned_at",
    )


def downgrade() -> None:
    op.alter_column(
        "videos",
        "last_scanned_at",
        new_column_name="comments_scanned_at",
    )
