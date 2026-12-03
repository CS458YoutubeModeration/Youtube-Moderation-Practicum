// src/api/axios.js
import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000",
    timeout: 15000,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

let accessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
    accessToken = token;
}

export function getAccessToken() {
    return accessToken;
}

export function refreshAccessToken() {
    if (!refreshPromise) {
        refreshPromise = api
            .post("/auth/refresh")
            .then((response) => {
                const token = response.data.access_token;
                setAccessToken(token);
                return response.data;
            })
            .catch((error) => {
                setAccessToken(null);
                throw error;
            })
            .finally(() => {
                refreshPromise = null;
            });
    }

    return refreshPromise;
}

api.interceptors.request.use((config) => {
    if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;
        const url = originalRequest?.url || "";

        const isAuthRequest = [
            "/auth/login",
            "/auth/register",
            "/auth/refresh",
            "/auth/logout",
        ].some((endpoint) => url.includes(endpoint));

        if (
            error.response?.status !== 401 ||
            !originalRequest ||
            originalRequest._retry ||
            isAuthRequest
        ) {
            return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
            const data = await refreshAccessToken();

            originalRequest.headers.Authorization =
                `Bearer ${data.access_token}`;

            return api(originalRequest);
        } catch (refreshError) {
            setAccessToken(null);
            return Promise.reject(refreshError);
        }
    }
);

export default api;