from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import threading
import time

from fastapi import HTTPException, status
from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models.account import Account
from app.db.models.workspace import Workspace
from app.db.models.workspace_channel import WorkspaceChannel
from app.db.models.workspace_channel_access import WorkspaceChannelAccess
from app.db.models.workspace_invitation import (
    WorkspaceInvitation,
    WorkspaceInvitationAcceptance,
)
from app.db.models.workspace_member import WorkspaceMember
from app.db.models.workspace_permission import WorkspacePermission
from app.db.models.channel import Channel
from app.services.permission_catalog import PERMISSIONS_BY_KEY
from app.services.ModLogService import (
    INVITATION_CREATED,
    INVITATION_REVOKED,
    MODERATOR_ADDED,
    log_action,
    log_moderator_left,
    log_moderator_removed,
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

# Invitation codes are typed by people, so leave out characters that look
# alike (0/O, 1/I/L). 31 symbols ** 8 characters is about 8.5e11 codes.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 8
_CODE_GENERATION_ATTEMPTS = 5

# Limit failed code lookups per account so codes cannot be guessed.
# This is kept in process memory: each API worker counts separately and the
# counts reset on restart.
_FAILED_LOOKUP_LIMIT = 10
_FAILED_LOOKUP_WINDOW_SECONDS = 15 * 60
_failed_lookups: dict[int, deque[float]] = defaultdict(deque)
_failed_lookups_lock = threading.Lock()


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _generate_code() -> str:
    return "".join(
        secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH)
    )


def _format_code(code: str) -> str:
    return f"{code[:4]}-{code[4:]}"


def _normalize_code(raw: str) -> str:
    """Upper-case the code and drop dashes, spaces and other separators."""
    return "".join(ch for ch in raw.upper() if ch.isalnum())


def _candidate_hashes(raw: str) -> list[str]:
    hashes = {_token_hash(_normalize_code(raw))}
    stripped = raw.strip()
    if stripped:
        # Invitation links created before codes existed hold long
        # case-sensitive tokens; match those exactly.
        hashes.add(_token_hash(stripped))
    return list(hashes)


def _check_lookup_rate_limit(account_id: int) -> None:
    cutoff = time.monotonic() - _FAILED_LOOKUP_WINDOW_SECONDS
    with _failed_lookups_lock:
        attempts = _failed_lookups.get(account_id)
        if not attempts:
            return
        while attempts and attempts[0] <= cutoff:
            attempts.popleft()
        if not attempts:
            del _failed_lookups[account_id]
            return
        if len(attempts) >= _FAILED_LOOKUP_LIMIT:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many invalid invitation codes. Try again later.",
            )


def _record_failed_lookup(account_id: int) -> None:
    with _failed_lookups_lock:
        _failed_lookups[account_id].append(time.monotonic())


def _iso(moment: datetime) -> str:
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def _describe_uses(max_uses: int | None) -> str:
    if max_uses is None:
        return "unlimited uses"
    return f"up to {max_uses} uses"


def _revocable_invitations_clause(
    db: Session,
    account_id: int,
    workspace_id: int,
):
    """Which invitations this account may see and revoke.

    Callers must already have checked _require_invite_creator. The owner
    may see and revoke every invitation in the workspace; anyone else only
    the ones they created. Listing and revoking both use this so the two
    rules cannot drift apart.
    """
    if is_workspace_owner(db, account_id, workspace_id):
        return WorkspaceInvitation.workspace_id == workspace_id
    return (WorkspaceInvitation.workspace_id == workspace_id) & (
        WorkspaceInvitation.created_by_account_id == account_id
    )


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
    if invitation.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invitation has been revoked.",
        )

    if (
        invitation.max_uses is not None
        and invitation.use_count >= invitation.max_uses
    ):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail=(
                "This invitation has already been used."
                if invitation.max_uses == 1
                else "This invitation has reached its use limit."
            ),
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


