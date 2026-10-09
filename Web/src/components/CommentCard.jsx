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

// Web/src/components/comments/CommentCard.jsx

import { useState } from "react";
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
    const [menuOpen, setMenuOpen] = useState(false);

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

    function runAction(action) {
        setMenuOpen(false);
        action?.(comment);
    }

    return (
        <article className={`comment-card${isHidden ? " comment-card--hidden" : ""}`}>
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

            <div className="comment-card__menu-container">
                <button
                    type="button"
                    className="comment-card__menu-button"
                    aria-label={`Moderation actions for ${author}'s comment`}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                >
                    <span aria-hidden="true">⋮</span>
                </button>

                {menuOpen && (
                    <div className="comment-card__menu" role="menu">
                        {onMarkForReview && (
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                    runAction(onMarkForReview)
                                }
                            >
                                {markedForReview
                                    ? "Remove review flag"
                                    : "Mark for review"}
                            </button>
                        )}

                        {onToggleHidden && (
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                    runAction(onToggleHidden)
                                }
                            >
                                {isHidden
                                    ? "Unhide comment"
                                    : "Hide comment"}
                            </button>
                        )}

                        {onOpenOnYouTube && (
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                    runAction(onOpenOnYouTube)
                                }
                            >
                                Open on YouTube
                            </button>
                        )}
                    </div>
                )}
            </div>
        </article>
    );
}

export default CommentCard;