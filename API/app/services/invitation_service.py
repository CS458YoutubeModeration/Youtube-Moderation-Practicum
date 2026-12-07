from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import HTTPException, status
from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models.account import Account
from app.db.models.workspace import Workspace
from app.db.models.workspace_channel import WorkspaceChannel
from app.db.models.workspace_channel_access import WorkspaceChannelAccess
from app.db.models.workspace_invitation import WorkspaceInvitation
from app.db.models.workspace_member import WorkspaceMember
from app.db.models.workspace_permission import WorkspacePermission
from app.db.models.channel import Channel
from app.services.permission_catalog import PERMISSIONS_BY_KEY
from app.services.ModLogService import (
    MODERATOR_ADDED,
    MODERATOR_REMOVED,
    log_action,
)
from app.services.permission_service import (
    get_member_permissions,
    has_permission,
    is_workspace_owner,
)
from app.services.workspace_access import (
    get_accessible_channel_ids,
    get_active_membership,
)


CREATE_INVITES_PERMISSION = "create_invites"


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _permission_query(workspace_member_id: int, workspace_id: int):
    return select(WorkspacePermission.id).where(
        WorkspacePermission.workspace_member_id == workspace_member_id,
        WorkspacePermission.permission == CREATE_INVITES_PERMISSION,
        WorkspacePermission.scope_type == "workspace",
        or_(
            WorkspacePermission.scope_id.is_(None),
            WorkspacePermission.scope_id == workspace_id,
        ),
    )


def _ensure_invitation_is_available(
    invitation: WorkspaceInvitation,
) -> None:
    if invitation.accepted_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invitation has already been used.",
        )

    expires_at = invitation.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invitation has expired.",
        )


def _has_create_invites_permission(
    db: Session,
    membership: WorkspaceMember,
) -> bool:
    if membership.role == "owner":
        return db.scalar(
            select(Workspace.id).where(
                Workspace.id == membership.workspace_id,
                Workspace.owner_id == membership.account_id,
            )
        ) is not None

    return db.scalar(
        _permission_query(membership.id, membership.workspace_id).limit(1)
    ) is not None


def _require_invite_creator(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> WorkspaceMember:
    try:
        membership = get_active_membership(
            db,
            account_id,
            workspace_id,
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    if not _has_create_invites_permission(db, membership):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only workspace owners or moderators with invite permission can create invitations.",
        )

    return membership


def _get_valid_invitation(db: Session, token: str) -> WorkspaceInvitation:
    invitation = db.scalar(
        select(WorkspaceInvitation).where(
            WorkspaceInvitation.token_hash == _token_hash(token)
        )
    )

    if invitation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found.",
        )

    _ensure_invitation_is_available(invitation)
    return invitation


