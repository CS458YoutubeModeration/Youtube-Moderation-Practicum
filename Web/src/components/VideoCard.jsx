// Card for displaying video information
// might be changed to media for channel posts?

// Basic card for a Video
// should show:
// > title
// > thumbnail
// > timestamp
// > like count
// > view count
// > comment count
// > author (optional?)
// > description (optional?)

// It should also have a context menu for management of the video
// clicking on the video card should open the video's comment page in the application

// Web/src/components/VideoCard.jsx

import { useState } from "react";
import "../styles/VideoCard.css";

function getInitial(name) {
    return name?.trim()?.charAt(0)?.toUpperCase() || "?";
}

function VideoCard({
    video,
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
        <article className={`video-card${isHidden ? " video-card--hidden" : ""}`}>
            <div className="video-card__avatar">
                {avatarUrl ? (
                    <img src={avatarUrl} alt="" />
                ) : (
                    <span aria-hidden="true">
                        {getInitial(authorName || author)}
                    </span>
                )}
            </div>

            <div className="video-card__body">
                <header className="video-card__header">
                    <span className="video-card__author">
                        {author}
                    </span>

                    {timestamp && (
                        <span className="video-card__timestamp">
                            {timestamp}
                        </span>
                    )}

                    {isEdited && (
                        <span className="video-card__edited">
                            (edited)
                        </span>
                    )}
                </header>

                <div className="video-card__text">
                    {text}
                </div>

                <div className="video-card__metadata">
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

                <div className="video-card__statuses">
                    {markedForReview && (
                        <span className="video-card__status video-card__status--review">
                            Marked for review
                        </span>
                    )}

                    {isHidden && (
                        <span className="video-card__status video-card__status--hidden">
                            Hidden
                        </span>
                    )}
                </div>
            </div>

            <div className="video-card__menu-container">
                <button
                    type="button"
                    className="video-card__menu-button"
                    aria-label={`Moderation actions for ${author}'s comment`}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                >
                    <span aria-hidden="true">⋮</span>
                </button>

                {menuOpen && (
                    <div className="video-card__menu" role="menu">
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

export default VideoCard;