def _get_valid_invitation(
    db: Session,
    code: str,
    account_id: int,
    for_update: bool = False,
) -> WorkspaceInvitation:
    _check_lookup_rate_limit(account_id)

    query = select(WorkspaceInvitation).where(
        WorkspaceInvitation.token_hash.in_(_candidate_hashes(code))
    )
    if for_update:
        query = query.with_for_update()

    invitation = db.scalar(query)

    if invitation is None:
        _record_failed_lookup(account_id)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found. Check the code and try again.",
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
        "is_owner": owner,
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
    max_uses: int | None = 1,
) -> dict:
    membership = _require_invite_creator(db, account_id, workspace_id)

    if max_uses != 1 and not is_workspace_owner(db, account_id, workspace_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the workspace owner can create reusable invitations.",
        )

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

    workspace_name = workspace.name
    channel_ids = get_accessible_channel_ids(db, account_id, workspace_id)

    for attempt in range(_CODE_GENERATION_ATTEMPTS):
        code = _generate_code()
        created_at = datetime.now(timezone.utc)
        invitation = WorkspaceInvitation(
            workspace_id=workspace_id,
            token_hash=_token_hash(code),
            created_by_account_id=account_id,
            channel_ids=channel_ids,
            permissions=requested_permissions,
            created_at=created_at,
            expires_at=created_at + timedelta(days=expires_in_days),
            max_uses=max_uses,
            use_count=0,
        )

        db.add(invitation)
        try:
            # Flush first so a code collision is caught before logging and
            # the log entry can name the invitation id.
            db.flush()
            if max_uses != 1:
                creator = db.get(Account, account_id)
                creator_username = creator.username if creator else None
                log_action(
                    db,
                    action=INVITATION_CREATED,
                    content=(
                        f"Created reusable invitation #{invitation.id} "
                        f"({_describe_uses(max_uses)}) at "
                        f"{_iso(created_at)}; expires at "
                        f"{_iso(invitation.expires_at)}."
                    ),
                    workspace_id=workspace_id,
                    account_id=account_id,
                    details={
                        "invitation_id": invitation.id,
                        "created_by": {
                            "account_id": account_id,
                            "username": creator_username,
                        },
                        "created_at": created_at.isoformat(),
                        "expires_at": invitation.expires_at.isoformat(),
                        "max_uses": max_uses,
                    },
                )
            db.commit()
        except IntegrityError:
            # The code collided with an existing one; try a new code.
            db.rollback()
            if attempt == _CODE_GENERATION_ATTEMPTS - 1:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Unable to generate an invitation code. Try again.",
                )
            continue
        break

    db.refresh(invitation)

    return {
        "id": invitation.id,
        "code": _format_code(code),
        "workspace_id": workspace_id,
        "workspace_name": workspace_name,
        "created_at": invitation.created_at,
        "expires_at": invitation.expires_at,
        "max_uses": invitation.max_uses,
    }


