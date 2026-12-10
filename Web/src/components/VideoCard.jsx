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

function parseUtcDate(value) {
    if (!value) return null;

    const normalized = typeof value === "string" &&
        !/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)
        ? `${value}Z`
        : value;
    const date = new Date(normalized);

    return Number.isNaN(date.getTime()) ? null : date;
}

function formatTimeSince(value) {
    const date = parseUtcDate(value);
    if (!date) return null;

    const elapsedMinutes = Math.max(
        0,
        Math.floor((Date.now() - date.getTime()) / 60000)
    );

    if (elapsedMinutes < 1) return "Just now";
    if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`;

    const elapsedHours = Math.floor(elapsedMinutes / 60);
    if (elapsedHours < 24) return `${elapsedHours}h ago`;

    const elapsedDays = Math.floor(elapsedHours / 24);
    if (elapsedDays < 30) return `${elapsedDays}d ago`;

    const elapsedMonths = Math.floor(elapsedDays / 30);
    if (elapsedMonths < 12) return `${elapsedMonths}mo ago`;

    return `${Math.floor(elapsedDays / 365)}y ago`;
}

function formatAbsoluteDate(value) {
    const date = parseUtcDate(value);
    if (!date) return null;

    return date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
    });
}

function getScanRecency(value) {
    const date = parseUtcDate(value);
    if (!date) return "unknown";

    const age = Math.max(0, Date.now() - date.getTime());
    const threeDays = 3 * 24 * 60 * 60 * 1000;
    const sevenDays = 7 * 24 * 60 * 60 * 1000;

    if (age < threeDays) return "fresh";
    if (age > sevenDays) return "stale";
    return "recent";
}

function formatExactCount(value) {
    return new Intl.NumberFormat(undefined).format(value);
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
    const youtubeUrl = video?.youtubeVideoId
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(
            video.youtubeVideoId
        )}`
        : null;

    const menuItems = useMemo(() => {
        const items = [
            ...(youtubeUrl
                ? [{
                    label: "Open on YouTube",
                    onClick: () => window.open(
                        youtubeUrl,
                        "_blank",
                        "noopener,noreferrer"
                    ),
                }]
                : []),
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
        youtubeUrl,
    ]);

    if (!video) return null;

    const unscannedEstimate = video.commentCount == null
        ? null
        : Math.max(
            0,
            Math.round(video.commentCount) - (video.commentsCollectedCount ?? 0)
        );
    const hasNoComments = video.commentCount === 0;
    const absoluteScanDate = formatAbsoluteDate(video.lastScannedAt);
    const scanRecency = getScanRecency(video.lastScannedAt);

    return (
        <article
            className={[
                "video-card",
                video.isHidden && "video-card--hidden",
                hasNoComments && "video-card--no-comments",
            ].filter(Boolean).join(" ")}
        >
            <button
                type="button"
                className="video-card__thumbnail"
                onClick={() => onViewComments?.(video)}
                aria-label={`View comments for ${video.title || "video"}`}
                disabled={!video.youtubeVideoId}
            >
                <img
                    src={video.thumbnailUrl || undefined}
                    alt=""
                    loading="lazy"
                    decoding="async"
                />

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
            </button>

            <div className="video-card__content">
                <div className="video-card__heading">
                    <h3 className="video-card__title">
                        <button
                            type="button"
                            className="video-card__title-button"
                            onClick={() => onViewComments?.(video)}
                        >
                            {video.title || "Untitled video"}
                        </button>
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

                <section
                    className="video-card__comment-summary"
                    aria-label="Comment moderation summary"
                >
                    <div className="video-card__comment-summary-heading">
                        <h4>Comment moderation</h4>
                        {absoluteScanDate ? (
                            <time
                                className={`video-card__scan video-card__scan--${scanRecency}`}
                                dateTime={parseUtcDate(video.lastScannedAt).toISOString()}
                                title={`Last scanned ${absoluteScanDate}`}
                                aria-label={`Last video scan: ${absoluteScanDate}`}
                            >
                                <span>Last scanned</span>
                                <strong>{formatTimeSince(video.lastScannedAt)}</strong>
                            </time>
                        ) : (
                            <span
                                className="video-card__scan video-card__scan--unknown"
                                title="No per-video scan date is available yet. New scans will record one."
                            >
                                Scan date unavailable
                            </span>
                        )}
                    </div>

                    {hasNoComments ? (
                        <p className="video-card__no-comments">No comments</p>
                    ) : (
                        <div className="video-card__comment-stats">
                            <button
                                type="button"
                                className="video-card__comment-stat video-card__comment-stat--unscanned"
                                onClick={() => onViewComments?.(video, {
                                    collectionStatus: "unscanned",
                                    estimatedCount: unscannedEstimate,
                                })}
                                aria-label={unscannedEstimate == null
                                    ? `Unknown number of comments not yet collected for ${video.title || "video"}`
                                    : `About ${formatExactCount(unscannedEstimate)} comments not yet collected for ${video.title || "video"}`}
                                title="Estimate from YouTube's reported comment total minus comments saved in the app. YouTube's total may be rounded or stale."
                            >
                                <strong>
                                    {unscannedEstimate == null
                                        ? "—"
                                        : `~${formatExactCount(unscannedEstimate)}`}
                                </strong>
                                <span>Unscanned (est.)</span>
                            </button>

                            <button
                                type="button"
                                className="video-card__comment-stat video-card__comment-stat--unreviewed"
                                onClick={() => onViewComments?.(video, { status: "unreviewed" })}
                                aria-label={`${formatExactCount(video.commentsUnreviewedCount)} unreviewed comments for ${video.title || "video"}`}
                            >
                                <strong>{formatExactCount(video.commentsUnreviewedCount)}</strong>
                                <span>Unreviewed</span>
                            </button>

                            <button
                                type="button"
                                className="video-card__comment-stat video-card__comment-stat--flagged"
                                onClick={() => onViewComments?.(video, { status: "flagged" })}
                                aria-label={`${formatExactCount(video.commentsFlaggedCount)} flagged comments for ${video.title || "video"}`}
                            >
                                <strong>{formatExactCount(video.commentsFlaggedCount)}</strong>
                                <span>Flagged</span>
                            </button>
                        </div>
                    )}
                </section>

            </div>
        </article>
    );
}

export default VideoCard;
