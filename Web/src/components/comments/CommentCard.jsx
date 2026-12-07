// src/components/comments/CommentCard.jsx
import { useMemo } from "react";
import { useAuth } from "../../contexts/AuthContext";
import ContextMenu from "../ContextMenu";
import "../../styles/comments/CommentCard.css";

function getInitial(name) {
    return name?.trim()?.charAt(0)?.toUpperCase() || "?";
}

function CommentCard({
    comment,
    isReply = false,
    isContext = false,
    isMatched = false,
    hasReplies = false,
    onToggleReviewed,
    onToggleFlag,
    selected = false,
    onToggleSelected,
    statusDisabled = false,
    onRefresh,
    onFilterByVideo,
    onFilterByAuthor,
    onOpenOnYouTube,
}) {
    const { account } = useAuth();
    const authorName =
        comment.authorName ??
        comment.author_display_name ??
        comment.author_name ??
        "Unknown user";

    const authorHandle =
        comment.authorHandle ??
        comment.author_handle ??
        null;

    const avatarUrl =
        comment.avatarUrl ??
        comment.author_profile_image_url ??
        null;

    const timestamp =
        comment.timestamp ??
        comment.published_at ??
        null;

    const isEdited =
        comment.isEdited ??
        comment.is_edited ??
        false;

    const text =
        comment.text ??
        comment.text_display ??
        comment.text_original ??
        "";

    const likeCount =
        comment.likeCount ??
        comment.like_count ??
        0;

    const needsReview =
        comment.needs_review ??
        comment.needsReview ??
        false;

    const isReviewed =
        comment.is_reviewed ??
        comment.isReviewed ??
        false;
    const reviewerAccountId =
        comment.reviewer_account_id ?? comment.reviewerAccountId;
    const reviewerUsername =
        comment.reviewer_username ?? comment.reviewerUsername;
    const reviewedBy = isReviewed
        ? (reviewerAccountId != null && String(reviewerAccountId) === String(account?.account_id)
            ? "You"
            : reviewerUsername)
        : null;

    const isHidden =
        comment.isHidden ??
        comment.is_hidden ??
        false;

    const videoId =
        comment.videoId ??
        comment.video_id;

    const commentId = comment.id;

    const author = authorHandle || authorName;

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

    const handleFilterByAuthor = () => {
        onFilterByAuthor?.(comment);
    };

    const youtubeUrl =
        videoId && commentId
            ? `https://www.youtube.com/watch?v=${encodeURIComponent(
                videoId
            )}&lc=${encodeURIComponent(commentId)}`
            : undefined;

    return (
        <article
            className={[
                "comment-card",
                isReply ? "comment-card--reply" : "",
                isContext ? "comment-card--context" : "",
                isMatched ? "comment-card--matched" : "",
                isHidden ? "comment-card--hidden" : "",
                selected ? "comment-card--selected" : "",
                hasReplies ? "comment-card--has-replies" : "",
            ]
                .filter(Boolean)
                .join(" ")}
        >
            <div className="comment-card__review-control">
                <input
                    type="checkbox"
                    checked={!!selected}
                    onChange={(event) =>
                        onToggleSelected?.(
                            comment,
                            event.target.checked
                        )
                    }
                    disabled={!onToggleSelected}
                    aria-label={`Select comment by ${author}`}
                    title="Select comment"
                />
            </div>

            <div className="comment-card__avatar">
                {avatarUrl ? (
                    <img
                        src={avatarUrl}
                        alt=""
                        onClick={handleFilterByAuthor}
                        title="Filter by author"
                    />
                ) : (
                    <span
                        aria-hidden="true"
                        onClick={handleFilterByAuthor}
                        title="Filter by author"
                    >
                        {getInitial(authorName)}
                    </span>
                )}
            </div>

            <div className="comment-card__body">
                <header className="comment-card__header">
                    <span
                        className="comment-card__author"
                        onClick={handleFilterByAuthor}
                        title="Filter by author"
                    >
                        {author}
                    </span>

                    {timestamp && (
                        <a
                            className="comment-card__timestamp"
                            href={youtubeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(event) => {
                                if (!youtubeUrl) {
                                    event.preventDefault();
                                }
                            }}
                            title="Open comment on YouTube"
                        >
                            {new Date(timestamp).toLocaleString()}
                        </a>
                    )}

                    {isEdited && (
                        <span className="comment-card__edited">
                            (edited)
                        </span>
                    )}

                    {isContext && (
                        <span className="comment-card__context-label">
                            Context
                        </span>
                    )}

                    {isMatched && (
                        <span className="comment-card__matched-label">
                            Matched
                        </span>
                    )}

                    {onToggleFlag && (
                        <button
                            type="button"
                            className={[
                                "comment-card__flag-button",
                                needsReview
                                    ? "comment-card__flag-button--active"
                                    : "",
                            ]
                                .filter(Boolean)
                                .join(" ")}
                            onClick={() =>
                                onToggleFlag(comment, !needsReview)
                            }
                            disabled={statusDisabled}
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

                    {onToggleReviewed && (
                        <button
                            type="button"
                            className={[
                                "comment-card__flag-button",
                                "comment-card__review-button",
                                isReviewed
                                    ? "comment-card__review-button--active"
                                    : "",
                            ]
                                .filter(Boolean)
                                .join(" ")}
                            onClick={() =>
                                onToggleReviewed(comment, !isReviewed)
                            }
                            disabled={statusDisabled}
                            aria-label={
                                isReviewed
                                    ? "Mark comment as unreviewed"
                                    : "Mark comment as reviewed"
                            }
                            aria-pressed={!!isReviewed}
                            title={
                                isReviewed
                                    ? "Mark as unreviewed"
                                    : "Mark as reviewed"
                            }
                        >
                            <span aria-hidden="true">✓</span>
                            {isReviewed ? "Reviewed" : "Review"}
                        </button>
                    )}
                </header>

                <div className="comment-card__text">
                    {text}
                </div>

                <div className="comment-card__metadata">
                    <span>
                        <span aria-hidden="true">♥</span>{" "}
                        {likeCount} likes
                    </span>
                    {reviewedBy && (
                        <span>Reviewed By: {reviewedBy}</span>
                    )}
                </div>

                <div className="comment-card__statuses">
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
