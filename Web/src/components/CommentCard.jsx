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
    onToggleFlag,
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
        needsReview,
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
                        <a
                            className="comment-card__timestamp"
                            href={
                                comment.videoId && comment.id
                                    ? `https://www.youtube.com/watch?v=${encodeURIComponent(
                                        comment.videoId
                                    )}&lc=${encodeURIComponent(comment.id)}`
                                    : undefined
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(event) => {
                                if (!comment.videoId || !comment.id) {
                                    event.preventDefault();
                                }
                            }}
                            title="Open comment on YouTube"
                        >
                            {new Date(timestamp).toLocaleString()}
                        </a>
                    )}

                    {onToggleFlag && (
                        <button
                            type="button"
                            className={`comment-card__flag-button${needsReview ? " comment-card__flag-button--active" : ""
                                }`}
                            onClick={() => onToggleFlag(comment, !needsReview)}
                            aria-label={
                                needsReview
                                    ? "Remove review flag"
                                    : "Flag comment for review"
                            }
                            aria-pressed={!!needsReview}
                            title={
                                needsReview
                                    ? "Remove review flag"
                                    : "Flag comment for review"
                            }
                        >
                            <span aria-hidden="true">⚑</span>
                            {needsReview ? "Flagged" : "Flag"}
                        </button>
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