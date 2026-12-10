// src/api/comments.js
import api from "./axios";

function requireWorkspaceId(workspaceId) {
    if (workspaceId === undefined || workspaceId === null) {
        throw new Error(
            "A workspace ID is required for comment API requests."
        );
    }

    return workspaceId;
}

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
        reviewerAccountId: comment.reviewer_account_id ?? null,
        reviewerUsername: comment.reviewer_username ?? null,

        parent_id: comment.parent_id ?? null,
        is_matched: comment.is_matched ?? true,
        is_context: comment.is_context ?? false,
        reply_count: comment.reply_count ?? comment.total_reply_count ?? 0,
        reply_page: comment.reply_page ?? 0,
    };
}

export async function getComments(params = {}, workspaceId) {
    const resolvedWorkspaceId = requireWorkspaceId(
        workspaceId ?? params.workspace_id
    );

    const response = await api.get("/comments/", {
        params: {
            ...params,
            workspace_id: resolvedWorkspaceId,
        },
    });

    return {
        ...response.data,
        items: (response.data.items ?? []).map(normalizeComment),
    };
}

export async function getComment(commentId, workspaceId) {
    const response = await api.get(
        `/comments/${encodeURIComponent(commentId)}`,
        {
            params: {
                workspace_id: requireWorkspaceId(workspaceId),
            },
        }
    );

    return normalizeComment(response.data);
}

export async function getCommentParents(commentIds, workspaceId) {
    const response = await api.post(
        "/comments/context/parents",
        {
            comment_ids: commentIds,
        },
        {
            params: {
                workspace_id: requireWorkspaceId(workspaceId),
            },
        }
    );

    return (response.data ?? []).map(normalizeComment);
}

export async function getCommentReplies(
    commentId,
    {
        workspaceId,
        page = 1,
        pageSize = 15,
        excludeIds = [],
        filters = {},
        signal,
    } = {}
) {
    const params = new URLSearchParams({
        workspace_id: String(requireWorkspaceId(workspaceId)),
        page: String(page),
        page_size: String(pageSize),
    });

    for (const [key, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === "") {
            continue;
        }

        params.append(key, String(value));
    }

    for (const id of excludeIds) {
        params.append("exclude_ids", id);
    }

    const response = await api.get(
        `/comments/${encodeURIComponent(commentId)}/replies`,
        {
            params,
            signal,
        }
    );

    if (Array.isArray(response.data)) {
        return response.data.map(normalizeComment);
    }

    return {
        ...response.data,
        items: (response.data.items ?? []).map(normalizeComment),
    };
}

function mapCommenter(commenter) {
    return {
        authorChannelId: commenter.author_channel_id,
        name: commenter.author_display_name || "Unknown",
        avatarUrl: commenter.author_profile_image_url,
        commentCount: commenter.comment_count ?? 0,
        totalLikeCount: commenter.total_like_count ?? 0,
    };
}

export async function getTopCommenters(workspaceId) {
    const response = await api.get("/comments/top-commenters", {
        params: {
            workspace_id: requireWorkspaceId(workspaceId),
        },
    });

    return {
        workspace: (response.data.workspace ?? []).map(mapCommenter),
        topLikedWorkspace: (response.data.top_liked_workspace ?? []).map(mapCommenter),
        channels: (response.data.channels ?? []).map((channel) => ({
            id: channel.channel_id,
            name: channel.channel_name,
            avatar: channel.profile_pic,
            topCommenters: (channel.top_commenters ?? []).map(mapCommenter),
            topLikedCommenters: (channel.top_liked_commenters ?? []).map(mapCommenter),
        })),
    };
}

export async function markCommentReviewed(
    commentId,
    reviewed,
    workspaceId
) {
    const response = await api.patch(
        `/comments/${encodeURIComponent(commentId)}/review`,
        { reviewed },
        {
            params: {
                workspace_id: requireWorkspaceId(workspaceId),
            },
        }
    );

    return normalizeComment(response.data);
}

export async function flagComment(
    commentId,
    flagged,
    workspaceId
) {
    const response = await api.patch(
        `/comments/${encodeURIComponent(commentId)}/flag`,
        { flagged },
        {
            params: {
                workspace_id: requireWorkspaceId(workspaceId),
            },
        }
    );

    return normalizeComment(response.data);
}

/**
 * Flag, unflag, review or unreview specific comments.
 * action: "flag" | "unflag" | "review" | "unreview"
 */
export async function updateSelectedCommentStatus(
    workspaceId,
    commentIds,
    action
) {
    const response = await api.post(
        "/comments/selected-status",
        { comment_ids: commentIds, action },
        {
            params: {
                workspace_id: requireWorkspaceId(workspaceId),
            },
        }
    );

    return response.data;
}

export async function bulkFlagComments({
    workspaceId,
    scope = "comments",
    flagged,
    filters = {},
    includeParents = false,
    includeReplies = false,
    channelId = null,
}) {
    if (typeof flagged !== "boolean") {
        throw new Error("A flagged boolean is required.");
    }

    if (!["comments", "videos"].includes(scope)) {
        throw new Error("Invalid bulk comment flag scope.");
    }

    const response = await api.post(
        "/comments/bulk-flag",
        {
            scope,
            flagged,
            filters,
            include_parent_context: scope === "comments" && includeParents,
            include_reply_context: scope === "comments" && includeReplies,
            channel_id: scope === "videos" ? channelId : null,
        },
        {
            params: {
                workspace_id: requireWorkspaceId(workspaceId),
            },
        }
    );

    return response.data;
}
