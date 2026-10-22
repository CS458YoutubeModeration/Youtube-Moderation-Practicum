// main querying page for comments
// should have a maximally functional search bar with all the needed filters and options


import { useMemo, useState } from "react";
import CommentCard from "../components/CommentCard";
import '../styles/Comments.css';
import '../styles/ManagementPage.css';

// Temporary data until the FastAPI endpoint is available.
// publishedAt and lastCollectedAt are ISO timestamps for filtering.
// timestamp is the human-readable label displayed by CommentCard.
const MOCK_COMMENTS = [
    {
        id: "c001",
        authorName: "Alex Morgan",
        authorHandle: "@alexmorgan",
        avatarUrl: null,
        timestamp: "12 minutes ago",
        publishedAt: "2026-10-09T18:20:00Z",
        isEdited: false,
        text: "This is a really useful explanation. The example at the end made the concept much easier to understand.",
        likeCount: 142,
        markedForReview: false,
        isHidden: false,
        lastCollectedAt: "2026-10-09T18:30:00Z",
    },
    {
        id: "c002",
        authorName: "Tech Reviewer",
        authorHandle: "@techreviewer",
        avatarUrl: null,
        timestamp: "45 minutes ago",
        publishedAt: "2026-10-09T17:47:00Z",
        isEdited: true,
        text: "I disagree with this part of the video. The documentation actually states something different.",
        likeCount: 38,
        markedForReview: true,
        isHidden: false,
        lastCollectedAt: "2026-10-09T18:25:00Z",
    },
    {
        id: "c003",
        authorName: "Alex Morgan",
        authorHandle: "@alexmorgan",
        avatarUrl: null,
        timestamp: "3 hours ago",
        publishedAt: "2026-10-09T15:30:00Z",
        isEdited: false,
        text: "Does anyone have a link to the source code mentioned here?",
        likeCount: 7,
        markedForReview: false,
        isHidden: false,
        lastCollectedAt: "2026-10-09T18:00:00Z",
    },
    {
        id: "c004",
        authorName: "Example Account",
        authorHandle: "@exampleaccount",
        avatarUrl: null,
        timestamp: "Yesterday",
        publishedAt: "2026-10-08T14:00:00Z",
        isEdited: false,
        text: "Repeated promotional comment. Please check the account's other comments.",
        likeCount: 2,
        markedForReview: true,
        isHidden: true,
        lastCollectedAt: "2026-10-09T16:10:00Z",
    },
    {
        id: "c005",
        authorName: "Jordan Lee",
        authorHandle: "@jordanlee",
        avatarUrl: null,
        timestamp: "3 days ago",
        publishedAt: "2026-10-06T12:00:00Z",
        isEdited: false,
        text: "I came back to this video after trying the method. It works exactly as described.",
        likeCount: 96,
        markedForReview: false,
        isHidden: false,
        lastCollectedAt: "2026-10-09T18:15:00Z",
    },
    {
        id: "c006",
        authorName: "Sam",
        authorHandle: "@sam_codes",
        avatarUrl: null,
        timestamp: "2 weeks ago",
        publishedAt: "2026-09-25T10:00:00Z",
        isEdited: true,
        text: "Could you explain why this approach is better than using a separate service?",
        likeCount: 19,
        markedForReview: false,
        isHidden: false,
        lastCollectedAt: "2026-10-08T09:00:00Z",
    },
];

const DEFAULT_FILTERS = {
    text: "",
    handle: "",
    exactHandle: false,
    sort: "newest",
    status: "all",
    dateRange: "any",
    minLikes: "",
    maxLikes: "",
    edited: "all",
    visibility: "all",
    collectedWithin: "any",
};