def get_workspace_members(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> dict:
    try:
        current_membership = get_active_membership(
            db,
            account_id,
            workspace_id,
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    rows = db.execute(
        select(WorkspaceMember, Account.username)
        .join(Account, Account.account_id == WorkspaceMember.account_id)
        .where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.status == "active",
        )
        .order_by(WorkspaceMember.joined_at, Account.username)
    ).all()

    member_ids = [membership.id for membership, _ in rows]
    invite_permission_member_ids = set()

    if member_ids:
        invite_permission_member_ids = set(
            db.scalars(
                select(WorkspacePermission.workspace_member_id).where(
                    WorkspacePermission.workspace_member_id.in_(member_ids),
                    WorkspacePermission.permission == CREATE_INVITES_PERMISSION,
                    WorkspacePermission.scope_type == "workspace",
                    or_(
                        WorkspacePermission.scope_id.is_(None),
                        WorkspacePermission.scope_id == workspace_id,
                    ),
                )
            ).all()
        )

    owner = is_workspace_owner(db, account_id, workspace_id)
    channels = db.execute(
        select(WorkspaceChannel.id, WorkspaceChannel.channel_id, Channel.channel_name)
        .join(Channel, Channel.channel_id == WorkspaceChannel.channel_id)
        .where(WorkspaceChannel.workspace_id == workspace_id)
        .order_by(Channel.channel_name)
    ).all()
    channel_summaries = [
        {
            "workspace_channel_id": workspace_channel_id,
            "channel_id": channel_id,
            "channel_name": channel_name,
        }
        for workspace_channel_id, channel_id, channel_name in channels
    ]

    if owner:
        grantable_permissions = [
            {
                "permission": key,
                "scope_type": definition["scope_type"],
                "scope_id": (
                    workspace_id
                    if definition["scope_type"] == "workspace"
                    else channel["workspace_channel_id"]
                ),
            }
            for key, definition in PERMISSIONS_BY_KEY.items()
            for channel in (
                channel_summaries
                if definition["scope_type"] == "channel"
                else [None]
            )
        ]
    else:
        accessible_channel_ids = set(
            get_accessible_channel_ids(db, account_id, workspace_id)
        )
        channel_id_by_workspace_channel_id = {
            channel["workspace_channel_id"]: channel["channel_id"]
            for channel in channel_summaries
        }
        grantable_permissions = [
            permission
            for permission in get_member_permissions(
                db,
                current_membership.id,
                workspace_id,
            )
            if permission["scope_type"] == "workspace"
            or channel_id_by_workspace_channel_id.get(
                permission["scope_id"]
            ) in accessible_channel_ids
        ]

    can_create_invites = has_permission(
        db,
        account_id,
        workspace_id,
        CREATE_INVITES_PERMISSION,
        "workspace",
    )
    can_determine_invite_permissions = has_permission(
        db,
        account_id,
        workspace_id,
        "determine_invite_permissions",
        "workspace",
    )
    can_add_channel = has_permission(
        db,
        account_id,
        workspace_id,
        "add_channel",
        "workspace",
    )

    return {
        "can_create_invites": can_create_invites,
        "can_add_channel": can_add_channel,
        "can_manage_invite_permissions": owner,
        "can_manage_permissions": owner,
        "can_determine_invite_permissions": can_determine_invite_permissions,
        "channels": channel_summaries,
        "grantable_permissions": grantable_permissions,
        "members": [
            {
                "member_id": membership.id,
                "account_id": membership.account_id,
                "username": username,
                "role": membership.role,
                "joined_at": membership.joined_at,
                "can_create_invites": (
                    membership.id in invite_permission_member_ids
                ),
                "permissions": get_member_permissions(
                    db,
                    membership.id,
                    workspace_id,
                ),
            }
            for membership, username in rows
        ],
    }


def create_invitation(
    db: Session,
    account_id: int,
    workspace_id: int,
    expires_in_days: int,
    permissions: list[dict] | None = None,
) -> dict:
    membership = _require_invite_creator(db, account_id, workspace_id)

    requested_permissions = _normalize_permission_grants(
        db,
        workspace_id,
        permissions or [],
        channel_ids=get_accessible_channel_ids(db, account_id, workspace_id),
    )
    if requested_permissions:
        can_determine = has_permission(
            db,
            account_id,
            workspace_id,
            "determine_invite_permissions",
            "workspace",
        )
        if not can_determine:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to set invitee permissions.",
            )

        if not is_workspace_owner(db, account_id, workspace_id):
            allowed = {
                _permission_grant_key(grant)
                for grant in get_member_permissions(
                    db,
                    membership.id,
                    workspace_id,
                )
            }
            if any(
                _permission_grant_key(grant) not in allowed
                for grant in requested_permissions
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Moderators can only grant permissions they hold.",
                )

    workspace = db.get(Workspace, workspace_id)
    if workspace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found.",
        )

    token = secrets.token_urlsafe(32)
    created_at = datetime.now(timezone.utc)
    invitation = WorkspaceInvitation(
        workspace_id=workspace_id,
        token_hash=_token_hash(token),
        created_by_account_id=account_id,
        channel_ids=get_accessible_channel_ids(
            db,
            account_id,
            workspace_id,
        ),
        permissions=requested_permissions,
        created_at=created_at,
        expires_at=created_at + timedelta(days=expires_in_days),
    )

    db.add(invitation)
    db.commit()
    db.refresh(invitation)

    return {
        "token": token,
        "workspace_id": workspace_id,
        "workspace_name": workspace.name,
        "created_at": invitation.created_at,
        "expires_at": invitation.expires_at,
    }


def preview_invitation(db: Session, token: str) -> dict:
    invitation = _get_valid_invitation(db, token)
    workspace = db.get(Workspace, invitation.workspace_id)
    inviter = db.get(Account, invitation.created_by_account_id)

    if workspace is None or inviter is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation is no longer available.",
        )

    return {
        "workspace_id": workspace.id,
        "workspace_name": workspace.name,
        "inviter_username": inviter.username,
        "channel_count": len(invitation.channel_ids or []),
        "expires_at": invitation.expires_at,
    }


