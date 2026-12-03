"""Add per-workspace encrypted YouTube API key.

Revision ID: workspace_yt_key
Revises: 20261203_exclusive_review_state
Create Date: 2026-12-04 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "workspace_yt_key"
down_revision: Union[str, Sequence[str], None] = "20261203_exclusive_review_state"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "workspaces",
        sa.Column("youtube_api_key_encrypted", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("workspaces", "youtube_api_key_encrypted")
