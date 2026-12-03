"""Store the moderator permissions attached to each invitation.

Revision ID: 20261202_invite_perms
Revises: d10f5a6c2b31
Create Date: 2026-12-02 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261202_invite_perms"
down_revision: Union[str, Sequence[str], None] = "d10f5a6c2b31"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "workspace_invitations",
        sa.Column("permissions", sa.JSON(), nullable=False, server_default="[]"),
    )
    op.alter_column("workspace_invitations", "permissions", server_default=None)


def downgrade() -> None:
    op.drop_column("workspace_invitations", "permissions")
