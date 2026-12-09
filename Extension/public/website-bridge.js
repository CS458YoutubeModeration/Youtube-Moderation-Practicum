if (!globalThis.__CHANNELSIDE_WEBSITE_BRIDGE__) {
    globalThis.__CHANNELSIDE_WEBSITE_BRIDGE__ = true;

    function isChannelSidePage() {
        return document.documentElement?.dataset?.channelsideApp === "true";
    }

    function sendWindowRequest(requestType, responseType, timeoutMs = 5000) {
        return new Promise(resolve => {
            const requestId =
                typeof crypto?.randomUUID === "function"
                    ? crypto.randomUUID()
                    : `${Date.now()}-${Math.random()}`;

            let settled = false;
            const cleanup = () => {
                clearTimeout(timer);
                window.removeEventListener("message", onMessage);
            };

            const onMessage = event => {
                if (
                    event.source !== window ||
                    event.origin !== window.location.origin ||
                    !event.data ||
                    event.data.type !== responseType ||
                    event.data.requestId !== requestId
                ) {
                    return;
                }

                settled = true;
                cleanup();
                resolve(event.data);
            };

            const timer = setTimeout(() => {
                if (settled) return;
                cleanup();
                resolve(null);
            }, timeoutMs);

            window.addEventListener("message", onMessage);
            window.postMessage(
                { type: requestType, requestId },
                window.location.origin
            );
        });
    }

    window.addEventListener("message", event => {
        if (
            event.source !== window ||
            event.origin !== window.location.origin ||
            !event.data ||
            event.data.type !== "CHANNELSIDE_WEB_SESSION_CHANGED" ||
            !isChannelSidePage()
        ) {
            return;
        }

        chrome.runtime
            .sendMessage({
                type: "WEBSITE_SESSION_CHANGED",
                isAuthenticated: Boolean(event.data.isAuthenticated),
                apiBaseUrl: event.data.apiBaseUrl || null,
                workspaceId: event.data.workspaceId || null
            })
            .catch(() => {});
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message?.type === "PING_WEBSITE_APP") {
            (async () => {
                const pong = await sendWindowRequest(
                    "CHANNELSIDE_PING",
                    "CHANNELSIDE_PONG",
                    isChannelSidePage() ? 5000 : 700
                );
                if (!pong) {
                    sendResponse({ isChannelSideApp: false });
                    return;
                }

                sendResponse({
                    isChannelSideApp: true,
                    isAuthenticated: Boolean(pong.isAuthenticated),
                    apiBaseUrl: pong.apiBaseUrl || null,
                    workspaceId: pong.workspaceId || null
                });
            })();
            return true;
        }

        if (message?.type === "REQUEST_WEBSITE_SYNC") {
            (async () => {
                if (!isChannelSidePage()) {
                    const pong = await sendWindowRequest(
                        "CHANNELSIDE_PING",
                        "CHANNELSIDE_PONG",
                        700
                    );
                    if (!pong) {
                        sendResponse({ isChannelSideApp: false });
                        return;
                    }
                }

                const result = await sendWindowRequest(
                    "CHANNELSIDE_REQUEST_EXTENSION_SYNC",
                    "CHANNELSIDE_EXTENSION_SYNC_RESULT",
                    10000
                );

                if (!result) {
                    sendResponse({
                        isChannelSideApp: isChannelSidePage(),
                        ok: false,
                        error: "Timed out waiting for the ChannelSide website."
                    });
                    return;
                }

                sendResponse({
                    isChannelSideApp: true,
                    ok: Boolean(result.ok),
                    isAuthenticated: Boolean(result.isAuthenticated),
                    apiBaseUrl:
                        result.payload?.apiBaseUrl || result.apiBaseUrl || null,
                    payload: result.payload || null,
                    error: result.error || null
                });
            })();
            return true;
        }

        return false;
    });
}
