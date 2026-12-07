// Web/src/components/CommentList.jsx
import CommentThread from "./CommentThread";
import "../../styles/comments/CommentList.css";

export function buildCommentTree(comments = []) {
    const nodes = new Map();

    // Create a node for every comment before connecting parents.
    for (const comment of comments) {
        nodes.set(comment.id, {
            ...comment,
            replies: [],
        });
    }

    const roots = [];

    // Connect each node to its parent.
    for (const node of nodes.values()) {
        const parent = node.parent_id
            ? nodes.get(node.parent_id)
            : null;

        if (parent && parent.id !== node.id) {
            parent.replies.push(node);
        } else {
            roots.push(node);
        }
    }

    return roots;
}

function CommentList({
    comments = [],
    bulkFlagUpdate,
    commentStatusUpdate,
    onToggleReviewed,
    onToggleFlag,
    selectedIds,
    onToggleSelected,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
    onLoadReplies,
}) {
    const threads = buildCommentTree(comments);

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
                    key={thread.id}
                    comment={thread}
                    bulkFlagUpdate={bulkFlagUpdate}
                    commentStatusUpdate={commentStatusUpdate}
                    depth={0}
                    onToggleReviewed={onToggleReviewed}
                    onToggleFlag={onToggleFlag}
                    selectedIds={selectedIds}
                    onToggleSelected={onToggleSelected}
                    onRefresh={onRefresh}
                    onFilterByVideo={onFilterByVideo}
                    onFilterByAuthor={onFilterByAuthor}
                    onOpenOnYouTube={onOpenOnYouTube}
                    onLoadReplies={onLoadReplies}
                />
            ))}
        </div>
    );
}

export default CommentList;
