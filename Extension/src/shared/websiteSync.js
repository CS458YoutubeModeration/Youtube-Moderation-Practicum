import {
    getApiBaseUrl,
    saveSyncedSession,
    setApiBaseUrl
} from "../api/comments.js";

function isCandidateWebsiteUrl(url) {
    if (!url) return false;
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return false;
        }
        return (
            parsed.hostname !== "www.youtube.com" &&
            parsed.hostname !== "studio.youtube.com"
        );
    } catch {
        return false;
    }
}

async function sendTabBridgeMessage(tabId, message) {
    try {
        return await chrome.tabs.sendMessage(tabId, message);
    } catch {
        // Tab may have been open before extension load/reload or use activeTab on a custom domain.
    }

    try {
        await chrome.scripting.executeScript({
            target: { tabId },
            files: ["website-bridge.js"]
        });
        return await chrome.tabs.sendMessage(tabId, message);
    } catch {
        return null;
    }
}

export async function syncWithWebsiteTab(tabId, { allowLoginSync = true } = {}) {
    if (tabId == null) return { isChannelSideApp: false };

    const messageType = allowLoginSync
        ? "REQUEST_WEBSITE_SYNC"
        : "PING_WEBSITE_APP";
    const response = await sendTabBridgeMessage(tabId, { type: messageType });

    if (!response?.isChannelSideApp) {
        return { isChannelSideApp: false };
    }

    if (response.apiBaseUrl) {
        try {
            await setApiBaseUrl(response.apiBaseUrl);
        } catch {
            // Ignore malformed URLs reported by a page.
        }
    }

    if (allowLoginSync && response.ok && response.payload) {
        const account = await saveSyncedSession(response.payload);
        return {
            isChannelSideApp: true,
            synced: true,
            account,
            apiBaseUrl: response.payload.apiBaseUrl || (await getApiBaseUrl()),
            workspaceId: response.payload.workspaceId || null
        };
    }

    return {
        isChannelSideApp: true,
        synced: false,
        isAuthenticated: Boolean(response.isAuthenticated),
        apiBaseUrl: response.apiBaseUrl || (await getApiBaseUrl()),
        error: response.error || null
    };
}

export async function findAndSyncWebsite({
    allowLoginSync = true,
    preferredTabId = null
} = {}) {
    const seenTabIds = new Set();
    const candidates = [];

    if (preferredTabId != null) {
        try {
            const preferred = await chrome.tabs.get(preferredTabId);
            if (preferred?.id != null && isCandidateWebsiteUrl(preferred.url)) {
                candidates.push(preferred);
                seenTabIds.add(preferred.id);
            }
        } catch {
            // Ignore closed preferred tab.
        }
    }

    const [activeTab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true
    });
    if (
        activeTab?.id != null &&
        !seenTabIds.has(activeTab.id) &&
        isCandidateWebsiteUrl(activeTab.url)
    ) {
        candidates.push(activeTab);
        seenTabIds.add(activeTab.id);
    }

    const allTabs = await chrome.tabs.query({});
    for (const tab of allTabs) {
        if (tab?.id == null || seenTabIds.has(tab.id)) continue;
        if (!isCandidateWebsiteUrl(tab.url)) continue;

        try {
            const { hostname } = new URL(tab.url);
            if (
                hostname.endsWith(".onrender.com") ||
                hostname === "localhost" ||
                hostname === "127.0.0.1"
            ) {
                candidates.push(tab);
                seenTabIds.add(tab.id);
            }
        } catch {
            // Ignore invalid URL.
        }
    }

    let discoveredApp = null;
    for (const tab of candidates) {
        const result = await syncWithWebsiteTab(tab.id, { allowLoginSync });
        if (!result.isChannelSideApp) continue;
        if (result.synced) {
            return { ...result, tabId: tab.id };
        }
        discoveredApp ||= { ...result, tabId: tab.id };
    }

    if (discoveredApp) {
        return discoveredApp;
    }

    return {
        isChannelSideApp: false,
        synced: false,
        apiBaseUrl: await getApiBaseUrl()
    };
}
