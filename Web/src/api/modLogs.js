// api/modLogs.js
import api from "./axios";

export async function getModLogs(
    workspaceId,
    { action, page = 1, pageSize = 50 } = {},
    signal
) {
    const response = await api.get("/mod-logs/", {
        params: {
            workspace_id: workspaceId,
            action: action || undefined,
            page,
            page_size: pageSize,
        },
        signal,
    });

    return response.data;
}
