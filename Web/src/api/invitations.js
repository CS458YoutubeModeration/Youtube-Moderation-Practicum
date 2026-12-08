import api from "./axios";

export async function getWorkspaceMembers(workspaceId) {
    const response = await api.get(`/workspaces/${workspaceId}/members`);
    return response.data;
}

export async function setInvitePermission(
    workspaceId,
    memberId,
    enabled
) {
    const response = await api.patch(
        `/workspaces/${workspaceId}/members/${memberId}/invite-permission`,
        { enabled }
    );
    return response.data;
}

export async function setModeratorPermissions(
    workspaceId,
    memberId,
    permissions
) {
    const response = await api.put(
        `/workspaces/${workspaceId}/members/${memberId}/permissions`,
        { permissions }
    );
    return response.data;
}

/**
 * maxUses: 1 for a single-use invitation, a larger number for a limited
 * reusable one, or null for unlimited uses until it expires. Only the
 * workspace owner can create reusable invitations.
 */
export async function createWorkspaceInvitation(
    workspaceId,
    expiresInDays,
    permissions = [],
    maxUses = 1
) {
    const response = await api.post(
        `/workspaces/${workspaceId}/invitations`,
        {
            expires_in_days: expiresInDays,
            permissions,
            max_uses: maxUses,
        }
    );
    return response.data;
}

export async function getWorkspaceInvitations(workspaceId) {
    const response = await api.get(`/workspaces/${workspaceId}/invitations`);
    return response.data;
}

export async function revokeWorkspaceInvitation(workspaceId, invitationId) {
    const response = await api.delete(
        `/workspaces/${workspaceId}/invitations/${invitationId}`
    );
    return response.data;
}

export async function getInvitationPreview(code) {
    const response = await api.post("/invitations/preview", { code });
    return response.data;
}

export async function acceptWorkspaceInvitation(code) {
    const response = await api.post("/invitations/accept", { code });
    return response.data;
}

// Owner only. Also revokes any pending invitations the moderator created.
export async function removeWorkspaceMember(workspaceId, memberId) {
    const response = await api.delete(
        `/workspaces/${workspaceId}/members/${memberId}`
    );
    return response.data;
}

// Moderators only: the owner cannot leave their own workspace.
export async function leaveWorkspace(workspaceId) {
    const response = await api.post(`/workspaces/${workspaceId}/leave`);
    return response.data;
}
