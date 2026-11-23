// src/api/channels.js
import api from "./axios";

const CHANNELS_ENDPOINT = "/channels/";

function mapChannel(channel) {
    return {
        id: channel.channel_id,
        name: channel.channel_name,
        avatar: channel.profile_pic,
        youtubeUrl: channel.channel_url,
        videoCount: channel.video_count ?? 0,
        subscriberCount: channel.sub_count ?? 0,
        viewCount: channel.total_views ?? 0,
        commentCount: channel.comment_count ?? 0,
    };
}

export async function getChannels(workspaceId) {
    if (!workspaceId) {
        throw new Error("A workspace ID is required.");
    }

    const response = await api.get(CHANNELS_ENDPOINT, {
        params: { workspace_id: workspaceId },
    });

    return response.data.map(mapChannel);
}

export async function addChannel(channelInput, workspaceId) {
    if (!workspaceId) {
        throw new Error("A workspace ID is required.");
    }

    const response = await api.post(
        CHANNELS_ENDPOINT,
        {
            channel_input: channelInput.trim(),
        },
        {
            params: { workspace_id: workspaceId },
        }
    );

    return mapChannel(response.data);
}

export async function deleteChannel(channelId, workspaceId) {
    if (!workspaceId) {
        throw new Error("A workspace ID is required.");
    }

    await api.delete(
        `${CHANNELS_ENDPOINT}${encodeURIComponent(channelId)}`,
        {
            params: { workspace_id: workspaceId },
        }
    );
}