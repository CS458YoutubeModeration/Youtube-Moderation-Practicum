// Web/src/components/comments/CommentThread.jsx
import { useEffect, useState } from "react";
import CommentCard from "./CommentCard";
import "../../styles/comments/CommentThread.css";

const REPLY_PAGE_SIZE = 15;

// Sort replies by creation time, newest first.
// Use published_at as the primary timestamp and timestamp as fallback.
function sortReplies(replies) {
    return [...replies].sort((a, b) => {
        const dateA = Date.parse(
            a.published_at ?? a.timestamp ?? ""
        );

        const dateB = Date.parse(
            b.published_at ?? b.timestamp ?? ""
        );

        const validA = Number.isFinite(dateA) ? dateA : 0;
        const validB = Number.isFinite(dateB) ? dateB : 0;

        return validA - validB;
    });
}

function CommentThread({
    comment,
    bulkFlagUpdate,
    commentStatusUpdate,
    depth = 0,
    onToggleReviewed,
    onToggleFlag,
    selectedIds,
    onToggleSelected,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
    onLoadReplies,
    allowLoadReplies = true,
}) {
    const [expanded, setExpanded] = useState(true);

    const [replies, setReplies] = useState(() =>
        sortReplies(comment.replies ?? [])
    );

    const [remainingReplyCount, setRemainingReplyCount] = useState(
        comment.reply_count ?? 0
    );

    const [loadingReplies, setLoadingReplies] = useState(false);
    const [savingStatus, setSavingStatus] = useState(false);
    const [replyError, setReplyError] = useState(null);
    const [displayComment, setDisplayComment] = useState(comment);

    useEffect(() => {
        setDisplayComment(comment);
    }, [comment]);

    useEffect(() => {
        // Status updates arrive as a batch keyed by comment ID.
        const update = commentStatusUpdate?.byId?.[comment.id];

        if (!update) {
            return;
        }

        setDisplayComment((current) =>
            mergeCommentUpdate(current, { id: comment.id, ...update })
        );
    }, [comment.id, commentStatusUpdate]);

    function shouldUpdateBulkFlag(comment, includeParents, includeReplies) {
        if (comment.is_matched) {
            return true;
        }

        if (!comment.is_context) {
            return false;
        }

        // Contextual comments with a parent_id are replies.
        if (comment.parent_id) {
            return includeReplies;
        }

        // Contextual comments without a parent_id are parent comments.
        return includeParents;
    }

    // Merge replies supplied by the parent without discarding replies
    // that have already been loaded incrementally.
    // Always sort the complete collection after merging.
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
                        ? { ...existing, ...reply }
                        : reply
                );
            }

            return sortReplies(Array.from(merged.values()));
        });
    }, [comment.replies]);

    useEffect(() => {
        if (!bulkFlagUpdate) return;

        const {
            flagged,
            includeParents,
            includeReplies,
        } = bulkFlagUpdate;

        const shouldUpdate = (comment) =>
            shouldUpdateBulkFlag(
                comment,
                includeParents,
                includeReplies
            );

        setDisplayComment((current) =>
            shouldUpdate(current)
                ? {
                    ...current,
                    needs_review: flagged,
                    needsReview: flagged,
                }
                : current
        );

        setReplies((current) =>
            current.map((reply) =>
                shouldUpdate(reply)
                    ? {
                        ...reply,
                        needs_review: flagged,
                        needsReview: flagged,
                    }
                    : reply
            )
        );
    }, [bulkFlagUpdate]);

    // The backend reports the number of replies remaining to load.
    useEffect(() => {
        if (comment.reply_count != null) {
            setRemainingReplyCount(comment.reply_count);
        }
    }, [comment.id, comment.reply_count]);

    const isContext = !!comment.is_context;
    const isMatched = comment.is_matched === true;

    const displayedReplyCount = replies.length;
    const hasDisplayedReplies = displayedReplyCount > 0;

    // YouTube API only seems to support direct replies to the top-level
    // comment, so replies are not loaded recursively.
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

            // Merge newly loaded replies with existing matching and
            // previously loaded replies, then sort the entire collection.
            setReplies((current) => {
                const merged = new Map(
                    current.map((reply) => [reply.id, reply])
                );

                for (const reply of uniqueReplies) {
                    if (!merged.has(reply.id)) {
                        merged.set(reply.id, reply);
                    }
                }

                return sortReplies(Array.from(merged.values()));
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

    const handleToggleReviewed = async (targetComment, reviewed) => {
        const previous = {
            id: displayComment.id,
            is_reviewed:
                displayComment.is_reviewed ?? displayComment.isReviewed ?? false,
            needs_review:
                displayComment.needs_review ?? displayComment.needsReview ?? false,
        };
        let request;

        try {
            request = onToggleReviewed?.(targetComment, reviewed);
        } catch {
            return;
        }

        // A null result means the parent opened a confirmation dialog.
        if (!request) return;

        const optimistic = {
            ...targetComment,
            is_reviewed: reviewed,
            isReviewed: reviewed,
            ...(reviewed
                ? { needs_review: false, needsReview: false }
                : {}),
        };

        setSavingStatus(true);
        setDisplayComment((current) =>
            mergeCommentUpdate(current, optimistic)
        );

        try {
            const updated = await request;
            if (updated) {
                setDisplayComment((current) =>
                    mergeCommentUpdate(current, updated)
                );
            }
        } catch {
            setDisplayComment((current) =>
                mergeCommentUpdate(current, previous)
            );
        } finally {
            setSavingStatus(false);
        }
    };

    const handleToggleFlag = async (targetComment, flagged) => {
        const previous = {
            id: displayComment.id,
            is_reviewed:
                displayComment.is_reviewed ?? displayComment.isReviewed ?? false,
            needs_review:
                displayComment.needs_review ?? displayComment.needsReview ?? false,
        };
        let request;

        try {
            request = onToggleFlag?.(targetComment, flagged);
        } catch {
            return;
        }

        if (!request) return;

        const optimistic = {
            ...targetComment,
            needs_review: flagged,
            needsReview: flagged,
            ...(flagged
                ? { is_reviewed: false, isReviewed: false }
                : {}),
        };

        setSavingStatus(true);
        setDisplayComment((current) =>
            mergeCommentUpdate(current, optimistic)
        );

        try {
            const updated = await request;
            if (updated) {
                setDisplayComment((current) =>
                    mergeCommentUpdate(current, updated)
                );
            }
        } catch {
            setDisplayComment((current) =>
                mergeCommentUpdate(current, previous)
            );
        } finally {
            setSavingStatus(false);
        }
    };

    function mergeCommentUpdate(current, updated) {
        const merged = {
            ...current,
            ...updated,

            // Preserve comment-thread metadata.
            reply_count: current.reply_count,
            parent_id: current.parent_id,
            replies: current.replies,
        };

        // Keep both naming conventions synchronized.
        if ("needs_review" in updated) {
            merged.needsReview = updated.needs_review;
        } else if ("needsReview" in updated) {
            merged.needs_review = updated.needsReview;
        }

        if ("is_reviewed" in updated) {
            merged.isReviewed = updated.is_reviewed;
        } else if ("isReviewed" in updated) {
            merged.is_reviewed = updated.isReviewed;
        }

        return merged;
    }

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
                    comment={displayComment}
                    isReply={depth > 0}
                    isContext={isContext}
                    isMatched={isMatched}
                    hasReplies={hasDisplayedReplies || hasMoreReplies}
                    onToggleReviewed={
                        onToggleReviewed ? handleToggleReviewed : undefined
                    }
                    onToggleFlag={
                        onToggleFlag ? handleToggleFlag : undefined
                    }
                    selected={selectedIds?.has(comment.id) ?? false}
                    onToggleSelected={onToggleSelected}
                    statusDisabled={savingStatus}
                    onRefresh={onRefresh}
                    onFilterByVideo={onFilterByVideo}
                    onFilterByAuthor={onFilterByAuthor}
                    onOpenOnYouTube={onOpenOnYouTube}
                />
            </div>

            {hasDisplayedReplies && (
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
                            bulkFlagUpdate={bulkFlagUpdate}
                            commentStatusUpdate={commentStatusUpdate}
                            depth={depth + 1}
                            onToggleReviewed={onToggleReviewed}
                            onToggleFlag={onToggleFlag}
                            selectedIds={selectedIds}
                            onToggleSelected={onToggleSelected}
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
