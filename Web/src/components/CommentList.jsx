// Web/src/components/CommentList.jsx
import CommentThread from "./CommentThread";

function CommentList({
    threads = [],
    onToggleReviewed,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
}) {
    if (threads.length === 0) {
        return (
            <p className="comment-list__empty">
                No comments found.
            </p>
        );
    }

    return (
        <div className="comment-list">
            {threads.map((thread) => (
                <CommentThread
                    key={thread.comment.id}
                    thread={thread}
                    onToggleReviewed={onToggleReviewed}
                    onRefresh={onRefresh}
                    onFilterByVideo={onFilterByVideo}
                    onFilterByAuthor={onFilterByAuthor}
                    onOpenOnYouTube={onOpenOnYouTube}
                />
            ))}
        </div>
    );
}

export default CommentList;