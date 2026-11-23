# app/services/workspace_access.py
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.workspace_member import WorkspaceMember
from app.db.models.workspace_channel import WorkspaceChannel
from app.db.models.workspace_channel_access import WorkspaceChannelAccess


def get_active_membership(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> WorkspaceMember:
    membership = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.account_id == account_id,
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.status == "active",
        )
    )

    if membership is None:
        raise PermissionError("You are not an active member of this workspace.")

    return membership


def get_accessible_channel_ids(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> list[str]:
    membership = get_active_membership(
        db=db,
        account_id=account_id,
        workspace_id=workspace_id,
    )

    # Owners have access to every channel in their workspace.
    if membership.role == "owner":
        return list(
            db.scalars(
                select(WorkspaceChannel.channel_id)
                .where(WorkspaceChannel.workspace_id == workspace_id)
                .order_by(WorkspaceChannel.channel_id)
            ).all()
        )

    # Moderators only have access to explicitly granted channels.
    return list(
        db.scalars(
            select(WorkspaceChannel.channel_id)
            .join(
                WorkspaceChannelAccess,
                WorkspaceChannelAccess.workspace_channel_id
                == WorkspaceChannel.id,
            )
            .where(
                WorkspaceChannel.workspace_id == workspace_id,
                WorkspaceChannelAccess.workspace_member_id == membership.id,
                WorkspaceChannelAccess.can_access.is_(True),
            )
            .order_by(WorkspaceChannel.channel_id)
        ).all()
    )
