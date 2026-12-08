from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.models.account import Account
from app.db.schemas.invitation import (
    InvitationAcceptedResponse,
    InvitationCodeRequest,
    InvitationCreateRequest,
    InvitationCreatedResponse,
    InvitationListResponse,
    InvitationPreviewResponse,
    InvitationRevokedResponse,
    InvitePermissionResponse,
    MemberRemovedResponse,
    WorkspaceLeftResponse,
    InvitePermissionUpdate,
    ModeratorPermissionsResponse,
    ModeratorPermissionsUpdate,
    WorkspaceMembersResponse,
)
from app.services.invitation_service import (
    accept_invitation,
    create_invitation,
    get_workspace_members,
    leave_workspace,
    list_invitations,
    preview_invitation,
    remove_member,
    revoke_invitation,
    set_member_permissions,
    set_invite_permission,
)


router = APIRouter(tags=["Invitations"])


@router.get(
    "/workspaces/{workspace_id}/members",
    response_model=WorkspaceMembersResponse,
)
def list_workspace_members(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return get_workspace_members(
        db,
        current_account.account_id,
        workspace_id,
    )


@router.post(
    "/workspaces/{workspace_id}/leave",
    response_model=WorkspaceLeftResponse,
)
def leave_workspace_route(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return leave_workspace(db, current_account.account_id, workspace_id)


@router.delete(
    "/workspaces/{workspace_id}/members/{member_id}",
    response_model=MemberRemovedResponse,
)
def remove_workspace_member(
    workspace_id: int,
    member_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return remove_member(
        db,
        current_account.account_id,
        workspace_id,
        member_id,
    )


@router.patch(
    "/workspaces/{workspace_id}/members/{member_id}/invite-permission",
    response_model=InvitePermissionResponse,
)
def update_invite_permission(
    workspace_id: int,
    member_id: int,
    request: InvitePermissionUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return set_invite_permission(
        db,
        current_account.account_id,
        workspace_id,
        member_id,
        request.enabled,
    )


@router.put(
    "/workspaces/{workspace_id}/members/{member_id}/permissions",
    response_model=ModeratorPermissionsResponse,
)
def update_moderator_permissions(
    workspace_id: int,
    member_id: int,
    request: ModeratorPermissionsUpdate,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return set_member_permissions(
        db,
        current_account.account_id,
        workspace_id,
        member_id,
        [permission.model_dump() for permission in request.permissions],
    )


@router.post(
    "/workspaces/{workspace_id}/invitations",
    response_model=InvitationCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_workspace_invitation(
    workspace_id: int,
    request: InvitationCreateRequest,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return create_invitation(
        db,
        current_account.account_id,
        workspace_id,
        request.expires_in_days,
        [permission.model_dump() for permission in request.permissions],
        request.max_uses,
    )


@router.get(
    "/workspaces/{workspace_id}/invitations",
    response_model=InvitationListResponse,
)
def list_workspace_invitations(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return list_invitations(db, current_account.account_id, workspace_id)


@router.delete(
    "/workspaces/{workspace_id}/invitations/{invitation_id}",
    response_model=InvitationRevokedResponse,
)
def revoke_workspace_invitation(
    workspace_id: int,
    invitation_id: int,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return revoke_invitation(
        db,
        current_account.account_id,
        workspace_id,
        invitation_id,
    )


# The code travels in the request body rather than the URL so it does not
# end up in access logs.
@router.post(
    "/invitations/preview",
    response_model=InvitationPreviewResponse,
)
def get_invitation_preview(
    request: InvitationCodeRequest,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return preview_invitation(db, request.code, current_account.account_id)


@router.post(
    "/invitations/accept",
    response_model=InvitationAcceptedResponse,
)
def accept_workspace_invitation(
    request: InvitationCodeRequest,
    db: Session = Depends(get_db),
    current_account: Account = Depends(get_current_account),
):
    return accept_invitation(db, request.code, current_account.account_id)
