// src/api/scans.js

import api from "./axios";

export async function startChannelScan(channelId, scans, workspaceId) {
    const response = await api.post(
        `/channels/${encodeURIComponent(channelId)}/scan`,
        { scans },
        {
            params: { workspace_id: workspaceId },
        }
    );

    return response.data;
}

export async function startAllChannelsScan(scans, workspaceId) {
    const response = await api.post(
        "/channels/scan",
        { scans },
        {
            params: { workspace_id: workspaceId },
        }
    );

    return response.data;
}

export async function getScanStatus(scanId, workspaceId, signal) {
    const response = await api.get(
        `/scans/${encodeURIComponent(scanId)}`,
        {
            params: { workspace_id: workspaceId },
            signal,
        }
    );

    return response.data;
}
