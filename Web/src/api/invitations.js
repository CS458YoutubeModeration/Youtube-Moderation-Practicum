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

export async function removeWorkspaceMember(workspaceId, memberId) {
    await api.delete(`/workspaces/${workspaceId}/members/${memberId}`);
}

export async function createWorkspaceInvitation(
    workspaceId,
    expiresInDays,
    permissions = []
) {
    const response = await api.post(
        `/workspaces/${workspaceId}/invitations`,
        { expires_in_days: expiresInDays, permissions }
    );
    return response.data;
}

export async function getInvitationPreview(token) {
    const response = await api.get(
        `/invitations/${encodeURIComponent(token)}`
    );
    return response.data;
}

export async function acceptWorkspaceInvitation(token) {
    const response = await api.post(
        `/invitations/${encodeURIComponent(token)}/accept`
    );
    return response.data;
}
