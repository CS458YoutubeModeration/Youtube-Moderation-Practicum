
import api from "./axios";

export async function getComments(params = {}) {
    const response = await api.get("/comments", { params });
    return response.data;
}

export async function getComment(commentId) {
    const response = await api.get(`/comments/${commentId}`);
    return response.data;
}

export async function searchComments(params = {}) {
    const response = await api.get("/comments/search", {
        params
    });
    return response.data;
}

export async function getCommentReplies(commentId) {
    const response = await api.get(
        `/comments/${commentId}/replies`
    );
    return response.data;
}
