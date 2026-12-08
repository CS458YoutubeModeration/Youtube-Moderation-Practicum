from datetime import datetime

from pydantic import BaseModel, Field


class PermissionGrant(BaseModel):
    permission: str = Field(min_length=1, max_length=100)
    scope_type: str = Field(pattern="^(workspace|channel)$")
    scope_id: int | None = Field(default=None, ge=1)


class InvitationCreateRequest(BaseModel):
    expires_in_days: int = Field(default=7, ge=1, le=365)
    permissions: list[PermissionGrant] = Field(default_factory=list)
    # 1 = single use (default). Any other value, or null for unlimited,
    # makes a reusable invitation, which only the workspace owner can create.
    max_uses: int | None = Field(default=1, ge=1, le=1000)


class InvitationCreatedResponse(BaseModel):
    id: int
    code: str
    workspace_id: int
    workspace_name: str
    created_at: datetime
    expires_at: datetime
    max_uses: int | None


class InvitationCodeRequest(BaseModel):
    code: str = Field(min_length=1, max_length=128)


class InvitationPreviewResponse(BaseModel):
    workspace_id: int
    workspace_name: str
    inviter_username: str
    channel_count: int
    expires_at: datetime
    max_uses: int | None
    use_count: int


class InvitationSummary(BaseModel):
    id: int
    created_by_username: str | None
    created_at: datetime
    expires_at: datetime
    max_uses: int | None
    use_count: int
    permission_count: int


class InvitationListResponse(BaseModel):
    invitations: list[InvitationSummary]


class InvitationRevokedResponse(BaseModel):
    id: int
    revoked_at: datetime


class InvitationAcceptedResponse(BaseModel):
    workspace_id: int
    workspace_name: str
    role: str


class WorkspaceMemberSummary(BaseModel):
    member_id: int
    account_id: int
    username: str
    role: str
    joined_at: datetime
    can_create_invites: bool
    permissions: list[PermissionGrant] = Field(default_factory=list)


class WorkspaceChannelSummary(BaseModel):
    workspace_channel_id: int
    channel_id: str
    channel_name: str


class WorkspaceMembersResponse(BaseModel):
    is_owner: bool
    can_create_invites: bool
    can_add_channel: bool
    can_manage_invite_permissions: bool
    can_manage_permissions: bool
    can_determine_invite_permissions: bool
    channels: list[WorkspaceChannelSummary]
    grantable_permissions: list[PermissionGrant]
    members: list[WorkspaceMemberSummary]


class WorkspaceLeftResponse(BaseModel):
    workspace_id: int
    left_at: datetime
    revoked_invitation_count: int


class MemberRemovedResponse(BaseModel):
    member_id: int
    account_id: int
    revoked_invitation_count: int


class InvitePermissionUpdate(BaseModel):
    enabled: bool


class InvitePermissionResponse(BaseModel):
    member_id: int
    can_create_invites: bool


class ModeratorPermissionsUpdate(BaseModel):
    permissions: list[PermissionGrant] = Field(default_factory=list)


class ModeratorPermissionsResponse(BaseModel):
    member_id: int
    can_create_invites: bool
    permissions: list[PermissionGrant]
