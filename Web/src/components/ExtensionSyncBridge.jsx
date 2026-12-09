import { useEffect, useRef } from "react";
import api from "../api/axios";
import { createExtensionSession } from "../api/auth";
import { useAuth } from "../contexts/AuthContext";
import { useWorkspace } from "../contexts/WorkspaceContext";

function getApiBaseUrl() {
    return (api.defaults.baseURL || "http://localhost:8000")
        .trim()
        .replace(/\/+$/, "");
}

function ExtensionSyncBridge() {
    const { account, loading: authLoading } = useAuth();
    const { activeWorkspaceId } = useWorkspace();

    const accountRef = useRef(account);
    const authLoadingRef = useRef(authLoading);
    const workspaceIdRef = useRef(activeWorkspaceId);
    const syncPromiseRef = useRef(null);
    const authReadyWaitersRef = useRef([]);

    useEffect(() => {
        accountRef.current = account;
    }, [account]);

    useEffect(() => {
        authLoadingRef.current = authLoading;
        if (!authLoading && authReadyWaitersRef.current.length > 0) {
            const waiters = authReadyWaitersRef.current.splice(0);
            waiters.forEach((resolve) => resolve());
        }
    }, [authLoading]);

    useEffect(() => {
        workspaceIdRef.current = activeWorkspaceId;
    }, [activeWorkspaceId]);

    useEffect(() => {
        if (authLoading) return;

        window.postMessage(
            {
                type: "CHANNELSIDE_WEB_SESSION_CHANGED",
                isAuthenticated: Boolean(account),
                apiBaseUrl: getApiBaseUrl(),
                workspaceId: activeWorkspaceId ? String(activeWorkspaceId) : null,
            },
            window.location.origin
        );
    }, [account, authLoading, activeWorkspaceId]);

    useEffect(() => {
        document.documentElement.dataset.channelsideApp = "true";

        function waitForAuthReady(timeoutMs = 5000) {
            if (!authLoadingRef.current) return Promise.resolve();
            return new Promise((resolve) => {
                const timer = setTimeout(resolve, timeoutMs);
                authReadyWaitersRef.current.push(() => {
                    clearTimeout(timer);
                    resolve();
                });
            });
        }

        async function handleMessage(event) {
            if (
                event.source !== window ||
                event.origin !== window.location.origin ||
                !event.data ||
                typeof event.data !== "object"
            ) {
                return;
            }

            if (event.data.type === "CHANNELSIDE_PING") {
                await waitForAuthReady();
                window.postMessage(
                    {
                        type: "CHANNELSIDE_PONG",
                        requestId: event.data.requestId,
                        isAuthenticated: Boolean(accountRef.current),
                        apiBaseUrl: getApiBaseUrl(),
                        workspaceId: workspaceIdRef.current
                            ? String(workspaceIdRef.current)
                            : null,
                    },
                    window.location.origin
                );
                return;
            }

            if (event.data.type !== "CHANNELSIDE_REQUEST_EXTENSION_SYNC") {
                return;
            }

            const { requestId } = event.data;
            const apiBaseUrl = getApiBaseUrl();

            await waitForAuthReady();

            if (!accountRef.current) {
                window.postMessage(
                    {
                        type: "CHANNELSIDE_EXTENSION_SYNC_RESULT",
                        requestId,
                        ok: false,
                        isAuthenticated: false,
                        apiBaseUrl,
                        error: "Sign in on the ChannelSide website first.",
                    },
                    window.location.origin
                );
                return;
            }

            try {
                if (!syncPromiseRef.current) {
                    syncPromiseRef.current = createExtensionSession().finally(() => {
                        syncPromiseRef.current = null;
                    });
                }

                const data = await syncPromiseRef.current;

                window.postMessage(
                    {
                        type: "CHANNELSIDE_EXTENSION_SYNC_RESULT",
                        requestId,
                        ok: true,
                        isAuthenticated: true,
                        payload: {
                            apiBaseUrl,
                            account: data.account,
                            accessToken: data.access_token,
                            refreshToken: data.refresh_token,
                            workspaceId: workspaceIdRef.current
                                ? String(workspaceIdRef.current)
                                : null,
                        },
                    },
                    window.location.origin
                );
            } catch (error) {
                const status = error.response?.status;
                const detail = error.response?.data?.detail;
                const message =
                    status === 404
                        ? "The API server does not support extension session sync yet. Sign in below using the synced server URL."
                        : detail || error.message || "Unable to sync extension session.";

                window.postMessage(
                    {
                        type: "CHANNELSIDE_EXTENSION_SYNC_RESULT",
                        requestId,
                        ok: false,
                        isAuthenticated: true,
                        apiBaseUrl,
                        error: message,
                    },
                    window.location.origin
                );
            }
        }

        window.addEventListener("message", handleMessage);
        return () => {
            window.removeEventListener("message", handleMessage);
            delete document.documentElement.dataset.channelsideApp;
        };
    }, []);

    return null;
}

export default ExtensionSyncBridge;