def list_invitations(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> dict:
    """List invitations that can still be accepted.

    Only invitations the caller is allowed to revoke are returned.
    """
    _require_invite_creator(db, account_id, workspace_id)

    query = (
        select(WorkspaceInvitation, Account.username)
        .outerjoin(
            Account,
            Account.account_id == WorkspaceInvitation.created_by_account_id,
        )
        .where(
            _revocable_invitations_clause(db, account_id, workspace_id),
            WorkspaceInvitation.revoked_at.is_(None),
            WorkspaceInvitation.expires_at > datetime.now(timezone.utc),
            or_(
                WorkspaceInvitation.max_uses.is_(None),
                WorkspaceInvitation.use_count < WorkspaceInvitation.max_uses,
            ),
        )
        .order_by(WorkspaceInvitation.created_at.desc())
    )

    return {
        "invitations": [
            {
                "id": invitation.id,
                "created_by_username": username,
                "created_at": invitation.created_at,
                "expires_at": invitation.expires_at,
                "max_uses": invitation.max_uses,
                "use_count": invitation.use_count,
                "permission_count": len(invitation.permissions or []),
            }
            for invitation, username in db.execute(query).all()
        ]
    }


def revoke_invitation(
    db: Session,
    account_id: int,
    workspace_id: int,
    invitation_id: int,
) -> dict:
    """Revoke an invitation so it can no longer be accepted.

    The owner can revoke any invitation in the workspace. Other members can
    revoke invitations they created while they still hold invite permission.
    Members who already joined through the invitation are not affected.
    """
    _require_invite_creator(db, account_id, workspace_id)

    # Invitations the caller may not revoke are reported as not found, so
    # their existence is not revealed either.
    invitation = db.scalar(
        select(WorkspaceInvitation)
        .where(
            WorkspaceInvitation.id == invitation_id,
            _revocable_invitations_clause(db, account_id, workspace_id),
        )
        .with_for_update()
    )
    if invitation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found.",
        )

    if invitation.revoked_at is None:
        revoked_at = datetime.now(timezone.utc)
        invitation.revoked_at = revoked_at
        invitation.revoked_by_account_id = account_id
        revoker = db.get(Account, account_id)
        revoker_username = revoker.username if revoker else None
        log_action(
            db,
            action=INVITATION_REVOKED,
            content=(
                f"Revoked invitation #{invitation.id} at "
                f"{_iso(revoked_at)}."
            ),
            workspace_id=workspace_id,
            account_id=account_id,
            details={
                "invitation_id": invitation.id,
                "revoked_by": {
                    "account_id": account_id,
                    "username": revoker_username,
                },
                "revoked_at": revoked_at.isoformat(),
                "created_by_account_id": invitation.created_by_account_id,
                "max_uses": invitation.max_uses,
                "use_count": invitation.use_count,
            },
        )
        db.commit()
        db.refresh(invitation)

    return {
        "id": invitation.id,
        "revoked_at": invitation.revoked_at,
    }


def preview_invitation(db: Session, code: str, account_id: int) -> dict:
    invitation = _get_valid_invitation(db, code, account_id)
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
        "max_uses": invitation.max_uses,
        "use_count": invitation.use_count,
    }


