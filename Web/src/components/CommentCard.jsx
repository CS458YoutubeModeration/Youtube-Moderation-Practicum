// src/components/CommentCard.jsx
import { useMemo } from "react";
import ContextMenu from "./ContextMenu";
import "../styles/CommentCard.css";

function getInitial(name) {
    return name?.trim()?.charAt(0)?.toUpperCase() || "?";
}

function CommentCard({
    comment,
    isReply = false,
    onToggleReviewed,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
}) {
    const {
        authorName,
        authorHandle,
        avatarUrl,
        timestamp,
        isEdited,
        text,
        likeCount,
        isReviewed,
        isHidden,
    } = comment;

    const author = authorHandle || authorName || "Unknown user";

    const menuItems = useMemo(() => {
        const items = [];

        if (onRefresh) {
            items.push({
                id: "refresh",
                label: "Refresh comment",
                onClick: () => onRefresh(comment),
            });
        }

        if (onFilterByVideo) {
            items.push({
                id: "filter-video",
                label: "Filter by this video",
                onClick: () => onFilterByVideo(comment),
            });
        }

        if (onFilterByAuthor) {
            items.push({
                id: "filter-author",
                label: "Filter by this author",
                onClick: () => onFilterByAuthor(comment),
            });
        }

        if (onOpenOnYouTube) {
            items.push({
                id: "open-youtube",
                label: "Open on YouTube",
                onClick: () => onOpenOnYouTube(comment),
            });
        }

        return items;
    }, [
        comment,
        onRefresh,
        onFilterByVideo,
        onFilterByAuthor,
        onOpenOnYouTube,
    ]);

    return (
        <article
            className={[
                "comment-card",
                isReply ? "comment-card--reply" : "",
                isHidden ? "comment-card--hidden" : "",
            ]
                .filter(Boolean)
                .join(" ")}
        >
            <div className="comment-card__review-control">
                <input
                    type="checkbox"
                    checked={!!isReviewed}
                    onChange={(event) =>
                        onToggleReviewed?.(comment, event.target.checked)
                    }
                    disabled={!onToggleReviewed}
                    aria-label={`Mark comment by ${author} as reviewed`}
                    title="Mark as reviewed"
                />
            </div>

            <div className="comment-card__avatar">
                {avatarUrl ? (
                    <img src={avatarUrl} alt="" />
                ) : (
                    <span aria-hidden="true">
                        {getInitial(authorName || author)}
                    </span>
                )}
            </div>

            <div className="comment-card__body">
                <header className="comment-card__header">
                    <span className="comment-card__author">
                        {author}
                    </span>

                    {timestamp && (
                        <span className="comment-card__timestamp">
                            {new Date(timestamp).toLocaleString()}
                        </span>
                    )}

                    {isEdited && (
                        <span className="comment-card__edited">
                            (edited)
                        </span>
                    )}
                </header>

                <div className="comment-card__text">
                    {text}
                </div>

                <div className="comment-card__metadata">
                    <span>
                        <span aria-hidden="true">♥</span>{" "}
                        {likeCount ?? 0} likes
                    </span>
                </div>

                <div className="comment-card__statuses">
                    {isReviewed && (
                        <span className="comment-card__status comment-card__status--reviewed">
                            Reviewed
                        </span>
                    )}

                    {isHidden && (
                        <span className="comment-card__status comment-card__status--hidden">
                            Hidden locally
                        </span>
                    )}
                </div>
            </div>

            {menuItems.length > 0 && (
                <div className="comment-card__menu-container">
                    <ContextMenu
                        label={`Actions for ${author}'s comment`}
                        items={menuItems}
                    />
                </div>
            )}
        </article>
    );
}

export default CommentCard;