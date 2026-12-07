"""Add action, workspace, account and details to mod_logs.

Revision ID: ModLogDetails
Revises: workspace_yt_key
Create Date: 2026-12-07 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "ModLogDetails"
down_revision: Union[str, Sequence[str], None] = "workspace_yt_key"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "mod_logs",
        sa.Column(
            "action",
            sa.String(length=50),
            nullable=False,
            server_default="unknown",
        ),
    )
    op.alter_column("mod_logs", "action", server_default=None)

    op.add_column(
        "mod_logs",
        sa.Column("workspace_id", sa.Integer(), nullable=True),
    )
    op.add_column(
        "mod_logs",
        sa.Column("account_id", sa.Integer(), nullable=True),
    )
    op.add_column(
        "mod_logs",
        sa.Column("details", sa.JSON(), nullable=True),
    )

    op.create_foreign_key(
        "fk_mod_logs_workspace_id",
        "mod_logs",
        "workspaces",
        ["workspace_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_foreign_key(
        "fk_mod_logs_account_id",
        "mod_logs",
        "accounts",
        ["account_id"],
        ["account_id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_mod_logs_workspace_date",
        "mod_logs",
        ["workspace_id", "date_changed"],
    )


def downgrade() -> None:
    op.drop_index("ix_mod_logs_workspace_date", table_name="mod_logs")
    op.drop_constraint("fk_mod_logs_account_id", "mod_logs", type_="foreignkey")
    op.drop_constraint("fk_mod_logs_workspace_id", "mod_logs", type_="foreignkey")
    op.drop_column("mod_logs", "details")
    op.drop_column("mod_logs", "account_id")
    op.drop_column("mod_logs", "workspace_id")
    op.drop_column("mod_logs", "action")
