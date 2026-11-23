// src/components/VideoCard.jsx
import { useMemo } from "react";
import ContextMenu from "./ContextMenu";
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
    onToggleExcluded,
    onRename,
    onDeleteYoutube,
    onViewComments,
    onRescanComments,
    onRemoveFromApp,
}) {
    const menuItems = useMemo(() => {
        const items = [
            {
                label: video?.isExcluded
                    ? "Include in application management"
                    : "Exclude from application management",
                onClick: () => onToggleExcluded?.(video),
            },
            {
                label: "Rename video",
                onClick: () => onRename?.(video),
            },
            {
                label: "Re-scan comments",
                onClick: () => onRescanComments?.(video),
            },
            {
                label: "Remove video and comments from app",
                onClick: () => onRemoveFromApp?.(video),
                variant: "danger",
            },
        ];

        if (onDeleteYoutube) {
            items.push({
                label: "Delete video on YouTube",
                onClick: () => onDeleteYoutube(video),
                variant: "danger",
            });
        }

        return items;
    }, [
        video,
        onToggleExcluded,
        onRename,
        onRescanComments,
        onRemoveFromApp,
        onDeleteYoutube,
    ]);

    if (!video) return null;

    const youtubeUrl = video.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(
            video.youtubeVideoId
        )}`
        : null;

    return (
        <article
            className={`video-card${video.isHidden ? " video-card--hidden" : ""
                }`}
        >
            <div className="video-card__thumbnail">
                {youtubeUrl ? (
                    <a
                        href={youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${video.title || "video"} on YouTube`}
                    >
                        <img
                            src={video.thumbnailUrl || undefined}
                            alt={`Thumbnail for ${video.title || "video"}`}
                            loading="lazy"
                            decoding="async"
                        />
                    </a>
                ) : null}

                {video.privacyStatus && (
                    <span className="video-card__visibility-badge">
                        {video.privacyStatus}
                    </span>
                )}

                {video.isExcluded && (
                    <span className="video-card__hidden-badge">
                        Excluded
                    </span>
                )}
            </div>

            <div className="video-card__content">
                <div className="video-card__heading">
                    <h3 className="video-card__title">
                        {video.title || "Untitled video"}
                    </h3>

                    <ContextMenu
                        label="Video actions"
                        items={menuItems}
                    />
                </div>

                <div className="video-card__metadata">
                    <span>
                        Uploaded {formatUploadDate(video.uploadedAt)}
                    </span>

                    <span>
                        {formatCount(video.viewCount)} views
                    </span>

                    <span>
                        {formatCount(video.likeCount)} likes
                    </span>

                    <span>
                        {formatCount(video.commentCount)} comments
                    </span>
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