def accept_invitation(
    db: Session,
    code: str,
    account_id: int,
) -> dict:
    # Lock the row while checking expiry, revocation and the use count so
    # concurrent accepts cannot go past max_uses.
    invitation = _get_valid_invitation(
        db,
        code,
        account_id,
        for_update=True,
    )

    existing_member = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == invitation.workspace_id,
            WorkspaceMember.account_id == account_id,
        )
    )
    if existing_member is not None and existing_member.status != "removed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already a member of this workspace.",
        )

    workspace = db.get(Workspace, invitation.workspace_id)
    if workspace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found.",
        )

    if existing_member is not None:
        # A moderator who was removed is coming back. Removal deleted their
        # permissions and channel access, so they start again with only
        # what this invitation grants.
        membership = existing_member
        membership.role = "moderator"
        membership.status = "active"
        membership.joined_at = datetime.now(timezone.utc)
        membership.personal_key_use = "own"
    else:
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

        accepted_at = datetime.now(timezone.utc)
        db.add(
            WorkspaceInvitationAcceptance(
                invitation_id=invitation.id,
                account_id=account_id,
                accepted_at=accepted_at,
            )
        )
        invitation.use_count += 1

        new_moderator = db.get(Account, account_id)
        inviter = db.get(Account, invitation.created_by_account_id)
        new_username = new_moderator.username if new_moderator else None
        inviter_username = inviter.username if inviter else None
        is_reusable = invitation.max_uses != 1

        content = (
            f'Added moderator "{new_username or account_id}": accepted '
            f"invitation #{invitation.id} created by "
            f"{inviter_username or 'a deleted account'} at "
            f"{_iso(accepted_at)}"
        )
        if is_reusable:
            limit = (
                "no limit"
                if invitation.max_uses is None
                else f"limit {invitation.max_uses}"
            )
            content += (
                f" (reusable invitation, use {invitation.use_count}, {limit})"
            )

        log_action(
            db,
            action=MODERATOR_ADDED,
            content=content + ".",
            workspace_id=invitation.workspace_id,
            # "By" is whoever created the invitation.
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
                "accepted_at": accepted_at.isoformat(),
                "reusable": is_reusable,
                "use_count": invitation.use_count,
                "max_uses": invitation.max_uses,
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


def _deactivate_membership(
    db: Session,
    member: WorkspaceMember,
    acting_account_id: int,
    now: datetime | None = None,
) -> list[WorkspaceInvitation]:
    """End a moderator's membership. Used by both removal and leaving.

    The membership is kept with status "removed" so a new invitation can
    reactivate it. Permissions and channel access are deleted, and pending
    invitations the moderator created are revoked so they cannot be used
    to rejoin or add others. Returns the revoked invitations. Does not
    commit.
    """
    now = now or datetime.now(timezone.utc)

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

    pending_invitations = db.scalars(
        select(WorkspaceInvitation).where(
            WorkspaceInvitation.workspace_id == member.workspace_id,
            WorkspaceInvitation.created_by_account_id == member.account_id,
            WorkspaceInvitation.revoked_at.is_(None),
            WorkspaceInvitation.expires_at > now,
            or_(
                WorkspaceInvitation.max_uses.is_(None),
                WorkspaceInvitation.use_count < WorkspaceInvitation.max_uses,
            ),
        )
    ).all()
    for invitation in pending_invitations:
        invitation.revoked_at = now
        invitation.revoked_by_account_id = acting_account_id

    member.status = "removed"
    return list(pending_invitations)


def leave_workspace(
    db: Session,
    account_id: int,
    workspace_id: int,
) -> dict:
    """Let a moderator leave a workspace.

    The owner cannot leave, because the workspace would have no owner.
    """
    member = db.scalar(
        select(WorkspaceMember)
        .where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.account_id == account_id,
            WorkspaceMember.status == "active",
        )
        .with_for_update()
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="You are not an active member of this workspace.",
        )

    if member.role == "owner" or is_workspace_owner(db, account_id, workspace_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The workspace owner cannot leave their own workspace.",
        )

    left_at = datetime.now(timezone.utc)
    pending_invitations = _deactivate_membership(
        db,
        member,
        acting_account_id=account_id,
        now=left_at,
    )

    account = db.get(Account, account_id)
    log_moderator_left(
        db,
        workspace_id=workspace_id,
        account_id=account_id,
        username=account.username if account else None,
        left_at=left_at,
        revoked_invitation_ids=[
            invitation.id for invitation in pending_invitations
        ],
    )

    db.commit()

    return {
        "workspace_id": workspace_id,
        "left_at": left_at,
        "revoked_invitation_count": len(pending_invitations),
    }


def remove_member(
    db: Session,
    account_id: int,
    workspace_id: int,
    member_id: int,
) -> dict:
    """Remove a moderator from a workspace. Only the owner can do this.

    The membership is kept with status "removed" so it can be reactivated
    by a new invitation. The moderator's permissions and channel access are
    deleted, and any pending invitations they created are revoked so they
    cannot be used to rejoin or add others.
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
        select(WorkspaceMember)
        .where(
            WorkspaceMember.id == member_id,
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.status == "active",
            WorkspaceMember.role == "moderator",
        )
        .with_for_update()
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active moderator not found in this workspace.",
        )

    pending_invitations = _deactivate_membership(
        db,
        member,
        acting_account_id=account_id,
    )

    removed_account = db.get(Account, member.account_id)
    log_moderator_removed(
        db,
        workspace_id=workspace_id,
        removed_by_account_id=account_id,
        removed_account_id=member.account_id,
        removed_username=(
            removed_account.username if removed_account else None
        ),
        revoked_invitation_ids=[
            invitation.id for invitation in pending_invitations
        ],
    )

    db.commit()

    return {
        "member_id": member.id,
        "account_id": member.account_id,
        "revoked_invitation_count": len(pending_invitations),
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
