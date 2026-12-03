from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.db.models.workspace import Workspace
from app.db.models.workspace_channel import WorkspaceChannel
from app.db.models.workspace_member import WorkspaceMember
from app.db.models.workspace_permission import WorkspacePermission
from app.services.permission_catalog import PERMISSIONS_BY_KEY
from app.services.workspace_access import get_active_membership


def is_workspace_owner(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> bool:
    return db.scalar(
        select(Workspace.id).where(
            Workspace.id == workspace_id,
            Workspace.owner_id == account_id,
        )
    ) is not None


def get_member_permissions(
    db: Session,
    member_id: int,
    workspace_id: int,
) -> list[dict]:
    rows = db.scalars(
        select(WorkspacePermission)
        .join(
            WorkspaceMember,
            WorkspaceMember.id == WorkspacePermission.workspace_member_id,
        )
        .where(
            WorkspacePermission.workspace_member_id == member_id,
            WorkspaceMember.workspace_id == workspace_id,
            WorkspacePermission.permission.in_(PERMISSIONS_BY_KEY),
            or_(
                and_(
                    WorkspacePermission.scope_type == "workspace",
                    or_(
                        WorkspacePermission.scope_id.is_(None),
                        WorkspacePermission.scope_id == workspace_id,
                    ),
                ),
                and_(
                    WorkspacePermission.scope_type == "channel",
                    WorkspacePermission.scope_id.in_(
                        select(WorkspaceChannel.id).where(
                            WorkspaceChannel.workspace_id == workspace_id
                        )
                    ),
                ),
            ),
        )
        .order_by(
            WorkspacePermission.scope_type,
            WorkspacePermission.scope_id,
            WorkspacePermission.permission,
        )
    ).all()
    return [
        {
            "permission": row.permission,
            "scope_type": row.scope_type,
            "scope_id": row.scope_id,
        }
        for row in rows
    ]


def has_permission(
    db: Session,
    account_id: int,
    workspace_id: int,
    permission: str,
    scope_type: str,
    scope_id: int | None = None,
) -> bool:
    membership = get_active_membership(db, account_id, workspace_id)
    if membership.role == "owner" and is_workspace_owner(
        db, account_id, workspace_id
    ):
        return True

    query = select(WorkspacePermission.id).where(
        WorkspacePermission.workspace_member_id == membership.id,
        WorkspacePermission.permission == permission,
        WorkspacePermission.scope_type == scope_type,
    )
    if scope_type == "workspace":
        query = query.where(
            or_(
                WorkspacePermission.scope_id.is_(None),
                WorkspacePermission.scope_id == workspace_id,
            )
        )
    else:
        query = query.where(WorkspacePermission.scope_id == scope_id)
    return db.scalar(query.limit(1)) is not None


def require_permission(
    db: Session,
    account_id: int,
    workspace_id: int,
    permission: str,
    scope_type: str,
    scope_id: int | None = None,
) -> None:
    if not has_permission(
        db,
        account_id,
        workspace_id,
        permission,
        scope_type,
        scope_id,
    ):
        raise PermissionError("You do not have permission to perform this action.")


def get_workspace_channel_id(
    db: Session,
    workspace_id: int,
    channel_id: str,
) -> int | None:
    return db.scalar(
        select(WorkspaceChannel.id).where(
            WorkspaceChannel.workspace_id == workspace_id,
            WorkspaceChannel.channel_id == channel_id,
        )
    )


def require_channel_permission(
    db: Session,
    account_id: int,
    workspace_id: int,
    channel_id: str,
    permission: str,
) -> None:
    workspace_channel_id = get_workspace_channel_id(
        db,
        workspace_id,
        channel_id,
    )
    if workspace_channel_id is None:
        raise PermissionError("Channel is not part of this workspace.")
    require_permission(
        db,
        account_id,
        workspace_id,
        permission,
        "channel",
        workspace_channel_id,
    )

