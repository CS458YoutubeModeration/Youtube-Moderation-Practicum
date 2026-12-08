"""Replace the share flag with a three-way personal key setting.

share_api_key = true becomes "shared"; everything else becomes "own",
which matches how unshared keys were already used. "never" is new.

Revision ID: PersonalKeyUse
Revises: PersonalApiKeys
Create Date: 2026-12-07 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "PersonalKeyUse"
down_revision: Union[str, Sequence[str], None] = "PersonalApiKeys"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "workspace_members",
        sa.Column(
            "personal_key_use",
            sa.String(length=10),
            nullable=False,
            server_default="own",
        ),
    )
    op.execute(
        "UPDATE workspace_members SET personal_key_use = 'shared' "
        "WHERE share_api_key"
    )
    op.alter_column(
        "workspace_members", "personal_key_use", server_default=None
    )
    op.create_check_constraint(
        "ck_workspace_member_personal_key_use",
        "workspace_members",
        "personal_key_use IN ('shared', 'own', 'never')",
    )
    op.drop_column("workspace_members", "share_api_key")


def downgrade() -> None:
    op.add_column(
        "workspace_members",
        sa.Column(
            "share_api_key",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    # "never" has no equivalent in the old schema and becomes not shared.
    op.execute(
        "UPDATE workspace_members SET share_api_key = true "
        "WHERE personal_key_use = 'shared'"
    )
    op.alter_column("workspace_members", "share_api_key", server_default=None)
    op.drop_constraint(
        "ck_workspace_member_personal_key_use",
        "workspace_members",
        type_="check",
    )
    op.drop_column("workspace_members", "personal_key_use")
