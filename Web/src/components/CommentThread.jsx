// Web/src/components/CommentThread.jsx
// Formats multiple CommentCards into a thread with its replies

import { useState } from "react";
import CommentCard from "./CommentCard";
import "../styles/CommentThread.css";

function CommentThread({ thread }) {
    const [repliesExpanded, setRepliesExpanded] = useState(true);

    const { comment, replies = [] } = thread;

    return (
        <section className="comment-thread">
            <CommentCard comment={comment} />

            {replies.length > 0 && (
                <div className="comment-thread__replies">
                    <button
                        type="button"
                        className="comment-thread__toggle"
                        onClick={() =>
                            setRepliesExpanded((expanded) => !expanded)
                        }
                        aria-expanded={repliesExpanded}
                    >
                        {repliesExpanded
                            ? "Hide replies"
                            : `Show ${replies.length} replies`}
                    </button>

                    {repliesExpanded && (
                        <div className="comment-thread__reply-list">
                            {replies.map((reply) => (
                                <CommentCard
                                    key={reply.id}
                                    comment={reply}
                                    isReply
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

export default CommentThread;