const API_BASE_URL = "http://localhost:8000";

async function request(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        },
        ...options
    });

    if (!response.ok) {
        const detail = await response.text();
        throw new Error(
            `API ${response.status}: ${detail}`
        );
    }

    return response.json();
}

export async function getReviewQueue(page = 1, pageSize = 50) {
    return request(
        `/comments/review-queue?page=${page}&page_size=${pageSize}`
    );
}

export async function setCommentFlag(commentId, flagged) {
    return request(`/comments/${encodeURIComponent(commentId)}/flag`, {
        method: "PATCH",
        body: JSON.stringify({ flagged })
    });
}

export async function setCommentReviewed(commentId, reviewed) {
    return request(`/comments/${encodeURIComponent(commentId)}/review`, {
        method: "PATCH",
        body: JSON.stringify({ reviewed })
    });
}