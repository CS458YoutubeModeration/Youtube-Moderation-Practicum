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

function formatCount(value) {
    if (value == null) return "Unknown";
    return new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 1,
    }).format(value);
}

function formatUploadDate(value) {
    if (!value) return "Unknown";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Unknown";

    return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
}

function VideoCard({
    video,
    onToggleHidden,
    onRename,
    onDeleteYoutube,
    onViewComments,
    onRescanComments,
    onRemoveFromApp,
}) {
    const [menuOpen, setMenuOpen] = useState(false);

    if (!video) return null;

    const youtubeUrl = video.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(
            video.youtubeVideoId
        )}`
        : null;

    function runAction(callback) {
        setMenuOpen(false);
        callback?.(video);
    }

    return (
        <article className={`video-card${video.isHidden ? " video-card--hidden" : ""}`}>
            <div className="video-card__thumbnail">
                {youtubeUrl ? (
                    <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${video.title} on YouTube in a new tab`}
                    >
                        <img
                            src={video.thumbnailUrl}
                            alt={`Thumbnail for ${video.title}`}
                            loading="lazy"
                        />
                    </a>
                ) : (
                    <img
                        src={video.thumbnailUrl}
                        alt={`Thumbnail for ${video.title}`}
                        loading="lazy"
                    />
                )}

                {video.isHidden && (
                    <span className="video-card__hidden-badge">
                        Hidden
                    </span>
                )}
            </div>

            <div className="video-card__content">
                <div className="video-card__heading">
                    <h3 className="video-card__title">
                        {video.title || "Untitled video"}
                    </h3>

                    <div className="video-card__menu-container">
                        <button
                            type="button"
                            className="video-card__menu-button"
                            aria-label="Video actions"
                            aria-expanded={menuOpen}
                            onClick={() => setMenuOpen((open) => !open)}
                        >
                            ⋮
                        </button>

                        {menuOpen && (
                            <div className="video-card__menu" role="menu">
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => runAction(onToggleHidden)}
                                >
                                    {video.isHidden ? "Unhide video" : "Hide video"}
                                </button>

                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => runAction(onRename)}
                                >
                                    Rename video
                                </button>

                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => runAction(onRescanComments)}
                                >
                                    Re-scan comments
                                </button>

                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => runAction(onRemoveFromApp)}
                                >
                                    Remove video and comments from app
                                </button>

                                {onDeleteYoutube && (
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="video-card__menu-danger"
                                        onClick={() => runAction(onDeleteYoutube)}
                                    >
                                        Delete video on YouTube
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className="video-card__metadata">
                    <span>
                        Uploaded {formatUploadDate(video.uploadedAt)}
                    </span>
                    <span>{formatCount(video.viewCount)} views</span>
                    <span>{formatCount(video.likeCount)} likes</span>
                </div>

                <div className="video-card__actions">
                    <button
                        type="button"
                        className="video-card__comments-button"
                        onClick={() => onViewComments?.(video)}
                    >
                        View comments
                    </button>

                    {youtubeUrl && (
                        <a
                            className="video-card__youtube-link"
                            href={youtubeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Open on YouTube
                        </a>
                    )}
                </div>
            </div>
        </article>
    );
}

export default VideoCard;
