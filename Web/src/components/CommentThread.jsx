// Web/src/components/CommentThread.jsx
import { useState } from "react";
import CommentCard from "./CommentCard";
import { getCommentReplies } from "../api/comments";
import "../styles/CommentThread.css";

const REPLY_PAGE_SIZE = 20;

function CommentThread({
    thread,
    onToggleReviewed,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
}) {
    const { comment } = thread;

    const [expanded, setExpanded] = useState(false);
    const [replies, setReplies] = useState(thread.replies ?? []);
    const [page, setPage] = useState(1);
    const [totalReplies, setTotalReplies] = useState(
        thread.reply_count ?? thread.replies?.length ?? 0
    );
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    async function loadReplies(nextPage = 1) {
        setLoading(true);
        setError(null);

        try {
            const result = await getCommentReplies(comment.id, {
                page: nextPage,
                pageSize: REPLY_PAGE_SIZE,
            });

            setReplies((current) =>
                nextPage === 1
                    ? result.items
                    : [...current, ...result.items]
            );

            setPage(nextPage);
            setTotalReplies(result.total);
        } catch (err) {
            console.error("Failed to load comment replies:", err);
            setError("Unable to load replies.");
        } finally {
            setLoading(false);
        }
    }

    async function toggleReplies() {
        if (expanded) {
            setExpanded(false);
            return;
        }

        setExpanded(true);

        if (replies.length === 0 && totalReplies > 0) {
            await loadReplies(1);
        }
    }

    return (
        <section className="comment-thread">
            <CommentCard
                comment={comment}
                onToggleReviewed={onToggleReviewed}
                onRefresh={onRefresh}
                onFilterByVideo={onFilterByVideo}
                onFilterByAuthor={onFilterByAuthor}
                onOpenOnYouTube={onOpenOnYouTube}
            />

            {totalReplies > 0 && (
                <div className="comment-thread__replies">
                    <button
                        type="button"
                        className="comment-thread__toggle"
                        onClick={toggleReplies}
                        aria-expanded={expanded}
                    >
                        {expanded
                            ? "Hide replies"
                            : `Show ${totalReplies} replies`}
                    </button>

                    {expanded && (
                        <div className="comment-thread__reply-list">
                            {replies.map((reply) => (
                                <CommentCard
                                    key={reply.id}
                                    comment={reply}
                                    isReply
                                    onToggleReviewed={onToggleReviewed}
                                    onRefresh={onRefresh}
                                    onFilterByVideo={onFilterByVideo}
                                    onFilterByAuthor={onFilterByAuthor}
                                    onOpenOnYouTube={onOpenOnYouTube}
                                />
                            ))}

                            {error && (
                                <p role="alert" className="comment-thread__error">
                                    {error}
                                </p>
                            )}

                            {loading && (
                                <p className="comment-thread__loading">
                                    Loading replies...
                                </p>
                            )}

                            {!loading &&
                                replies.length < totalReplies && (
                                    <button
                                        type="button"
                                        className="comment-thread__load-more"
                                        onClick={() => loadReplies(page + 1)}
                                    >
                                        Load more replies
                                    </button>
                                )}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

export default CommentThread;