// src/api/auth.js
import api, {
    setAccessToken,
    refreshAccessToken,
} from "./axios";

export async function login(email, password) {
    const response = await api.post("/auth/login", {
        email,
        password,
    });

    setAccessToken(response.data.access_token);
    return response.data.account;
}

export async function register(username, email, password, youtubeApiKey) {
    const body = { username, email, password };
    const trimmedKey = youtubeApiKey?.trim();

    if (trimmedKey) {
        body.youtube_api_key = trimmedKey;
    }

    const response = await api.post("/auth/register", body);

    setAccessToken(response.data.access_token);
    return response.data.account;
}

export async function refreshSession() {
    const response = await refreshAccessToken();
    return response.account;
}

export async function logout() {
    try {
        await api.post("/auth/logout");
    } finally {
        setAccessToken(null);
    }
}

export async function getCurrentAccount() {
    const response = await api.get("/auth/me");
    return response.data;
}
// Personal YouTube API key. It is only used in workspaces where the
// account has chosen to share it as a backup.
export async function getPersonalYoutubeApiKeyStatus() {
    const response = await api.get("/auth/me/youtube-api-key");
    return response.data;
}

export async function setPersonalYoutubeApiKey(apiKey) {
    const response = await api.put("/auth/me/youtube-api-key", {
        api_key: apiKey,
    });
    return response.data;
}

export async function deletePersonalYoutubeApiKey() {
    const response = await api.delete("/auth/me/youtube-api-key");
    return response.data;
}

export async function changeUsername(username) {
    const response = await api.patch("/auth/me/username", { username });
    return response.data;
}

// Ends every session, including other devices, and returns a fresh login
// for this one.
export async function changePassword(currentPassword, newPassword) {
    const response = await api.post("/auth/me/password", {
        current_password: currentPassword,
        new_password: newPassword,
    });

    setAccessToken(response.data.access_token);
    return response.data.account;
}
}

export async function createExtensionSession() {
    const response = await api.post("/auth/extension-session");
    return response.data;
}