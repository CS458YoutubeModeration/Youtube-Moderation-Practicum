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

export async function register(username, email, password) {
    const response = await api.post("/auth/register", {
        username,
        email,
        password,
    });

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