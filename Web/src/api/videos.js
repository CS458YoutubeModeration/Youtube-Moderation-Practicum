// api/videos.js
import axios from "axios";

export async function getVideo(videoID) {
    const response = await axios.get(`/videos/?v=${videoID}`);
    return response.data;
}

export async function getVideosByChannel(channelID) {
    const response = await axios.get(`/videos/?ch=${channelID}`);
    return response.data;
}