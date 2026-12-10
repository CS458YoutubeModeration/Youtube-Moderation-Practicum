import {
    getExtensionAccount,
    getReviewQueue,
    getSelectedWorkspaceId,
    refreshExtensionToken,
    setApiBaseUrl,
    setCommentFlag,
    setCommentReviewed
} from "../api/comments.js";
import {
    getSession,
    setSession,
    clearSession,
    updateSession
} from "./session.js";

globalThis.__CHANNELSIDE_BACKGROUND__ = true;

const YOUTUBE_HOSTS = new Set(["www.youtube.com", "studio.youtube.com"]);
const YOUTUBE_ACTIONS = new Set([
    "hide_commenter",
    "remove_comment",
    "like_comment",
    "heart_comment",
    "auto_approve"
]);

chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }).catch(() => {});

chrome.runtime.onInstalled.addListener(() => {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

async function sendToSidePanel(message) {
    try {
        await chrome.runtime.sendMessage({ target: "sidepanel", ...message });
    } catch {
        // The panel may be closed. Commands still run in the service worker.
    }
}

async function sendToYouTube(tabId, message) {
    if (tabId == null) return;
    try {
        await chrome.tabs.sendMessage(tabId, message);
    } catch {
        // The tab may be navigating or may not have the content script loaded.
    }
}

function isTrustedExtensionPage(sender) {
    return sender.url?.startsWith(
        `chrome-extension://${chrome.runtime.id}/`
    ) ?? false;
}

function getYouTubeCommentUrl(comment) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(
        comment.video_id
    )}&lc=${encodeURIComponent(comment.id)}`;
}

async function getWorkspaceContext() {
    const session = await getSession();
    const account = await getExtensionAccount();
    if (!account) throw new Error("Sign in to use comment review shortcuts.");

    const workspaceId =
        (await getSelectedWorkspaceId(account.account_id)) ||
        session?.workspaceId;
    if (!workspaceId) throw new Error("Choose a workspace in the review panel.");

    return { account, workspaceId: String(workspaceId), session };
}

async function getOrCreateYouTubeTab(session, comment) {
    if (session?.youtubeTabId) {
        try {
            const tab = await chrome.tabs.get(session.youtubeTabId);
            if (tab?.id != null) return tab;
        } catch {
            // Reuse another open YouTube tab or create one below.
        }
    }

    const [activeTab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true
    });
    try {
        const activeUrl = new URL(activeTab?.url || "");
        if (activeTab?.id != null && YOUTUBE_HOSTS.has(activeUrl.hostname)) {
            return activeTab;
        }
    } catch {
        // The active tab may not expose a URL.
    }

    return chrome.tabs.create({ url: getYouTubeCommentUrl(comment) });
}

async function navigateToComment(comment, workspaceId) {
    if (!comment) return;

    const previousSession = await getSession();
    let tab = await getOrCreateYouTubeTab(previousSession, comment);

    if (tab.url !== getYouTubeCommentUrl(comment)) {
        tab = await chrome.tabs.update(tab.id, {
            url: getYouTubeCommentUrl(comment)
        });
    }

    await setSession({
        ...(previousSession || {}),
        sessionId: previousSession?.sessionId || crypto.randomUUID(),
        youtubeTabId: tab.id,
        windowId: tab.windowId,
        workspaceId: String(workspaceId),
        currentCommentId: comment.id,
        pendingNextCommentId: null,
        startedAt: previousSession?.startedAt || new Date().toISOString()
    });

    await sendToYouTube(tab.id, { type: "ENTER_COMMENT_REVIEW_MODE" });

    await sendToSidePanel({
        type: "NAVIGATED_TO_COMMENT",
        commentId: comment.id,
        workspaceId: String(workspaceId)
    });

    return tab;
}

async function refreshPanelAfterChange(commentId, action = null) {
    await sendToSidePanel({
        type: "QUEUE_CHANGED",
        commentId,
        action
    });
}

async function handleYouTubeAction(message) {
    if (!YOUTUBE_ACTIONS.has(message.action) || !message.commentId) return;

    const { workspaceId } = await getWorkspaceContext();
    const queueBefore = await getReviewQueue(workspaceId);
    const oldIndex = queueBefore.items.findIndex(
        comment => comment.id === message.commentId
    );
    await setCommentFlag(message.commentId, false, workspaceId);
    if (oldIndex >= 0) {
        const remaining = await getReviewQueue(workspaceId);
        await updateSession({
            pendingNextCommentId: remaining.items[oldIndex]?.id ?? null
        });
    }
    await refreshPanelAfterChange(message.commentId, message.action);
}

async function getNextComment(workspaceId, currentCommentId) {
    const { items } = await getReviewQueue(workspaceId);
    if (!items.length) return null;

    const session = await getSession();
    if (session?.pendingNextCommentId) {
        const pending = items.find(
            comment => comment.id === session.pendingNextCommentId
        );
        if (pending) return pending;
    }

    const currentIndex = items.findIndex(comment => comment.id === currentCommentId);
    if (currentIndex < 0) return items[0];
    return items[currentIndex + 1] || null;
}

async function runCommand(command) {
    const { workspaceId, session } = await getWorkspaceContext();
    const currentCommentId = session?.currentCommentId;

    if (command === "next-flagged-comment") {
        const next = await getNextComment(workspaceId, currentCommentId);
        if (next) await navigateToComment(next, workspaceId);
        else await sendToSidePanel({ type: "NO_NEXT_COMMENT" });
        return;
    }

    if (!currentCommentId) {
        throw new Error("Open a flagged comment before using this shortcut.");
    }

    if (command === "unflag-comment") {
        const queueBefore = await getReviewQueue(workspaceId);
        const oldIndex = Math.max(
            0,
            queueBefore.items.findIndex(comment => comment.id === currentCommentId)
        );
        await setCommentFlag(currentCommentId, false, workspaceId);
        const remaining = await getReviewQueue(workspaceId);
        await updateSession({
            pendingNextCommentId: remaining.items[oldIndex]?.id ?? null
        });
        await refreshPanelAfterChange(currentCommentId);
        return;
    }

    if (command === "mark-comment-read") {
        const queueBefore = await getReviewQueue(workspaceId);
        const oldIndex = Math.max(
            0,
            queueBefore.items.findIndex(comment => comment.id === currentCommentId)
        );
        await setCommentReviewed(currentCommentId, true, workspaceId);
        const remaining = await getReviewQueue(workspaceId);
        await updateSession({
            pendingNextCommentId: remaining.items[oldIndex]?.id ?? null
        });
        await refreshPanelAfterChange(currentCommentId);
        return;
    }

    if (command === "unflag-and-next") {
        const queueBefore = await getReviewQueue(workspaceId);
        const oldIndex = Math.max(
            0,
            queueBefore.items.findIndex(comment => comment.id === currentCommentId)
        );

        await setCommentFlag(currentCommentId, false, workspaceId);
        const remaining = await getReviewQueue(workspaceId);
        const next = remaining.items[oldIndex] || remaining.items[0] || null;

        if (next) await navigateToComment(next, workspaceId);
        else await refreshPanelAfterChange(currentCommentId);
    }
}

chrome.commands.onCommand.addListener(command => {
    runCommand(command).catch(error => {
        sendToSidePanel({ type: "COMMAND_ERROR", error: error.message });
    });
});

chrome.tabs.onRemoved.addListener(async tabId => {
    const session = await getSession();
    if (session?.youtubeTabId === tabId) {
        await updateSession({ youtubeTabId: null, windowId: null });
    }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
        switch (message.type) {
            case "REFRESH_EXTENSION_TOKEN": {
                if (!isTrustedExtensionPage(sender)) {
                    throw new Error("Authentication refresh is only available to ChannelSide.");
                }
                const accessToken = await refreshExtensionToken();
                sendResponse({ success: true, accessToken });
                break;
            }

            case "ATTACH_SESSION_TAB": {
                const tab = await chrome.tabs.get(message.tabId);
                const session = {
                    ...(await getSession() || {}),
                    sessionId: crypto.randomUUID(),
                    youtubeTabId: tab.id,
                    windowId: tab.windowId,
                    workspaceId: String(message.workspaceId),
                    currentCommentId: message.commentId,
                    startedAt: new Date().toISOString()
                };
                await setSession(session);
                sendResponse({ success: true, session });
                break;
            }

            case "SET_REVIEW_CONTEXT": {
                const current = await getSession();
                await setSession({
                    ...(current || {}),
                    sessionId: current?.sessionId || crypto.randomUUID(),
                    workspaceId: String(message.workspaceId),
                    currentCommentId: message.commentId ?? null,
                    pendingNextCommentId: null,
                    startedAt: current?.startedAt || new Date().toISOString()
                });
                sendResponse({ success: true });
                break;
            }

            case "GET_SESSION":
                sendResponse({ success: true, session: await getSession() });
                break;

            case "END_SESSION": {
                const session = await getSession();
                await sendToYouTube(session?.youtubeTabId, {
                    type: "EXIT_COMMENT_REVIEW_MODE"
                });
                await clearSession();
                sendResponse({ success: true });
                break;
            }

            case "YOUTUBE_COMMENT_ACTION":
                await handleYouTubeAction(message);
                sendResponse({ success: true });
                break;

            case "WEBSITE_SESSION_CHANGED": {
                if (sender.tab?.id == null || !sender.url?.startsWith("http")) {
                    sendResponse({ success: false, error: "Invalid sender" });
                    break;
                }
                const existingAccount = await getExtensionAccount();
                if (!existingAccount && message.apiBaseUrl) {
                    try {
                        await setApiBaseUrl(message.apiBaseUrl);
                    } catch {
                        // Ignore malformed API URLs.
                    }
                }
                await sendToSidePanel({
                    type: "WEBSITE_SESSION_CHANGED",
                    tabId: sender.tab.id,
                    isAuthenticated: Boolean(message.isAuthenticated),
                    apiBaseUrl: message.apiBaseUrl || null,
                    workspaceId: message.workspaceId || null
                });
                sendResponse({ success: true });
                break;
            }

            case "RUN_SHORTCUT":
                await runCommand(message.command);
                sendResponse({ success: true });
                break;

            default:
                sendResponse({ success: false, error: "Unknown message type" });
        }
    })().catch(error => {
        sendResponse({ success: false, error: error.message });
        sendToSidePanel({ type: "COMMAND_ERROR", error: error.message });
    });

    return true;
});
