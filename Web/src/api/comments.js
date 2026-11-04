import axios from "../AxiosConfig";

export function normalizeComment(comment) {
    return {
        ...comment,

        authorName: comment.author_display_name,
        authorHandle: null,
        avatarUrl: comment.author_profile_image_url,
        authorChannelId: comment.author_channel_id,
        authorChannelUrl: comment.author_channel_url,

        text: comment.text_display || comment.text_original || "",
        likeCount: comment.like_count ?? 0,

        timestamp: comment.published_at,
        isEdited:
            comment.updated_at &&
            comment.published_at &&
            comment.updated_at !== comment.published_at,

        needsReview: comment.needs_review ?? false,
        isReviewed: comment.is_reviewed ?? false,
    };
}

export async function getComments(params = {}) {
    const response = await axios.get("/comments/", { params });

    return {
        ...response.data,
        items: response.data.items.map(normalizeComment),
    };
}

export async function getComment(commentId) {
    const response = await axios.get(
        `/comments/${encodeURIComponent(commentId)}`
    );

    return normalizeComment(response.data);
}

export async function getCommentReplies(
    commentId,
    { page = 1, pageSize = 20 } = {}
) {
    const response = await axios.get(
        `/comments/${encodeURIComponent(commentId)}/replies`,
        {
            params: {
                page,
                page_size: pageSize,
            },
        }
    );

    return {
        ...response.data,
        items: response.data.items.map(normalizeComment),
    };
}

export async function markCommentReviewed(commentId, reviewed) {
    const response = await axios.patch(
        `/comments/${encodeURIComponent(commentId)}/review`,
        { reviewed }
    );

    return normalizeComment(response.data);
}

export async function flagComment(commentId, flagged) {
    const response = await axios.patch(
        `/comments/${encodeURIComponent(commentId)}/flag`,
        { flagged }
    );

    return normalizeComment(response.data);
}