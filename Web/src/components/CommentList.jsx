// Web/src/components/CommentList.jsx
// Formats multiple CommentThreads

import CommentThread from "./CommentThread";

function CommentList({ threads = [] }) {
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
                />
            ))}
        </div>
    );
}

export default CommentList;