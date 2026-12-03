const API_BASE_URL = "http://localhost:8000";
const AUTH_KEY = "channelsideExtensionAuth";
const WORKSPACE_KEY_PREFIX = "channelsideExtensionWorkspace";
const QUEUE_PAGE_SIZE = 100;
let refreshPromise = null;

function getWorkspaceStorageKey(accountId) {
    return `${WORKSPACE_KEY_PREFIX}:${accountId}`;
}

function getTokenExpiry(token) {
    try {
        const segment = token
            .split(".")[1]
            .replace(/-/g, "+")
            .replace(/_/g, "/");
        const payload = JSON.parse(atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, "=")));
        return Number(payload.exp) * 1000;
    } catch {
        return Date.now() + 14 * 60 * 1000;
    }
}

async function readAuth() {
    const result = await chrome.storage.local.get(AUTH_KEY);
    return result[AUTH_KEY] ?? null;
}

async function writeAuth(auth) {
    await chrome.storage.local.set({ [AUTH_KEY]: auth });
}

async function clearAuth() {
    await chrome.storage.local.remove(AUTH_KEY);
}

async function parseResponse(response) {
    if (response.status === 204) return null;

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
        return response.json();
    }

    const text = await response.text();
    return text ? { detail: text } : null;
}

async function rawRequest(path, options = {}) {
    const response = await fetch(`${API_BASE_URL}${path}`, {
        method: options.method || "GET",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(options.token
                ? { Authorization: `Bearer ${options.token}` }
                : {})
        },
        ...(options.body === undefined
            ? {}
            : { body: JSON.stringify(options.body) })
    });

    const data = await parseResponse(response);
    if (!response.ok) {
        const detail = data?.detail || data?.message || response.statusText;
        throw new Error(`API ${response.status}: ${detail}`);
    }

    return data;
}

export async function signIn(email, password) {
    const data = await rawRequest("/auth/login", {
        method: "POST",
        body: { email, password }
    });

    await writeAuth({
        account: data.account,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: getTokenExpiry(data.access_token)
    });

    return data.account;
}

export async function signOut() {
    const auth = await readAuth();
    try {
        await rawRequest("/auth/logout", {
            method: "POST",
            body: { refresh_token: auth?.refreshToken }
        });
    } finally {
        await clearAuth();
    }
}

export async function getExtensionAccount() {
    return (await readAuth())?.account ?? null;
}

async function refreshAccessTokenDirect() {
    const auth = await readAuth();
    if (!auth?.refreshToken) {
        throw new Error("Please sign in to ChannelSide again.");
    }

    const data = await rawRequest("/auth/refresh", {
        method: "POST",
        body: { refresh_token: auth.refreshToken }
    });

    await writeAuth({
        ...auth,
        account: data.account,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: getTokenExpiry(data.access_token)
    });

    return data.access_token;
}

export function refreshExtensionToken() {
    if (!refreshPromise) {
        refreshPromise = refreshAccessTokenDirect().finally(() => {
            refreshPromise = null;
        });
    }
    return refreshPromise;
}

async function refreshAccessToken() {
    if (globalThis.__CHANNELSIDE_BACKGROUND__) {
        return refreshExtensionToken();
    }

    const response = await chrome.runtime.sendMessage({
        type: "REFRESH_EXTENSION_TOKEN"
    });
    if (!response?.success) {
        throw new Error(response?.error || "Please sign in to ChannelSide again.");
    }
    return response.accessToken;
}

async function getValidToken() {
    const auth = await readAuth();
    if (!auth?.accessToken) {
        throw new Error("Sign in to load your review queue.");
    }

    if (auth.expiresAt <= Date.now() + 30_000) {
        try {
            return await refreshAccessToken();
        } catch (error) {
            if (error.message.startsWith("API 401:")) {
                await clearAuth();
                throw new Error("Your sign-in expired. Please sign in again.");
            }
            throw error;
        }
    }

    return auth.accessToken;
}

async function authenticatedRequest(path, options = {}, retry = true) {
    const token = await getValidToken();

    try {
        return await rawRequest(path, { ...options, token });
    } catch (error) {
        if (retry && error.message.startsWith("API 401:")) {
            try {
                const newToken = await refreshAccessToken();
                return await rawRequest(path, { ...options, token: newToken });
            } catch (refreshError) {
                await clearAuth();
                throw refreshError;
            }
        }

        throw error;
    }
}

export async function getWorkspaces() {
    const response = await authenticatedRequest("/workspaces");
    return response.workspaces ?? [];
}

export async function getSelectedWorkspaceId(accountId) {
    const key = getWorkspaceStorageKey(accountId);
    const result = await chrome.storage.local.get(key);
    return result[key] ?? null;
}

export async function saveSelectedWorkspaceId(accountId, workspaceId) {
    const key = getWorkspaceStorageKey(accountId);
    await chrome.storage.local.set({ [key]: String(workspaceId) });
}

function workspacePath(path, workspaceId) {
    if (!workspaceId) throw new Error("Choose a workspace to load comments.");
    const separator = path.includes("?") ? "&" : "?";
    return `${path}${separator}workspace_id=${encodeURIComponent(workspaceId)}`;
}

export async function getReviewQueue(workspaceId) {
    let page = 1;
    let total = 0;
    const items = [];

    do {
        const params = new URLSearchParams({
            workspace_id: String(workspaceId),
            page: String(page),
            page_size: String(QUEUE_PAGE_SIZE)
        });
        const response = await authenticatedRequest(
            `/comments/review-queue?${params.toString()}`
        );

        items.push(...(response.items ?? []));
        total = response.total ?? items.length;
        page += 1;
    } while (items.length < total && page <= 100);

    return { items, total };
}

export async function setCommentFlag(commentId, flagged, workspaceId) {
    return authenticatedRequest(
        workspacePath(
            `/comments/${encodeURIComponent(commentId)}/flag`,
            workspaceId
        ),
        { method: "PATCH", body: { flagged } }
    );
}

export async function setCommentReviewed(commentId, reviewed, workspaceId) {
    return authenticatedRequest(
        workspacePath(
            `/comments/${encodeURIComponent(commentId)}/review`,
            workspaceId
        ),
        { method: "PATCH", body: { reviewed } }
    );
}
