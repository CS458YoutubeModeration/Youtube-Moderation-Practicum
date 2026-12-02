// api/videos.js
import api from "./axios";

export async function getVideo(videoID, workspaceId) {
    const response = await api.get(
        `/videos/${encodeURIComponent(videoID)}`,
        {
            params: { workspace_id: workspaceId },
        }
    );

    return normalizeVideo(response.data);
}

export async function getVideosByChannel(
    channelID,
    workspaceId,
    params = {}
) {
    return getVideos(workspaceId, {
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
        lastScannedAt: video.last_scanned_at,
        commentsCollectedCount: video.comments_collected_count ?? 0,
        commentsUnreviewedCount: video.comments_unreviewed_count ?? 0,
        commentsFlaggedCount: video.comments_flagged_count ?? 0,
        privacyStatus: video.privacy_status,
        isExcluded: video.is_excluded,
    };
}

export async function getVideos(workspaceId, params = {}) {
    const { signal, ...queryParams } = params;

    const response = await api.get("/videos/", {
        params: {
            workspace_id: workspaceId,
            page: 1,
            page_size: 24,
            sort: "newest",
            visibility: "all",
            ...queryParams,
        },
        signal,
    });

    return {
        ...response.data,
        items: response.data.items.map(normalizeVideo),
    };
}

export async function updateVideo(videoID, workspaceId, updates) {
    const response = await api.patch(
        `/videos/${encodeURIComponent(videoID)}`,
        updates,
        {
            params: { workspace_id: workspaceId },
        }
    );

    return normalizeVideo(response.data);
}
