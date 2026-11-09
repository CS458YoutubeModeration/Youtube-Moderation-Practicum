// src/background/service-worker.js
import {
    getSession,
    setSession,
    clearSession,
    updateSession
} from "./session.js";

const API_BASE_URL = "http://localhost:8000";

chrome.runtime.onInstalled.addListener(() => {
    chrome.sidePanel.setPanelBehavior({
        openPanelOnActionClick: true
    });
});

async function sendToSidePanel(message) {
    try {
        await chrome.runtime.sendMessage({
            target: "sidepanel",
            ...message
        });
    } catch {
        // Side panel may not currently be open.
    }
}

async function sendToYouTube(message) {
    const session = await getSession();

    if (!session?.youtubeTabId) {
        return;
    }

    try {
        await chrome.tabs.sendMessage(
            session.youtubeTabId,
            message
        );
    } catch {
        // Content script may not be ready.
    }
}

chrome.commands.onCommand.addListener(async (command) => {
    const session = await getSession();

    if (!session) {
        return;
    }

    switch (command) {
        case "unflag-comment":
            await sendToSidePanel({
                type: "UNFLAG_CURRENT"
            });
            break;

        case "mark-comment-read":
            await sendToSidePanel({
                type: "MARK_CURRENT_READ"
            });
            break;

        case "next-flagged-comment":
            await sendToSidePanel({
                type: "NEXT_COMMENT"
            });
            break;

        case "unflag-and-next":
            await sendToSidePanel({
                type: "UNFLAG_AND_NEXT"
            });
            break;
    }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
        switch (message.type) {
            case "START_SESSION": {
                const session = {
                    sessionId: crypto.randomUUID(),
                    youtubeTabId: null,
                    currentCommentId: null,
                    queuePosition: 0,
                    remainingCount: 0,
                    startedAt: new Date().toISOString()
                };

                await setSession(session);
                sendResponse({ success: true, session });
                break;
            }

            case "ATTACH_SESSION_TAB": {
                const tab = await chrome.tabs.get(message.tabId);

                const session = {
                    sessionId: crypto.randomUUID(),
                    youtubeTabId: tab.id,
                    windowId: tab.windowId,
                    currentCommentId: message.commentId,
                    queuePosition: 0,
                    remainingCount: 0,
                    startedAt: new Date().toISOString()
                };

                await setSession(session);

                sendResponse({
                    success: true,
                    session
                });
                break;
            }

            case "GET_SESSION": {
                sendResponse({
                    success: true,
                    session: await getSession()
                });
                break;
            }

            case "UPDATE_SESSION": {
                sendResponse({
                    success: true,
                    session: await updateSession(message.updates)
                });
                break;
            }

            case "END_SESSION": {
                const session = await getSession();

                await clearSession();

                if (session?.windowId) {
                    await chrome.sidePanel.close({
                        windowId: session.windowId
                    }).catch(() => { });
                }

                if (session?.youtubeTabId) {
                    await chrome.tabs.remove(
                        session.youtubeTabId
                    ).catch(() => { });
                }

                sendResponse({ success: true });
                break;
            }

            default:
                sendResponse({
                    success: false,
                    error: "Unknown message type"
                });
        }
    })();

    return true;
});