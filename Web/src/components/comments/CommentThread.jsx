// Web/src/components/comments/CommentThread.jsx
import { useEffect, useState } from "react";
import CommentCard from "./CommentCard";
import "../../styles/comments/CommentThread.css";

const REPLY_PAGE_SIZE = 15;

function CommentThread({
    comment,
    depth = 0,
    onToggleReviewed,
    onToggleFlag,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
    onLoadReplies,
    allowLoadReplies = true,
}) {
    const [expanded, setExpanded] = useState(true);
    const [replies, setReplies] = useState(comment.replies ?? []);
    const [remainingReplyCount, setRemainingReplyCount] = useState(
        comment.reply_count ?? 0
    );
    const [loadingReplies, setLoadingReplies] = useState(false);
    const [replyError, setReplyError] = useState(null);

    // Merge replies supplied by the parent without discarding replies
    // that have already been loaded incrementally
    useEffect(() => {
        setReplies((current) => {
            const merged = new Map(
                current.map((reply) => [reply.id, reply])
            );

            for (const reply of comment.replies ?? []) {
                const existing = merged.get(reply.id);

                merged.set(
                    reply.id,
                    existing
                        ? { ...reply, ...existing }
                        : reply
                );
            }

            return Array.from(merged.values());
        });
    }, [comment.replies]);

    // The backend reports the number of replies remaining to load
    useEffect(() => {
        setRemainingReplyCount(comment.reply_count ?? 0);
    }, [comment.reply_count]);

    const isContext = !!comment.is_context;
    const isMatched = comment.is_matched === true;

    const displayedReplyCount = replies.length;
    const matchingReplyCount = replies.filter(
        (reply) => reply.is_matched === true
    ).length;

    const hasDisplayedReplies = displayedReplyCount > 0;

    // YouTube api only seems to support direct replies to the top-level comment. 
    // ergo not attempting to load replies for a reply.
    const hasMoreReplies =
        allowLoadReplies &&
        depth === 0 &&
        remainingReplyCount > 0;

    const handleLoadReplies = async () => {
        if (
            !onLoadReplies ||
            loadingReplies ||
            !hasMoreReplies
        ) {
            return;
        }

        setLoadingReplies(true);
        setReplyError(null);

        try {
            const result = await onLoadReplies(comment, {
                page: 1,
                page_size: REPLY_PAGE_SIZE,
                exclude_ids: replies.map((reply) => reply.id),
            });

            const newReplies = result.items ?? [];

            const existingIds = new Set(
                replies.map((reply) => reply.id)
            );

            const uniqueReplies = newReplies
                .filter((reply) => !existingIds.has(reply.id))
                .map((reply) => ({
                    ...reply,
                    parent_id: comment.id,
                    is_context: reply.is_context ?? true,
                    is_matched: reply.is_matched ?? false,
                    reply_count: 0,
                    reply_page: 0,
                    replies: [],
                }));

            setReplies((current) => {
                const currentIds = new Set(
                    current.map((reply) => reply.id)
                );

                const additions = uniqueReplies.filter(
                    (reply) => !currentIds.has(reply.id)
                );

                return [...current, ...additions];
            });

            const remaining =
                result.remaining ??
                Math.max(
                    0,
                    (result.total ?? uniqueReplies.length) -
                    uniqueReplies.length
                );

            setRemainingReplyCount(remaining);
            setExpanded(true);
        } catch (error) {
            console.error("Failed to load comment replies:", error);

            setReplyError(
                error.response?.data?.detail ??
                error.message ??
                "Failed to load replies."
            );
        } finally {
            setLoadingReplies(false);
        }
    };

    return (
        <div
            className={[
                "comment-thread",
                isContext
                    ? "comment-thread--context"
                    : "comment-thread--matched",
                depth > 0
                    ? "comment-thread--reply"
                    : "comment-thread--root",
            ]
                .filter(Boolean)
                .join(" ")}
        >
            <div className="comment-thread__card">
                <CommentCard
                    comment={comment}
                    isReply={depth > 0}
                    isContext={isContext}
                    isMatched={isMatched}
                    hasReplies={hasDisplayedReplies || hasMoreReplies}
                    onToggleReviewed={onToggleReviewed}
                    onToggleFlag={onToggleFlag}
                    onRefresh={onRefresh}
                    onFilterByVideo={onFilterByVideo}
                    onFilterByAuthor={onFilterByAuthor}
                    onOpenOnYouTube={onOpenOnYouTube}
                />
            </div>

            {hasDisplayedReplies && (
                <>
                    <button
                        type="button"
                        className="comment-thread__toggle"
                        onClick={() =>
                            setExpanded((current) => !current)
                        }
                        aria-expanded={expanded}
                    >
                        {expanded ? "Hide" : "Show"} replies
                        {" "}({displayedReplyCount})
                    </button>
                </>
            )}

            {replyError && (
                <p className="comment-thread__error">
                    {replyError}
                </p>
            )}

            {expanded && hasDisplayedReplies && (
                <div className="comment-thread__replies">
                    {replies.map((reply) => (
                        <CommentThread
                            key={reply.id}
                            comment={reply}
                            depth={depth + 1}
                            onToggleReviewed={onToggleReviewed}
                            onToggleFlag={onToggleFlag}
                            onRefresh={onRefresh}
                            onFilterByVideo={onFilterByVideo}
                            onFilterByAuthor={onFilterByAuthor}
                            onOpenOnYouTube={onOpenOnYouTube}
                            onLoadReplies={onLoadReplies}
                            allowLoadReplies={allowLoadReplies}
                        />
                    ))}
                </div>
            )}

            {expanded && hasMoreReplies && (
                <button
                    type="button"
                    className="comment-thread__load-more"
                    onClick={handleLoadReplies}
                    disabled={loadingReplies}
                >
                    {loadingReplies
                        ? "Loading replies..."
                        : "Show more replies"}
                </button>
            )}
        </div>
    );
}

export default CommentThread;