def accept_invitation(
    db: Session,
    token: str,
    account_id: int,
) -> dict:
    invitation = db.scalar(
        select(WorkspaceInvitation)
        .where(WorkspaceInvitation.token_hash == _token_hash(token))
        .with_for_update()
    )

    if invitation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found.",
        )

    # Recheck expiry and use status while holding the row lock so only one
    # account can consume this token.
    _ensure_invitation_is_available(invitation)

    existing_member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == invitation.workspace_id,
            WorkspaceMember.account_id == account_id,
        )
    )
    if existing_member is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This account already has a membership record for the workspace.",
        )

    workspace = db.get(Workspace, invitation.workspace_id)
    if workspace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found.",
        )

    membership = WorkspaceMember(
        workspace_id=invitation.workspace_id,
        account_id=account_id,
        role="moderator",
        status="active",
    )
    db.add(membership)

    try:
        db.flush()

        invited_channel_ids = invitation.channel_ids or []
        if invited_channel_ids:
            channel_access_rows = db.execute(
                select(WorkspaceChannel.id).where(
                    WorkspaceChannel.workspace_id == invitation.workspace_id,
                    WorkspaceChannel.channel_id.in_(invited_channel_ids),
                )
            ).all()

            for (workspace_channel_id,) in channel_access_rows:
                db.add(
                    WorkspaceChannelAccess(
                        workspace_member_id=membership.id,
                        workspace_channel_id=workspace_channel_id,
                        can_access=True,
                    )
                )

        for permission in invitation.permissions or []:
            db.add(
                WorkspacePermission(
                    workspace_member_id=membership.id,
                    permission=permission["permission"],
                    scope_type=permission["scope_type"],
                    scope_id=permission.get("scope_id"),
                    granted_by=invitation.created_by_account_id,
                )
            )

        invitation.accepted_by_account_id = account_id
        invitation.accepted_at = datetime.now(timezone.utc)

        new_moderator = db.get(Account, account_id)
        inviter = db.get(Account, invitation.created_by_account_id)
        new_username = new_moderator.username if new_moderator else None
        inviter_username = inviter.username if inviter else None

        log_action(
            db,
            action=MODERATOR_ADDED,
            content=(
                f'Added moderator "{new_username or account_id}"'
                + (f" (invited by {inviter_username})" if inviter_username else "")
            ),
            workspace_id=invitation.workspace_id,
            # "By" is whoever created the invite link.
            account_id=invitation.created_by_account_id,
            details={
                "moderator": {
                    "account_id": account_id,
                    "username": new_username,
                },
                "invited_by": {
                    "account_id": invitation.created_by_account_id,
                    "username": inviter_username,
                },
                "invitation_id": invitation.id,
            },
        )

        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This account already has a membership record for the workspace.",
        ) from exc

    return {
        "workspace_id": workspace.id,
        "workspace_name": workspace.name,
        "role": membership.role,
    }


def set_invite_permission(
    db: Session,
    account_id: int,
    workspace_id: int,
    member_id: int,
    enabled: bool,
) -> dict:
    current = set_member_permissions(
        db,
        account_id,
        workspace_id,
        member_id,
        [
            grant
            for grant in _get_member_permission_list(db, workspace_id, member_id)
            if grant["permission"] != CREATE_INVITES_PERMISSION
        ]
        + (
            [{"permission": CREATE_INVITES_PERMISSION, "scope_type": "workspace", "scope_id": workspace_id}]
            if enabled
            else []
        ),
    )
    return {
        "member_id": member_id,
        "can_create_invites": current["can_create_invites"],
    }


def _permission_grant_key(grant: dict) -> tuple:
    scope_id = grant.get("scope_id")
    if grant.get("scope_type") == "workspace":
        scope_id = None
    return grant["permission"], grant["scope_type"], scope_id