function formatRelativeTime(value) {
    if (!value) return "Unknown";

    const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
    const minutes = Math.floor(elapsed / 60000);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;

    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} days ago`;

    return new Date(value).toLocaleDateString();
}

function Comments() {
    const [comments, setComments] = useState(MOCK_COMMENTS);
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [advancedOpen, setAdvancedOpen] = useState(true);
    const [showHidden, setShowHidden] = useState(true);

    function updateFilter(name, value) {
        setFilters((current) => ({
            ...current,
            [name]: value,
        }));
    }

    function clearFilters() {
        setFilters({ ...DEFAULT_FILTERS });
        setShowHidden(true);
    }

    function updateComment(id, changes) {
        setComments((current) =>
            current.map((comment) =>
                comment.id === id
                    ? { ...comment, ...changes }
                    : comment
            )
        );
    }

    const filteredComments = useMemo(() => {
        const now = Date.now();

        const dateCutoffs = {
            day: 1,
            week: 7,
            month: 30,
            year: 365,
        };

        return comments
            .filter((comment) => {
                const textQuery = filters.text.trim().toLowerCase();
                const commentText = (comment.text || "").toLowerCase();

                if (textQuery && filters.exactText) {
                    // Reserved for future exact-phrase support.
                }

                if (textQuery && !commentText.includes(textQuery)) {
                    return false;
                }

                const queryHandle = filters.handle
                    .trim()
                    .replace(/^@/, "")
                    .toLowerCase();

                const commentHandle = (comment.authorHandle || "")
                    .replace(/^@/, "")
                    .toLowerCase();

                if (queryHandle) {
                    const matchesHandle = filters.exactHandle
                        ? commentHandle === queryHandle
                        : commentHandle.includes(queryHandle);

                    if (!matchesHandle) return false;
                }

                if (filters.status === "review" && !comment.markedForReview) {
                    return false;
                }

                if (filters.status === "unreviewed" && comment.markedForReview) {
                    return false;
                }

                if (filters.visibility === "hidden" && !comment.isHidden) {
                    return false;
                }

                if (filters.visibility === "visible" && comment.isHidden) {
                    return false;
                }

                if (filters.edited === "edited" && !comment.isEdited) {
                    return false;
                }

                if (filters.edited === "unedited" && comment.isEdited) {
                    return false;
                }

                if (!showHidden && comment.isHidden) {
                    return false;
                }

                const likes = Number(comment.likeCount ?? 0);

                if (
                    filters.minLikes !== "" &&
                    likes < Number(filters.minLikes)
                ) {
                    return false;
                }

                if (
                    filters.maxLikes !== "" &&
                    likes > Number(filters.maxLikes)
                ) {
                    return false;
                }

                if (filters.dateRange !== "any") {
                    const days = dateCutoffs[filters.dateRange];
                    const published = new Date(comment.publishedAt).getTime();

                    if (!Number.isFinite(published)) return false;
                    if (published < now - days * 86400000) return false;
                }

                if (filters.collectedWithin !== "any") {
                    const days = dateCutoffs[filters.collectedWithin];
                    const collected = new Date(comment.lastCollectedAt).getTime();

                    if (!Number.isFinite(collected)) return false;
                    if (collected < now - days * 86400000) return false;
                }

                return true;
            })
            .sort((a, b) => {
                switch (filters.sort) {
                    case "oldest":
                        return new Date(a.publishedAt) - new Date(b.publishedAt);

                    case "mostLiked":
                        return (b.likeCount ?? 0) - (a.likeCount ?? 0);

                    case "leastLiked":
                        return (a.likeCount ?? 0) - (b.likeCount ?? 0);

                    case "recentlyCollected":
                        return new Date(b.lastCollectedAt) - new Date(a.lastCollectedAt);

                    case "newest":
                    default:
                        return new Date(b.publishedAt) - new Date(a.publishedAt);
                }
            });
    }, [comments, filters, showHidden]);

    const activeFilterCount = [
        filters.text,
        filters.handle,
        filters.status !== "all",
        filters.visibility !== "all",
        filters.dateRange !== "any",
        filters.minLikes !== "",
        filters.maxLikes !== "",
        filters.edited !== "all",
        filters.collectedWithin !== "any",
        filters.exactHandle,
    ].filter(Boolean).length;

    return (
        <main className="comments-page">
            <header className="comments-page__header">
                <div>
                    <h1>Comment Search</h1>
                    <p>
                        Search, filter, and review collected YouTube comments.
                    </p>
                </div>
            </header>

            <section className="comments-search">
                <div className="comments-search__primary">
                    <label
                        className="comments-search__field comments-search__text-field"
                        htmlFor="comment-search-text"
                    >
                        <span>Comment text</span>
                        <input
                            id="comment-search-text"
                            type="search"
                            placeholder="Search words or phrases..."
                            value={filters.text}
                            onChange={(event) =>
                                updateFilter("text", event.target.value)
                            }
                        />
                    </label>

                    <label
                        className="comments-search__field"
                        htmlFor="comment-search-handle"
                    >
                        <span>Author handle</span>
                        <input
                            id="comment-search-handle"
                            type="text"
                            placeholder="@username"
                            value={filters.handle}
                            onChange={(event) =>
                                updateFilter("handle", event.target.value)
                            }
                        />
                    </label>
                </div>

                <div className="comments-search__quick-filters">
                    <label className="comments-search__field">
                        <span>Sort by</span>
                        <select
                            value={filters.sort}
                            onChange={(event) =>
                                updateFilter("sort", event.target.value)
                            }
                        >
                            <option value="newest">Newest first</option>
                            <option value="oldest">Oldest first</option>
                            <option value="mostLiked">Most likes</option>
                            <option value="leastLiked">Fewest likes</option>
                            <option value="recentlyCollected">
                                Recently collected
                            </option>
                        </select>
                    </label>

                    <label className="comments-search__field">
                        <span>Moderation status</span>
                        <select
                            value={filters.status}
                            onChange={(event) =>
                                updateFilter("status", event.target.value)
                            }
                        >
                            <option value="all">All review states</option>
                            <option value="review">Marked for review</option>
                            <option value="unreviewed">Not marked for review</option>
                        </select>
                    </label>

                    <label className="comments-search__field">
                        <span>Posted within</span>
                        <select
                            value={filters.dateRange}
                            onChange={(event) =>
                                updateFilter("dateRange", event.target.value)
                            }
                        >
                            <option value="any">Any time</option>
                            <option value="day">Last 24 hours</option>
                            <option value="week">Last 7 days</option>
                            <option value="month">Last 30 days</option>
                            <option value="year">Last 365 days</option>
                        </select>
                    </label>
                </div>

                <button
                    type="button"
                    className="comments-search__advanced-toggle"
                    aria-expanded={advancedOpen}
                    onClick={() => setAdvancedOpen((open) => !open)}
                >
                    {advancedOpen ? "Hide advanced filters" : "Show advanced filters"}
                    <span aria-hidden="true">
                        {advancedOpen ? "−" : "+"}
                    </span>
                </button>

                {advancedOpen && (
                    <div className="comments-search__advanced">
                        <label className="comments-search__field">
                            <span>Minimum likes</span>
                            <input
                                type="number"
                                min="0"
                                placeholder="0"
                                value={filters.minLikes}
                                onChange={(event) =>
                                    updateFilter("minLikes", event.target.value)
                                }
                            />
                        </label>

                        <label className="comments-search__field">
                            <span>Maximum likes</span>
                            <input
                                type="number"
                                min="0"
                                placeholder="No limit"
                                value={filters.maxLikes}
                                onChange={(event) =>
                                    updateFilter("maxLikes", event.target.value)
                                }
                            />
                        </label>

                        <label className="comments-search__field">
                            <span>Edited status</span>
                            <select
                                value={filters.edited}
                                onChange={(event) =>
                                    updateFilter("edited", event.target.value)
                                }
                            >
                                <option value="all">All comments</option>
                                <option value="edited">Edited only</option>
                                <option value="unedited">Unedited only</option>
                            </select>
                        </label>

                        <label className="comments-search__field">
                            <span>Visibility</span>
                            <select
                                value={filters.visibility}
                                onChange={(event) =>
                                    updateFilter("visibility", event.target.value)
                                }
                            >
                                <option value="all">All visibility states</option>
                                <option value="visible">Visible only</option>
                                <option value="hidden">Hidden only</option>
                            </select>
                        </label>

                        <label className="comments-search__field">
                            <span>Collected within</span>
                            <select
                                value={filters.collectedWithin}
                                onChange={(event) =>
                                    updateFilter(
                                        "collectedWithin",
                                        event.target.value
                                    )
                                }
                            >
                                <option value="any">Any time</option>
                                <option value="day">Last 24 hours</option>
                                <option value="week">Last 7 days</option>
                                <option value="month">Last 30 days</option>
                                <option value="year">Last 365 days</option>
                            </select>
                        </label>

                        <label className="comments-search__checkbox">
                            <input
                                type="checkbox"
                                checked={filters.exactHandle}
                                onChange={(event) =>
                                    updateFilter(
                                        "exactHandle",
                                        event.target.checked
                                    )
                                }
                            />
                            Match exact handle
                        </label>

                        <label className="comments-search__checkbox">
                            <input
                                type="checkbox"
                                checked={showHidden}
                                onChange={(event) =>
                                    setShowHidden(event.target.checked)
                                }
                            />
                            Include hidden comments
                        </label>
                    </div>
                )}

                <div className="comments-search__footer">
                    <span>
                        {activeFilterCount} active{" "}
                        {activeFilterCount === 1 ? "filter" : "filters"}
                    </span>

                    <button
                        type="button"
                        className="comments-search__clear"
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                </div>
            </section>

            <section className="comments-results">
                <header className="comments-results__header">
                    <div>
                        <h2>Results</h2>
                        <p>
                            {filteredComments.length}{" "}
                            {filteredComments.length === 1
                                ? "comment"
                                : "comments"}{" "}
                            found
                        </p>
                    </div>
                </header>

                {filteredComments.length > 0 ? (
                    <div className="comments-results__list">
                        {filteredComments.map((comment) => (
                            <CommentCard
                                key={comment.id}
                                comment={{
                                    ...comment,
                                    lastCollectedAt: formatRelativeTime(
                                        comment.lastCollectedAt
                                    ),
                                }}
                                onMarkForReview={(selected) =>
                                    updateComment(selected.id, {
                                        markedForReview: !selected.markedForReview,
                                    })
                                }
                                onToggleHidden={(selected) =>
                                    updateComment(selected.id, {
                                        isHidden: !selected.isHidden,
                                    })
                                }
                            />
                        ))}
                    </div>
                ) : (
                    <div className="comments-results__empty">
                        <h3>No comments found</h3>
                        <p>
                            Try changing your search terms or removing some
                            filters.
                        </p>
                        <button type="button" onClick={clearFilters}>
                            Clear all filters
                        </button>
                    </div>
                )}
            </section>
        </main>
    );
}

export default Comments;