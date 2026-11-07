import axios from "../AxiosConfig";

export function normalizeComment(comment) {
    if (!comment) return null;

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

        parent_id: comment.parent_id ?? null,
        is_matched: comment.is_matched ?? true,
        is_context: comment.is_context ?? false,
        reply_count: comment.reply_count ?? comment.total_reply_count ?? 0,
        reply_page: comment.reply_page ?? 0,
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

export async function getCommentParents(commentIds) {
    const response = await api.post("/comments/context/parents", {
        comment_ids: commentIds,
    });

    return response.data;
}

export async function getCommentReplies(
    commentId,
    {
        page = 1,
        pageSize = 15,
        excludeIds = [],
        signal,
    } = {}
) {
    const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
    });

    for (const id of excludeIds) {
        params.append("exclude_ids", id);
    }

    const response = await axios.get(
        `/comments/${encodeURIComponent(commentId)}/replies`,
        {
            params,
            signal,
        }
    );

    return {
        ...response.data,
        items: (response.data.items ?? []).map(normalizeComment),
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