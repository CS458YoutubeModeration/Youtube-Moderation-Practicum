// Basic card for comments
// should display the comment's:
// > text
// > author
// > profile picture
// > timestamp
// > (edited)
// > likes
// > if it's marked for review
// > if it's hidden
// > time last collected

// Web/src/components/CommentCard.jsx

import { useMemo } from "react";
import ContextMenu from "./ContextMenu";
import "../styles/CommentCard.css";

function getInitial(name) {
    return name?.trim()?.charAt(0)?.toUpperCase() || "?";
}

function CommentCard({
    comment,
    onMarkForReview,
    onToggleHidden,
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
        markedForReview,
        isHidden,
        lastCollectedAt,
    } = comment;

    const author = authorHandle || authorName || "Unknown user";

    const menuItems = useMemo(() => {
        const items = [];

        if (onMarkForReview) {
            items.push({
                label: markedForReview
                    ? "Remove review flag"
                    : "Mark for review",
                onClick: () => onMarkForReview(comment),
            });
        }

        if (onToggleHidden) {
            items.push({
                label: isHidden ? "Unhide comment" : "Hide comment",
                onClick: () => onToggleHidden(comment),
            });
        }

        if (onOpenOnYouTube) {
            items.push({
                label: "Open on YouTube",
                onClick: () => onOpenOnYouTube(comment),
            });
        }

        return items;
    }, [
        comment,
        markedForReview,
        isHidden,
        onMarkForReview,
        onToggleHidden,
        onOpenOnYouTube,
    ]);

    return (
        <article
            className={`comment-card${isHidden ? " comment-card--hidden" : ""
                }`}
        >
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
                            {timestamp}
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

                    {lastCollectedAt && (
                        <span>
                            Last collected: {lastCollectedAt}
                        </span>
                    )}
                </div>

                <div className="comment-card__statuses">
                    {markedForReview && (
                        <span className="comment-card__status comment-card__status--review">
                            Marked for review
                        </span>
                    )}

                    {isHidden && (
                        <span className="comment-card__status comment-card__status--hidden">
                            Hidden
                        </span>
                    )}
                </div>
            </div>

            {menuItems.length > 0 && (
                <div className="comment-card__menu-container">
                    <ContextMenu
                        label={`Moderation actions for ${author}'s comment`}
                        items={menuItems}
                    />
                </div>
            )}
        </article>
    );
}

export default CommentCard;