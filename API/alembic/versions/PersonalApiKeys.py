"""Personal YouTube API keys that members can share as workspace backups.

Revision ID: PersonalApiKeys
Revises: ReusableInvitations
Create Date: 2026-12-07 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "PersonalApiKeys"
down_revision: Union[str, Sequence[str], None] = "ReusableInvitations"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "accounts",
        sa.Column("youtube_api_key_encrypted", sa.Text(), nullable=True),
    )
    op.add_column(
        "workspace_members",
        sa.Column(
            "share_api_key",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.alter_column("workspace_members", "share_api_key", server_default=None)
    op.add_column(
        "scan_jobs",
        sa.Column("requested_by_account_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_scan_jobs_requested_by_account_id",
        "scan_jobs",
        "accounts",
        ["requested_by_account_id"],
        ["account_id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_scan_jobs_requested_by_account_id",
        "scan_jobs",
        type_="foreignkey",
    )
    op.drop_column("scan_jobs", "requested_by_account_id")
    op.drop_column("workspace_members", "share_api_key")
    op.drop_column("accounts", "youtube_api_key_encrypted")
