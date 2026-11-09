// src/sidepanel/SidePanel.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import {
    getReviewQueue,
    setCommentFlag,
    setCommentReviewed
} from "../api/comments";
import "./styles/SidePanel.css";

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

        await setCommentReviewed(currentComment.id, true);

        setQueue(previous =>
            previous.map(comment =>
                comment.id === currentComment.id
                    ? { ...comment, is_reviewed: true }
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
                <h1>ChannelSide</h1>
                <p>YouTube moderation review</p>
            </header>

            <section className="side-panel-content">
                <div className="review-summary">
                    <span>Flagged comments remaining</span>
                    <strong>{total}</strong>
                </div>

                {error && (
                    <p className="error-message">{error}</p>
                )}

                {loading && <p>Loading review queue...</p>}

                {!loading && !currentComment && (
                    <p>No flagged comments available.</p>
                )}
                
                <div className="review-queue-controls">
                    <button
                        type="button"
                        onClick={loadQueue}
                        disabled={loading}
                    >
                        {loading ? "Refreshing..." : "Refresh Queue"}
                    </button>
                </div>
                

                {currentComment && (
                    <>
                        <div className="comment-card">
                            <div className="comment-author">
                                {currentComment.author_display_name}
                            </div>

                            <p>{currentComment.text_display}</p>

                            <small>
                                {index + 1} of {queue.length}
                            </small>

                            {currentComment.is_reviewed && (
                                <span>Read</span>
                            )}
                        </div>

                        <div className="review-actions">
                            <button onClick={markCurrentRead}>
                                Mark Read
                            </button>

                            <button onClick={unflagCurrent}>
                                Unflag
                            </button>

                            <button onClick={nextComment}>
                                Next
                            </button>

                            <button onClick={unflagAndNext}>
                                Unflag & Next
                            </button>
                        </div>

                        <button
                            className="primary-button"
                            onClick={startSession}
                        >
                            Open First Flagged Comment
                        </button>
                    </>
                )}

                {session && (
                    <button
                        className="end-session-button"
                        onClick={endSession}
                    >
                        End Session
                    </button>
                )}
            </section>
        </main>
    );
}

export default SidePanel;