"""Support reusable, revocable invitation codes.

Adds use limits and revocation to workspace_invitations and moves the
record of who accepted an invitation into its own table, since a reusable
invitation can be accepted by several accounts.

Revision ID: ReusableInvitations
Revises: ModLogsTableRename
Create Date: 2026-12-07 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "ReusableInvitations"
down_revision: Union[str, Sequence[str], None] = "ModLogsTableRename"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "workspace_invitation_acceptances",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("invitation_id", sa.Integer(), nullable=False),
        sa.Column("account_id", sa.Integer(), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["invitation_id"],
            ["workspace_invitations.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["account_id"],
            ["accounts.account_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("invitation_id", "account_id"),
    )
    op.create_index(
        op.f("ix_workspace_invitation_acceptances_invitation_id"),
        "workspace_invitation_acceptances",
        ["invitation_id"],
        unique=False,
    )

    op.add_column(
        "workspace_invitations",
        sa.Column("max_uses", sa.Integer(), nullable=True),
    )
    op.add_column(
        "workspace_invitations",
        sa.Column(
            "use_count",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )
    op.add_column(
        "workspace_invitations",
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "workspace_invitations",
        sa.Column("revoked_by_account_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_workspace_invitations_revoked_by_account_id",
        "workspace_invitations",
        "accounts",
        ["revoked_by_account_id"],
        ["account_id"],
        ondelete="SET NULL",
    )

    # Every existing invitation was single use.
    op.execute("UPDATE workspace_invitations SET max_uses = 1")
    op.execute(
        """
        INSERT INTO workspace_invitation_acceptances
            (invitation_id, account_id, accepted_at)
        SELECT id, accepted_by_account_id, accepted_at
        FROM workspace_invitations
        WHERE accepted_by_account_id IS NOT NULL
          AND accepted_at IS NOT NULL
        """
    )
    # Count accepted invitations as used even if the accepting account was
    # deleted, so they cannot be reused.
    op.execute(
        "UPDATE workspace_invitations SET use_count = 1 "
        "WHERE accepted_at IS NOT NULL"
    )

    op.alter_column("workspace_invitations", "use_count", server_default=None)
    op.drop_column("workspace_invitations", "accepted_by_account_id")
    op.drop_column("workspace_invitations", "accepted_at")


def downgrade() -> None:
    op.add_column(
        "workspace_invitations",
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "workspace_invitations",
        sa.Column("accepted_by_account_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        None,
        "workspace_invitations",
        "accounts",
        ["accepted_by_account_id"],
        ["account_id"],
        ondelete="SET NULL",
    )

    # Keep the earliest acceptance of each invitation. Later acceptances of
    # reusable invitations cannot be represented in the old schema.
    op.execute(
        """
        UPDATE workspace_invitations AS wi
        SET accepted_by_account_id = first.account_id,
            accepted_at = first.accepted_at
        FROM (
            SELECT DISTINCT ON (invitation_id)
                invitation_id, account_id, accepted_at
            FROM workspace_invitation_acceptances
            ORDER BY invitation_id, accepted_at
        ) AS first
        WHERE first.invitation_id = wi.id
        """
    )

    op.drop_constraint(
        "fk_workspace_invitations_revoked_by_account_id",
        "workspace_invitations",
        type_="foreignkey",
    )
    op.drop_column("workspace_invitations", "revoked_by_account_id")
    op.drop_column("workspace_invitations", "revoked_at")
    op.drop_column("workspace_invitations", "use_count")
    op.drop_column("workspace_invitations", "max_uses")

    op.drop_index(
        op.f("ix_workspace_invitation_acceptances_invitation_id"),
        table_name="workspace_invitation_acceptances",
    )
    op.drop_table("workspace_invitation_acceptances")
