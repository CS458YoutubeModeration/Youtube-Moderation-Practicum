"""Make flagged and reviewed comment states exclusive.

Revision ID: 20261203_exclusive_review_state
Revises: 20261202_invite_perms
Create Date: 2026-12-03 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261203_exclusive_review_state"
down_revision: Union[str, Sequence[str], None] = "20261202_invite_perms"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE workspace_comment_states
            SET is_reviewed = false,
                reviewer_account_id = NULL,
                reviewed_at = NULL
            WHERE needs_review = true
              AND is_reviewed = true
            """
        )
    )


def downgrade() -> None:
    pass
