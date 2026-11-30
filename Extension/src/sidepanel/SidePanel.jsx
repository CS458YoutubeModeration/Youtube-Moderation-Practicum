// src/sidepanel/SidePanel.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import {
    getReviewQueue,
    setCommentFlag,
    setCommentReviewed
} from "../api/comments";

function getYouTubeCommentUrl(comment) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(
        comment.video_id
    )}&lc=${encodeURIComponent(comment.id)}`;
}

function SidePanel() {
    const [queue, setQueue] = useState([]);
    const [total, setTotal] = useState(0);
    const [index, setIndex] = useState(0);
    const [session, setSession] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const queueRef = useRef(queue);
    const indexRef = useRef(index);
    const queueRequestRef = useRef(null);

    useEffect(() => {
        queueRef.current = queue;
    }, [queue]);

    useEffect(() => {
        indexRef.current = index;
    }, [index]);

    const currentComment = queue[index] ?? null;

    const loadQueue = useCallback(async () => {
        if (queueRequestRef.current) {
            return queueRequestRef.current;
        }

        const request = (async () => {
            setLoading(true);
            setError(null);

            try {
                const response = await getReviewQueue();

                setQueue(response.items);
                setTotal(response.total);
                setIndex(0);

                return response;
            } catch (error) {
                setError(error.message);
                throw error;
            } finally {
                setLoading(false);
            }
        })();

        queueRequestRef.current = request;

        try {
            return await request;
        } finally {
            if (queueRequestRef.current === request) {
                queueRequestRef.current = null;
            }
        }
    }, []);

    const navigateToComment = useCallback(async (comment) => {
        if (!comment) return;

        const url = getYouTubeCommentUrl(comment);

        const currentSession = session;

        if (currentSession?.youtubeTabId) {
            await chrome.tabs.update(
                currentSession.youtubeTabId,
                { url }
            );

            await chrome.sidePanel.open({
                tabId: currentSession.youtubeTabId
            });

            return;
        }

        const tab = await chrome.tabs.create({ url });

        const response = await chrome.runtime.sendMessage({
            type: "ATTACH_SESSION_TAB",
            tabId: tab.id,
            commentId: comment.id
        });

        await chrome.sidePanel.open({ tabId: tab.id });

        setSession(response.session);
    }, [session]);

    const startSession = useCallback(async () => {
        if (!queue.length) {
            await loadQueue();
            return;
        }

        await navigateToComment(queue[0]);
    }, [queue, loadQueue, navigateToComment]);

    const nextComment = useCallback(async () => {
        const currentQueue = queueRef.current;

        if (!currentQueue.length) return;

        const nextIndex = indexRef.current + 1;

        if (nextIndex >= currentQueue.length) {
            await loadQueue();
            return;
        }

        setIndex(nextIndex);
        await navigateToComment(currentQueue[nextIndex]);
    }, [loadQueue, navigateToComment]);

    const unflagCurrent = useCallback(async () => {
        if (!currentComment) return;

        await setCommentFlag(currentComment.id, false);

        setQueue(previous =>
            previous.filter(comment => comment.id !== currentComment.id)
        );

        setTotal(previous => Math.max(0, previous - 1));

        setIndex(previous =>
            Math.min(previous, Math.max(0, queue.length - 2))
        );
    }, [currentComment, queue.length]);

    const markCurrentRead = useCallback(async () => {
        if (!currentComment) return;

        const reviewed = !currentComment.is_reviewed;

        await setCommentReviewed(currentComment.id, reviewed);

        setQueue(previous =>
            previous.map(comment =>
                comment.id === currentComment.id
                    ? { ...comment, is_reviewed: reviewed }
                    : comment
            )
        );
    }, [currentComment]);

    const unflagAndNext = useCallback(async () => {
        if (!currentComment) return;

        await setCommentFlag(currentComment.id, false);

        const remaining = queue.filter(
            comment => comment.id !== currentComment.id
        );

        setQueue(remaining);
        setTotal(previous => Math.max(0, previous - 1));
        setIndex(0);

        if (remaining.length) {
            await navigateToComment(remaining[0]);
        }
    }, [currentComment, queue, navigateToComment]);

    const endSession = useCallback(async () => {
        await chrome.runtime.sendMessage({
            type: "END_SESSION"
        });

        setSession(null);
    }, []);

    const hasLoadedQueue = useRef(false);

    useEffect(() => {
        if (hasLoadedQueue.current) return;

        hasLoadedQueue.current = true;
        loadQueue();

        chrome.runtime.sendMessage({
            type: "GET_SESSION"
        }).then(response => {
            if (response?.session) {
                setSession(response.session);
            }
        });
    }, [loadQueue]);

    useEffect(() => {
        const listener = (message) => {
            if (message.target !== "sidepanel") return;

            switch (message.type) {
                case "NEXT_COMMENT":
                    nextComment();
                    break;

                case "UNFLAG_CURRENT":
                    unflagCurrent();
                    break;

                case "MARK_CURRENT_READ":
                    markCurrentRead();
                    break;

                case "UNFLAG_AND_NEXT":
                    unflagAndNext();
                    break;
            }
        };

        chrome.runtime.onMessage.addListener(listener);

        return () => {
            chrome.runtime.onMessage.removeListener(listener);
        };
    }, [
        nextComment,
        unflagCurrent,
        markCurrentRead,
        unflagAndNext
    ]);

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

                <div className={`session-indicator ${session ? "active" : ""}`}>
                    <span className="session-indicator-dot" />
                    {session ? "Session active" : "No active session"}
                </div>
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
                        onClick={loadQueue}
                        disabled={loading}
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
                                        ? `${Math.min(
                                            100,
                                            ((total - queue.length + index) / total) * 100
                                        )}%`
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
                        <strong>Unable to load review queue</strong>
                        <p>{error}</p>
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={loadQueue}
                            disabled={loading}
                        >
                            Try again
                        </button>
                    </div>
                )}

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
                        <p>
                            There are currently no flagged comments waiting
                            for review.
                        </p>

                        <button
                            type="button"
                            className="button-secondary"
                            onClick={loadQueue}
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
                                <span className="status-pill reviewed">
                                    Read
                                </span>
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
                                        {(
                                            currentComment.author_display_name || "?"
                                        ).charAt(0).toUpperCase()}
                                    </div>
                                )}

                                <div className="comment-author-details">
                                    <strong>
                                        {currentComment.author_display_name ||
                                            "Unknown author"}
                                    </strong>

                                    <span>
                                        {currentComment.author_channel_id
                                            ? "YouTube user"
                                            : "Comment author"}
                                    </span>
                                </div>
                            </div>

                            <p className="comment-text">
                                {currentComment.text_display ||
                                    "No comment text available."}
                            </p>

                            <div className="comment-metadata">
                                <span>
                                    {currentComment.like_count ?? 0} likes
                                </span>

                                <span className="metadata-divider" />

                                <span>
                                    {index + 1} / {queue.length}
                                </span>
                            </div>
                        </article>

                        <div className="review-actions">
                            <button
                                type="button"
                                className="button-secondary"
                                onClick={markCurrentRead}
                            >
                                {currentComment.is_reviewed
                                    ? "Mark Unread"
                                    : "Mark Read"}
                            </button>

                            <button
                                type="button"
                                className="button-secondary button-danger"
                                onClick={unflagCurrent}
                            >
                                Unflag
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
                                Unflag & Next
                            </button>
                        </div>

                        <button
                            type="button"
                            className="button-primary open-comment-button"
                            onClick={startSession}
                        >
                            Open in YouTube
                        </button>
                    </section>
                )}

                <footer className="side-panel-footer">
                    {session ? (
                        <button
                            type="button"
                            className="button-secondary end-session-button"
                            onClick={endSession}
                        >
                            End Review Session
                        </button>
                    ) : (
                        <span>Start a session by opening a flagged comment.</span>
                    )}
                </footer>
            </section>
        </main>
    );
}

export default SidePanel;