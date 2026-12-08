// src/api/workspaces.js
import api from "./axios";

export async function getWorkspaces() {
    const response = await api.get("/workspaces");
    return response.data.workspaces;
}

export async function getWorkspace(workspaceId) {
    const response = await api.get(`/workspaces/${workspaceId}`);
    return response.data;
}

export async function createWorkspace(name) {
    const response = await api.post("/workspaces", { name });
    return response.data;
}

export async function updateWorkspace(workspaceId, name) {
    const response = await api.patch(`/workspaces/${workspaceId}`, {
        name,
    });
    return response.data;
}

export async function getYoutubeApiKeyStatus(workspaceId) {
    const response = await api.get(
        `/workspaces/${workspaceId}/youtube-api-key`
    );
    return response.data;
}

export async function setYoutubeApiKey(workspaceId, apiKey) {
    const response = await api.put(
        `/workspaces/${workspaceId}/youtube-api-key`,
        { api_key: apiKey }
    );
    return response.data;
}

export async function deleteYoutubeApiKey(workspaceId) {
    const response = await api.delete(
        `/workspaces/${workspaceId}/youtube-api-key`
    );
    return response.data;
}

// mode: "shared" (backup for anyone's scans), "own" (last resort for your
// own scans only) or "never".
export async function setPersonalKeyUse(workspaceId, mode) {
    const response = await api.put(
        `/workspaces/${workspaceId}/youtube-api-key/personal-key-use`,
        { mode }
    );
    return response.data;
}