def _normalize_permission_grants(
    db: Session,
    workspace_id: int,
    grants: list[dict],
    channel_ids: list[str] | None = None,
) -> list[dict]:
    valid_workspace_channel_ids = set(
        db.scalars(
            select(WorkspaceChannel.id).where(
                WorkspaceChannel.workspace_id == workspace_id,
                *(
                    [WorkspaceChannel.channel_id.in_(channel_ids)]
                    if channel_ids is not None
                    else []
                ),
            )
        ).all()
    )
    normalized = []
    seen = set()
    for grant in grants:
        key = grant.get("permission")
        definition = PERMISSIONS_BY_KEY.get(key)
        scope_type = grant.get("scope_type")
        scope_id = grant.get("scope_id")
        if definition is None or definition["scope_type"] != scope_type:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="An invitation contains an unsupported permission scope.",
            )

        if scope_type == "workspace":
            if scope_id not in (None, workspace_id):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Workspace permission scope does not match this workspace.",
                )
            scope_id = workspace_id
        elif scope_id not in valid_workspace_channel_ids:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Channel permission scope is not available to this inviter.",
            )

        normalized_grant = {
            "permission": key,
            "scope_type": scope_type,
            "scope_id": scope_id,
        }
        grant_key = _permission_grant_key(normalized_grant)
        if grant_key in seen:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Duplicate permission grants are not allowed.",
            )
        seen.add(grant_key)
        normalized.append(normalized_grant)
    return normalized


def _get_member_permission_list(
    db: Session,
    workspace_id: int,
    member_id: int,
) -> list[dict]:
    member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.id == member_id,
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.status == "active",
            WorkspaceMember.role == "moderator",
        )
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active moderator not found in this workspace.",
        )
    return get_member_permissions(db, member.id, workspace_id)


def set_member_permissions(
    db: Session,
    account_id: int,
    workspace_id: int,
    member_id: int,
    grants: list[dict],
) -> dict:
    try:
        get_active_membership(db, account_id, workspace_id)
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    if not is_workspace_owner(db, account_id, workspace_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the workspace owner can change moderator permissions.",
        )

    member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.id == member_id,
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.status == "active",
            WorkspaceMember.role == "moderator",
        )
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active moderator not found in this workspace.",
        )

    normalized = _normalize_permission_grants(
        db,
        workspace_id,
        grants,
    )
    existing = db.scalars(
        select(WorkspacePermission).where(
            WorkspacePermission.workspace_member_id == member.id,
            WorkspacePermission.permission.in_(PERMISSIONS_BY_KEY),
        )
    ).all()
    for permission in existing:
        db.delete(permission)

    for grant in normalized:
        db.add(
            WorkspacePermission(
                workspace_member_id=member.id,
                permission=grant["permission"],
                scope_type=grant["scope_type"],
                scope_id=grant["scope_id"],
                granted_by=account_id,
            )
        )

    db.commit()

    return {
        "member_id": member.id,
        "can_create_invites": any(
            grant["permission"] == CREATE_INVITES_PERMISSION
            and grant["scope_type"] == "workspace"
            for grant in normalized
        ),
        "permissions": normalized,
    }


def remove_member(
    db: Session,
    account_id: int,
    workspace_id: int,
    member_id: int,
) -> None:
    """
    Remove a moderator from a workspace. Only the workspace owner can do this.

    The membership and its channel access and permissions are deleted, so
    the account can be invited again later. The moderation log keeps the
    removed moderator's username.
    """
    try:
        get_active_membership(db, account_id, workspace_id)
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    if not is_workspace_owner(db, account_id, workspace_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the workspace owner can remove moderators.",
        )

    member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.id == member_id,
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.role == "moderator",
        )
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Moderator not found in this workspace.",
        )

    removed_account = db.get(Account, member.account_id)
    removed_username = removed_account.username if removed_account else None
    removed_account_id = member.account_id

    try:
        db.execute(
            delete(WorkspacePermission).where(
                WorkspacePermission.workspace_member_id == member.id
            )
        )
        db.execute(
            delete(WorkspaceChannelAccess).where(
                WorkspaceChannelAccess.workspace_member_id == member.id
            )
        )
        db.delete(member)

        log_action(
            db,
            action=MODERATOR_REMOVED,
            content=(
                f'Removed moderator "{removed_username or removed_account_id}"'
            ),
            workspace_id=workspace_id,
            account_id=account_id,
            details={
                "moderator": {
                    "account_id": removed_account_id,
                    "username": removed_username,
                },
            },
        )

        db.commit()
    except Exception:
        db.rollback()
        raise
