import { useCallback, useEffect, useRef, useState } from "react";
import {
    getApiBaseUrl,
    getExtensionAccount,
    getReviewQueue,
    getSelectedWorkspaceId,
    getWorkspaces,
    saveSelectedWorkspaceId,
    setCommentFlag,
    setCommentReviewed,
    signIn,
    signOut
} from "../api/comments";
import { findAndSyncWebsite } from "../shared/websiteSync";

const KEYBOARD_SHORTCUTS = [
    ["Alt + Shift + U", "Unflag comment"],
    ["Alt + Shift + R", "Mark as reviewed and unflag"],
    ["Alt + Shift + J", "Next flagged comment"],
    ["Alt + Shift + N", "Unflag and go to the next comment"]
];

function getYouTubeCommentUrl(comment) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(
        comment.video_id
    )}&lc=${encodeURIComponent(comment.id)}`;
}

function SidePanel() {
    const [account, setAccount] = useState(null);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [apiUrl, setApiUrl] = useState("http://localhost:8000");
    const [workspaces, setWorkspaces] = useState([]);
    const [workspaceId, setWorkspaceId] = useState("");
    const [queueWorkspaceId, setQueueWorkspaceId] = useState("");
    const [queue, setQueue] = useState([]);
    const [total, setTotal] = useState(0);
    const [index, setIndex] = useState(0);
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(false);
    const [authLoading, setAuthLoading] = useState(false);
    const [syncingWebsite, setSyncingWebsite] = useState(false);
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState(null);

    const accountRef = useRef(account);
    const queueRef = useRef(queue);
    const indexRef = useRef(index);
    const workspaceIdRef = useRef(workspaceId);
    const queueRequestRef = useRef(null);
    const skipAutoSyncRef = useRef(false);

    useEffect(() => {
        accountRef.current = account;
    }, [account]);

    useEffect(() => {
        queueRef.current = queue;
    }, [queue]);

    useEffect(() => {
        indexRef.current = index;
    }, [index]);

    useEffect(() => {
        workspaceIdRef.current = workspaceId;
    }, [workspaceId]);

    const currentComment = queue[index] ?? null;

    const loadQueue = useCallback(async (options = {}) => {
        const currentWorkspaceId =
            options.workspaceId ?? workspaceIdRef.current;
        if (!currentWorkspaceId) return;

        if (
            queueRequestRef.current?.workspaceId === String(currentWorkspaceId)
        ) {
            return queueRequestRef.current.promise;
        }

        const preservedId = options.preserveId ?? queueRef.current[indexRef.current]?.id;
        const request = (async () => {
            setLoading(true);
            setError(null);

            try {
                const response = await getReviewQueue(currentWorkspaceId);
                if (String(workspaceIdRef.current) !== String(currentWorkspaceId)) {
                    return response;
                }

                const nextIndex = preservedId
                    ? response.items.findIndex(item => item.id === preservedId)
                    : -1;

                setQueue(response.items);
                setTotal(response.total);
                setQueueWorkspaceId(String(currentWorkspaceId));
                setIndex(
                    nextIndex >= 0
                        ? nextIndex
                        : Math.min(indexRef.current, Math.max(0, response.items.length - 1))
                );

                return response;
            } catch (loadError) {
                if (String(workspaceIdRef.current) === String(currentWorkspaceId)) {
                    setError(loadError.message);
                    if (loadError.message.startsWith("Your sign-in expired")) {
                        setAccount(null);
                    }
                }
                throw loadError;
            } finally {
                if (String(workspaceIdRef.current) === String(currentWorkspaceId)) {
                    setLoading(false);
                }
            }
        })();

        queueRequestRef.current = {
            workspaceId: String(currentWorkspaceId),
            promise: request
        };

        try {
            return await request;
        } finally {
            if (queueRequestRef.current?.promise === request) {
                queueRequestRef.current = null;
            }
        }
    }, []);

    const initializeWorkspaces = useCallback(async currentAccount => {
        const availableWorkspaces = await getWorkspaces();
        const storedWorkspaceId = await getSelectedWorkspaceId(
            currentAccount.account_id
        );
        const selected = availableWorkspaces.find(
            workspace => String(workspace.id) === String(storedWorkspaceId)
        ) || availableWorkspaces[0] || null;

        setWorkspaces(availableWorkspaces);
        setWorkspaceId(selected ? String(selected.id) : "");

        if (selected) {
            await saveSelectedWorkspaceId(
                currentAccount.account_id,
                selected.id
            );
        }
    }, []);

    const syncFromWebsite = useCallback(
        async ({
            allowLoginSync = true,
            preferredTabId = null,
            manual = false
        } = {}) => {
            setSyncingWebsite(true);
            if (manual) {
                setError(null);
                setNotice(null);
            }

            try {
                const result = await findAndSyncWebsite({
                    allowLoginSync,
                    preferredTabId
                });

                if (result.apiBaseUrl) {
                    setApiUrl(result.apiBaseUrl);
                }

                if (result.synced && result.account) {
                    skipAutoSyncRef.current = false;
                    setError(null);
                    setAccount(result.account);
                    setNotice("Signed in from ChannelSide website.");
                    await initializeWorkspaces(result.account);
                    return true;
                }

                if (manual) {
                    if (!result.isChannelSideApp) {
                        setError(
                            "Open the ChannelSide website in a browser tab, then try syncing again."
                        );
                    } else if (!result.isAuthenticated) {
                        setNotice(
                            `Connected to ${result.apiBaseUrl}. Sign in on the website or below.`
                        );
                    } else if (result.error) {
                        setError(result.error);
                    }
                } else if (result.isChannelSideApp && result.apiBaseUrl) {
                    if (!result.isAuthenticated) {
                        setNotice(
                            `Server synced (${result.apiBaseUrl}). Sign in below or on the website.`
                        );
                    } else if (result.error) {
                        setNotice(result.error);
                    }
                }
            } catch (syncError) {
                if (manual) {
                    setError(syncError.message);
                }
            } finally {
                setSyncingWebsite(false);
            }

            return false;
        },
        [initializeWorkspaces]
    );

    useEffect(() => {
        let cancelled = false;

        getApiBaseUrl()
            .then(storedUrl => {
                if (!cancelled && storedUrl) setApiUrl(storedUrl);
            })
            .catch(() => {});

        getExtensionAccount()
            .then(async currentAccount => {
                if (cancelled) return;
                if (currentAccount) {
                    setAccount(currentAccount);
                    await initializeWorkspaces(currentAccount);
                    return;
                }

                await syncFromWebsite({
                    allowLoginSync: !skipAutoSyncRef.current
                });
            })
            .catch(loadError => {
                if (!cancelled) {
                    setError(loadError.message);
                    if (loadError.message.startsWith("Your sign-in expired")) {
                        setAccount(null);
                    }
                }
            });

        chrome.runtime.sendMessage({ type: "GET_SESSION" }).then(response => {
            if (!cancelled && response?.session) setSession(response.session);
        });

        return () => {
            cancelled = true;
        };
    }, [initializeWorkspaces, syncFromWebsite]);

    useEffect(() => {
        if (!workspaceId) return;

        setQueue([]);
        setTotal(0);
        setIndex(0);
        setQueueWorkspaceId("");
        setNotice(null);
        loadQueue({ workspaceId, preserveId: null }).catch(() => {});
    }, [workspaceId, loadQueue]);

    useEffect(() => {
        if (!workspaceId) return;
        chrome.runtime.sendMessage({
            type: "SET_REVIEW_CONTEXT",
            workspaceId,
            commentId:
                queueWorkspaceId === String(workspaceId)
                    ? currentComment?.id ?? null
                    : null
        }).catch(() => {});
    }, [workspaceId, queueWorkspaceId, currentComment?.id]);

    const navigateToComment = useCallback(async comment => {
        if (!comment) return;

        const commentUrl = getYouTubeCommentUrl(comment);
        let targetTab = null;

        if (session?.youtubeTabId) {
            try {
                targetTab = await chrome.tabs.get(session.youtubeTabId);
            } catch {
                targetTab = null;
            }
        }

        if (!targetTab) {
            const [activeTab] = await chrome.tabs.query({
                active: true,
                lastFocusedWindow: true
            });
            try {
                const activeUrl = new URL(activeTab?.url || "");
                if (activeUrl.hostname === "www.youtube.com") {
                    targetTab = activeTab;
                }
            } catch {
                targetTab = null;
            }
        }

        if (targetTab?.id != null) {
            targetTab = await chrome.tabs.update(targetTab.id, {
                url: commentUrl
            });
        } else {
            targetTab = await chrome.tabs.create({ url: commentUrl });
        }

        const response = await chrome.runtime.sendMessage({
            type: "ATTACH_SESSION_TAB",
            tabId: targetTab.id,
            commentId: comment.id,
            workspaceId
        });

        setSession(response.session);
        chrome.tabs.sendMessage(targetTab.id, {
            type: "ENTER_COMMENT_REVIEW_MODE"
        }).catch(() => {});
        await chrome.sidePanel.open({ tabId: targetTab.id });
    }, [session, workspaceId]);

    const handleSignIn = useCallback(async event => {
        event.preventDefault();
        setAuthLoading(true);
        setError(null);
        setNotice(null);

        try {
            const signedInAccount = await signIn(
                email.trim(),
                password,
                apiUrl
            );
            skipAutoSyncRef.current = false;
            setAccount(signedInAccount);
            setPassword("");
            await initializeWorkspaces(signedInAccount);
        } catch (signInError) {
            setError(signInError.message);
        } finally {
            setAuthLoading(false);
        }
    }, [email, password, apiUrl, initializeWorkspaces]);

    const handleWorkspaceChange = useCallback(async event => {
        const nextWorkspaceId = event.target.value;
        setWorkspaceId(nextWorkspaceId);
        setError(null);
        const selected = workspaces.find(
            item => String(item.id) === String(nextWorkspaceId)
        );
        if (account && selected) {
            await saveSelectedWorkspaceId(account.account_id, selected.id);
        }
    }, [account, workspaces]);

    const handleSignOut = useCallback(async () => {
        skipAutoSyncRef.current = true;
        try {
            await signOut();
        } catch {
            // Clear the local extension session even when the API is offline.
        } finally {
            await chrome.runtime.sendMessage({ type: "END_SESSION" });
            setAccount(null);
            setWorkspaces([]);
            setWorkspaceId("");
            setQueue([]);
            setTotal(0);
            setSession(null);
            setError(null);
            setNotice(null);
        }
    }, []);

    const nextComment = useCallback(async () => {
        const nextIndex = indexRef.current + 1;
        const next = queueRef.current[nextIndex];
        if (!next) return;

        setIndex(nextIndex);
        await navigateToComment(next);
    }, [navigateToComment]);

    const unflagCurrent = useCallback(async () => {
        const comment = queueRef.current[indexRef.current];
        const currentWorkspaceId = workspaceIdRef.current;
        if (!comment || !currentWorkspaceId) return;

        try {
            await setCommentFlag(comment.id, false, currentWorkspaceId);
            setQueue(previous => previous.filter(item => item.id !== comment.id));
            setTotal(previous => Math.max(0, previous - 1));
            setIndex(previous =>
                Math.min(previous, Math.max(0, queueRef.current.length - 2))
            );
            setNotice("Comment unflagged.");
        } catch (actionError) {
            setError(actionError.message);
        }
    }, []);

    const markCurrentRead = useCallback(async () => {
        const comment = queueRef.current[indexRef.current];
        const currentWorkspaceId = workspaceIdRef.current;
        if (!comment || !currentWorkspaceId) return;

        try {
            await setCommentReviewed(comment.id, true, currentWorkspaceId);
            setQueue(previous => previous.filter(item => item.id !== comment.id));
            setTotal(previous => Math.max(0, previous - 1));
            setIndex(previous =>
                Math.min(previous, Math.max(0, queueRef.current.length - 2))
            );
            setNotice("Comment marked as read.");
        } catch (actionError) {
            setError(actionError.message);
        }
    }, []);

    const unflagAndNext = useCallback(async () => {
        const currentQueue = queueRef.current;
        const currentIndex = indexRef.current;
        const comment = currentQueue[currentIndex];
        const currentWorkspaceId = workspaceIdRef.current;
        if (!comment || !currentWorkspaceId) return;

        try {
            await setCommentFlag(comment.id, false, currentWorkspaceId);
            const response = await getReviewQueue(currentWorkspaceId);
            const nextIndex = Math.min(currentIndex, response.items.length - 1);
            const next = response.items[nextIndex] || null;

            setQueue(response.items);
            setTotal(response.total);
            setIndex(Math.max(0, nextIndex));
            setNotice("Comment unflagged.");

            if (next) await navigateToComment(next);
        } catch (actionError) {
            setError(actionError.message);
        }
    }, [navigateToComment]);

    useEffect(() => {
        const listener = message => {
            if (message.target !== "sidepanel") return;

            if (message.type === "QUEUE_CHANGED") {
                if (message.action) {
                    setNotice(`YouTube action saved: ${message.action.replaceAll("_", " ")}.`);
                }
                loadQueue().catch(() => {});
            } else if (message.type === "NAVIGATED_TO_COMMENT") {
                const nextIndex = queueRef.current.findIndex(
                    item => item.id === message.commentId
                );
                if (nextIndex >= 0) setIndex(nextIndex);
                chrome.runtime.sendMessage({ type: "GET_SESSION" }).then(response => {
                    if (response?.session) setSession(response.session);
                });
            } else if (message.type === "COMMAND_ERROR") {
                setError(message.error);
            } else if (message.type === "NO_NEXT_COMMENT") {
                setNotice("You are at the last flagged comment.");
            } else if (message.type === "WEBSITE_SESSION_CHANGED") {
                if (!accountRef.current) {
                    if (message.apiBaseUrl) setApiUrl(message.apiBaseUrl);
                    if (message.isAuthenticated && !skipAutoSyncRef.current) {
                        syncFromWebsite({
                            allowLoginSync: true,
                            preferredTabId: message.tabId ?? null
                        });
                    }
                }
            }
        };

        chrome.runtime.onMessage.addListener(listener);
        return () => chrome.runtime.onMessage.removeListener(listener);
    }, [loadQueue, syncFromWebsite]);

    if (!account) {
        return (
            <main className="side-panel">
                <header className="side-panel-header">
                    <div className="side-panel-brand">
                        <div className="side-panel-brand-icon">C</div>
                        <div>
                            <h1>ChannelSide</h1>
                            <span>YouTube moderation</span>
                        </div>
                    </div>
                </header>

                <section className="side-panel-content">
                    <div className="queue-heading">
                        <div>
                            <h2>Sign in</h2>
                            <p>Connect to your moderation workspace.</p>
                        </div>
                    </div>

                    {error && (
                        <div className="side-panel-error" role="alert">
                            <strong>Unable to sign in</strong>
                            <p>{error}</p>
                        </div>
                    )}

                    {notice && (
                        <p className="side-panel-notice" role="status">
                            {notice}
                        </p>
                    )}

                    <div className="extension-sync-card card">
                        <p>
                            Already signed in on the ChannelSide website? Sync
                            your session and server settings from the open tab.
                        </p>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={() =>
                                syncFromWebsite({
                                    allowLoginSync: true,
                                    manual: true
                                })
                            }
                            disabled={syncingWebsite || authLoading}
                        >
                            {syncingWebsite
                                ? "Syncing from website..."
                                : "Sync from website"}
                        </button>
                    </div>

                    <form className="extension-sign-in card" onSubmit={handleSignIn}>
                        <label htmlFor="extension-email">Email</label>
                        <input
                            id="extension-email"
                            type="email"
                            autoComplete="username"
                            value={email}
                            onChange={event => setEmail(event.target.value)}
                            required
                        />

                        <label htmlFor="extension-password">Password</label>
                        <input
                            id="extension-password"
                            type="password"
                            autoComplete="current-password"
                            value={password}
                            onChange={event => setPassword(event.target.value)}
                            required
                        />

                        <details className="server-url-details">
                            <summary>Server URL ({apiUrl})</summary>
                            <label htmlFor="extension-api-url">
                                FastAPI Backend URL
                            </label>
                            <input
                                id="extension-api-url"
                                type="url"
                                value={apiUrl}
                                onChange={event => setApiUrl(event.target.value)}
                                placeholder="https://your-api-service.onrender.com"
                                required
                            />
                        </details>

                        <button
                            className="button-primary"
                            type="submit"
                            disabled={authLoading || syncingWebsite}
                        >
                            {authLoading ? "Signing in..." : "Sign in"}
                        </button>
                    </form>
                </section>
            </main>
        );
    }

    return (
        <main className="side-panel">
            <header className="side-panel-header">
                <div className="side-panel-brand">
                    <div className="side-panel-brand-icon">C</div>
                    <div>
                        <h1>ChannelSide</h1>
                        <span>YouTube moderation</span>
                    </div>
                </div>

                <div className="extension-account-row">
                    <span title={account.email || account.username}>
                        {account.username || account.email}
                    </span>
                    <button type="button" className="text-button" onClick={handleSignOut}>
                        Sign out
                    </button>
                </div>

                <label className="workspace-field" htmlFor="extension-workspace">
                    <span>Workspace</span>
                    <select
                        id="extension-workspace"
                        value={workspaceId}
                        onChange={handleWorkspaceChange}
                        disabled={!workspaces.length}
                    >
                        {workspaces.length === 0 && <option value="">No workspaces</option>}
                        {workspaces.map(workspace => (
                            <option key={workspace.id} value={workspace.id}>
                                {workspace.name}
                            </option>
                        ))}
                    </select>
                </label>
            </header>

            <section className="side-panel-content">
                <div className="queue-heading">
                    <div>
                        <h2>Review Queue</h2>
                        <p>Comments requiring your attention</p>
                    </div>

                    <button
                        type="button"
                        className="icon-button"
                        onClick={() => loadQueue().catch(() => {})}
                        disabled={loading || !workspaceId}
                        aria-label="Refresh review queue"
                        title="Refresh queue"
                    >
                        <span className={loading ? "refresh-icon spinning" : "refresh-icon"}>
                            ↻
                        </span>
                    </button>
                </div>

                <div className="queue-summary card">
                    <div className="queue-summary-count">
                        <strong>{total}</strong>
                        <span>Flagged comments remaining</span>
                    </div>
                    <div className="queue-summary-progress">
                        <div className="queue-progress-track">
                            <div
                                className="queue-progress-fill"
                                style={{
                                    width: total > 0
                                        ? `${Math.min(100, ((total - queue.length + index) / total) * 100)}%`
                                        : "0%"
                                }}
                            />
                        </div>
                        <span>
                            {queue.length > 0
                                ? `Comment ${index + 1} of ${queue.length} loaded`
                                : "Queue status"}
                        </span>
                    </div>
                </div>

                {error && (
                    <div className="side-panel-error" role="alert">
                        <strong>Review queue issue</strong>
                        <p>{error}</p>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={() => loadQueue().catch(() => {})}
                            disabled={loading}
                        >
                            Try again
                        </button>
                    </div>
                )}

                {notice && <p className="side-panel-notice" role="status">{notice}</p>}

                {loading && (
                    <div className="queue-status">
                        <span className="loading-spinner" />
                        Loading review queue...
                    </div>
                )}

                {!loading && !error && !currentComment && (
                    <div className="empty-queue card">
                        <div className="empty-queue-icon">✓</div>
                        <h3>Queue is empty</h3>
                        <p>There are currently no flagged comments waiting for review.</p>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={() => loadQueue().catch(() => {})}
                        >
                            Refresh queue
                        </button>
                    </div>
                )}

                {currentComment && (
                    <section className="current-comment-section">
                        <div className="section-label">
                            <h3>Current Comment</h3>
                            {currentComment.is_reviewed && (
                                <span className="status-pill reviewed">Read</span>
                            )}
                        </div>

                        <article className="current-comment card">
                            <div className="comment-author-row">
                                {currentComment.author_profile_image_url ? (
                                    <img
                                        className="comment-avatar"
                                        src={currentComment.author_profile_image_url}
                                        alt=""
                                    />
                                ) : (
                                    <div className="comment-avatar-placeholder">
                                        {(currentComment.author_display_name || "?").charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <div className="comment-author-details">
                                    <strong>{currentComment.author_display_name || "Unknown author"}</strong>
                                    <span>{currentComment.author_channel_id ? "YouTube user" : "Comment author"}</span>
                                </div>
                            </div>

                            <p className="comment-text">
                                {currentComment.text_display || "No comment text available."}
                            </p>

                            <div className="comment-metadata">
                                <span>{currentComment.like_count ?? 0} likes</span>
                                <span className="metadata-divider" />
                                <span>{index + 1} / {queue.length}</span>
                            </div>
                        </article>

                        <div className="review-actions">
                            <button
                                type="button"
                                className="button-secondary"
                                onClick={markCurrentRead}
                                aria-label="Unflags the comment and marks it as reviewed"
                                title="Unflags the comment and marks it as reviewed"
                            >
                                Mark as Reviewed
                            </button>
                            <button
                                type="button"
                                className="button-secondary button-danger"
                                onClick={unflagCurrent}
                            >
                                Just Unflag
                            </button>
                            <button
                                type="button"
                                className="button-secondary"
                                onClick={nextComment}
                                disabled={index >= queue.length - 1}
                            >
                                Next
                            </button>
                            <button
                                type="button"
                                className="button-primary"
                                onClick={unflagAndNext}
                            >
                                Just Unflag and Next
                            </button>
                        </div>

                        <button
                            type="button"
                            className="button-primary open-comment-button"
                            onClick={() => navigateToComment(currentComment)}
                        >
                            Open in YouTube
                        </button>
                    </section>
                )}

                <details className="shortcut-help">
                    <summary>Keyboard shortcuts</summary>
                    <dl>
                        {KEYBOARD_SHORTCUTS.map(([shortcut, description]) => (
                            <div key={shortcut}>
                                <dt>{shortcut}</dt>
                                <dd>{description}</dd>
                            </div>
                        ))}
                    </dl>
                </details>

                <footer className="side-panel-footer">
                    {session?.youtubeTabId ? (
                        <button
                            type="button"
                            className="button-secondary end-session-button"
                            onClick={async () => {
                                await chrome.runtime.sendMessage({ type: "END_SESSION" });
                                setSession(null);
                            }}
                        >
                            End Review Session
                        </button>
                    ) : (
                        <span>Open a flagged comment to start a review session.</span>
                    )}
                </footer>
            </section>
        </main>
    );
}

export default SidePanel;
