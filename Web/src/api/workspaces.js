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