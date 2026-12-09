const DEFAULT_API_BASE_URL = (
    import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");
const API_URL_KEY = "channelsideExtensionApiUrl";
const AUTH_KEY = "channelsideExtensionAuth";
const WORKSPACE_KEY_PREFIX = "channelsideExtensionWorkspace";
const QUEUE_PAGE_SIZE = 100;
let refreshPromise = null;

export function normalizeApiBaseUrl(value) {
    const trimmed = String(value || "").trim().replace(/\/+$/, "");
    if (!trimmed) {
        throw new Error("Enter a valid Server URL.");
    }

    let parsed;
    try {
        parsed = new URL(trimmed);
    } catch {
        throw new Error("Server URL must be a valid http or https URL.");
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Server URL must start with http:// or https://.");
    }

    const cleanPath =
        parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
}

export async function getApiBaseUrl() {
    const result = await chrome.storage.local.get(API_URL_KEY);
    return result[API_URL_KEY] || DEFAULT_API_BASE_URL;
}

export async function setApiBaseUrl(value) {
    const normalized = normalizeApiBaseUrl(value);
    await chrome.storage.local.set({ [API_URL_KEY]: normalized });
    return normalized;
}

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
    const baseUrl = options.apiBaseUrl
        ? normalizeApiBaseUrl(options.apiBaseUrl)
        : await getApiBaseUrl();

    let response;
    try {
        response = await fetch(`${baseUrl}${path}`, {
            method: options.method || "GET",
            credentials: "omit",
            headers: {
                "Content-Type": "application/json",
                "X-ChannelSide-Client": "extension",
                ...(options.token
                    ? { Authorization: `Bearer ${options.token}` }
                    : {})
            },
            ...(options.body === undefined
                ? {}
                : { body: JSON.stringify(options.body) })
        });
    } catch {
        throw new Error(
            `Could not reach ChannelSide API at ${baseUrl}. Check the Server URL or your connection.`
        );
    }

    const data = await parseResponse(response);
    if (!response.ok) {
        const detail = data?.detail || data?.message || response.statusText;
        throw new Error(`API ${response.status}: ${detail}`);
    }

    return data;
}

export async function signIn(email, password, apiBaseUrl = null) {
    const normalizedUrl = apiBaseUrl ? await setApiBaseUrl(apiBaseUrl) : null;
    const data = await rawRequest("/auth/login", {
        method: "POST",
        apiBaseUrl: normalizedUrl,
        body: { email, password }
    });

    if (!data?.refresh_token) {
        throw new Error("Server did not return an extension refresh token.");
    }

    await writeAuth({
        account: data.account,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: getTokenExpiry(data.access_token)
    });

    return data.account;
}

export async function saveSyncedSession({
    apiBaseUrl,
    account,
    accessToken,
    refreshToken,
    workspaceId
}) {
    if (!account || !accessToken || !refreshToken) {
        throw new Error("Incomplete session payload from website.");
    }

    if (apiBaseUrl) {
        await setApiBaseUrl(apiBaseUrl);
    }

    await writeAuth({
        account,
        accessToken,
        refreshToken,
        expiresAt: getTokenExpiry(accessToken)
    });

    if (workspaceId && account.account_id != null) {
        await saveSelectedWorkspaceId(account.account_id, workspaceId);
    }

    return account;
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
