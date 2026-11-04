// api/videos.js
import axios from "axios";

export async function getVideo(videoID) {
    const response = await axios.get(
        `/videos/${encodeURIComponent(videoID)}`
    );

    return response.data;
}

export async function getVideosByChannel(channelID, params = {}) {
    return getVideos({
        ...params,
        ch: channelID,
    });
}

function normalizeVideo(video) {
    return {
        ...video,
        youtubeVideoId: video.id,
        uploadedAt: video.published_at,
        thumbnailUrl: video.thumbnail_url,
        viewCount: video.view_count,
        likeCount: video.like_count,
        commentCount: video.comment_count,
        privacyStatus: video.privacy_status,
        isExcluded: video.is_excluded,
    };
}

export async function getVideos(params = {}) {
    const response = await axios.get("/videos/", {
        params: {
            page: 1,
            page_size: 24,
            sort: "newest",
            visibility: "all",
            ...params,
        },
    });

    return {
        ...response.data,
        items: response.data.items.map(normalizeVideo),
    };
}

export async function updateVideo(videoID, updates) {
    const response = await axios.patch(
        `/videos/${encodeURIComponent(videoID)}`,
        updates
    );

    return response.data;
}