import { useEffect, useState } from "react";
import "../../styles/comments/CommentStatusCursor.css";

function CommentStatusCursor({ busy }) {
    const [position, setPosition] = useState(() => ({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
    }));

    useEffect(() => {
        const handlePointerMove = (event) => {
            setPosition({ x: event.clientX, y: event.clientY });
        };

        window.addEventListener("pointermove", handlePointerMove, {
            passive: true,
        });

        return () => {
            window.removeEventListener("pointermove", handlePointerMove);
        };
    }, []);

    if (!busy) return null;

    return (
        <span
            className="comment-status-cursor"
            role="status"
            aria-label="Saving comment status"
            style={{
                left: position.x + 13,
                top: position.y - 13,
            }}
        >
            <span className="comment-status-cursor__spinner" />
        </span>
    );
}

export default CommentStatusCursor;
