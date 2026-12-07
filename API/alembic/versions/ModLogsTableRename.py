"""Rename mod_logs table to ModLogs.

Revision ID: ModLogsTableRename
Revises: ModLogDetails
Create Date: 2026-12-07 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op


revision: str = "ModLogsTableRename"
down_revision: Union[str, Sequence[str], None] = "ModLogDetails"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.rename_table("mod_logs", "ModLogs")


def downgrade() -> None:
    op.rename_table("ModLogs", "mod_logs")
