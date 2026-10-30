// src/api/channels.js

import axios from "../AxiosConfig.jsx";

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

export async function getChannels() {
    const response = await axios.get(CHANNELS_ENDPOINT);
    return response.data.map(mapChannel);
}

export async function addChannel(channelInput) {
    const response = await axios.post(CHANNELS_ENDPOINT, {
        channel_input: channelInput.trim(),
    });

    return mapChannel(response.data);
}

export async function deleteChannel(channelId) {
    await axios.delete(`${CHANNELS_ENDPOINT}${encodeURIComponent(channelId)}`);
}