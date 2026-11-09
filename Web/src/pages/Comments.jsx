// src/pages/Comments.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useNotification } from "../hooks/useNotification";

import CommentList from "../components/comments/CommentList";
import "../styles/ManagementPage.css";


import {
    getComments,
    getComment,
    getCommentReplies,
    markCommentReviewed,
    flagComment,
} from "../api/comments";

const DEFAULT_FILTERS = {
    channel_id: "",
    video_id: "",
    author_channel_id: "",
    text: "",
    handle: "",
    exactHandle: false,
    sort: "newest",
    status: "all",
    dateRange: "any",
    minLikes: "",
    maxLikes: "",
    showReplies: false,
    showParents: false,
    // showAllContext: false,
    edited: "all",
    visibility: "all",
    collectedWithin: "any",
};

function getInitialFilters(searchParams) {
    return {
        ...DEFAULT_FILTERS,
        channel_id: searchParams.get("channel_id") ?? "",
        video_id: searchParams.get("video_id") ?? "",
        author_channel_id:
            searchParams.get("author_channel_id") ?? "",
        text: searchParams.get("text") ?? "",
        handle: searchParams.get("handle") ?? "",
        exactHandle: searchParams.get("exact_handle") === "true",
        sort: searchParams.get("sort") ?? "newest",
        status: searchParams.get("status") ?? "all",
        dateRange: searchParams.get("date_range") ?? "any",
        minLikes: searchParams.get("min_likes") ?? "",
        maxLikes: searchParams.get("max_likes") ?? "",
        showReplies: searchParams.get("show_replies") === "true",
        showParents: searchParams.get("show_parents") === "true",
        //showAllContext:
        //    searchParams.get("show_all_context") === "true",
        edited: searchParams.get("edited") ?? "all",
        visibility: searchParams.get("visibility") ?? "all",
        collectedWithin:
            searchParams.get("collected_within") ?? "any",
    };
}

function Comments() {
    const { notify } = useNotification();
    const [searchParams, setSearchParams] = useSearchParams();

    const [filters, setFilters] = useState(() =>
        getInitialFilters(searchParams)
    );

    const [advancedOpen, setAdvancedOpen] = useState(false);

    const [pageSize, setPageSize] = useState(24);
    const [page, setPage] = useState(1);

    const [result, setResult] = useState({
        items: [],
        total: 0,
        page: 1,
        page_size: 24,
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const resultsHeadingRef = useRef(null);

    const updateFilter = useCallback((name, value) => {
        setFilters((current) => ({
            ...current,
            [name]: value,
        }));

        setPage(1);
    }, []);

    const handleContextFilterChange = useCallback(
        (name, checked) => {
            setFilters((current) => {
                const updated = {
                    ...current,
                    [name]: checked,
                };

                //if (name === "showAllContext" && checked) {
                //    updated.showReplies = true;
                //    updated.showParents = true;
                //}

                return updated;
            });

            setPage(1);
        },
        []
    );

    const scrollToResults = () => {
        resultsHeadingRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    };

    const clearFilters = useCallback(() => {
        setFilters({ ...DEFAULT_FILTERS });
        setPage(1);
        setSearchParams({});
    }, [setSearchParams]);

    // Fetch matching comments and their requested context.
    useEffect(() => {
        const params = {
            page,
            page_size: pageSize,

            channel_id: filters.channel_id,
            video_id: filters.video_id,
            author_channel_id: filters.author_channel_id,

            text: filters.text,
            handle: filters.handle,
            exact_handle: filters.exactHandle,

            sort: filters.sort,
            status: filters.status,

            date_range: filters.dateRange,
            min_likes: filters.minLikes,
            max_likes: filters.maxLikes,

            edited: filters.edited,
            visibility: filters.visibility,
            collected_within: filters.collectedWithin,

            // Always send all three booleans.
            show_replies: filters.showReplies,
            show_parents: filters.showParents,
            // show_all_context: filters.showAllContext,
        };

        for (const [key, value] of Object.entries(params)) {
            if (
                value === "" ||
                value === "all" ||
                value === "any" ||
                value == null
            ) {
                delete params[key];
            }
        }

        let cancelled = false;

        async function fetchComments() {
            setLoading(true);
            setError(null);

            try {
                const data = await getComments(params);

                if (!cancelled) {
                    setResult({
                        ...data,
                        items: data.items ?? [],
                        total: data.total ?? 0,
                        page: data.page ?? page,
                        page_size: data.page_size ?? pageSize,
                    });
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.response?.data?.detail ??
                        err.message ??
                        "Failed to load comments."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        fetchComments();

        return () => {
            cancelled = true;
        };
    }, [filters, page, pageSize]);

    // Keep shareable URL parameters synchronized with filters.
    useEffect(() => {
        const params = new URLSearchParams();

        const stringFilters = [
            "channel_id",
            "video_id",
            "author_channel_id",
            "text",
            "handle",
            "sort",
            "status",
            "dateRange",
            "minLikes",
            "maxLikes",
            "edited",
            "visibility",
            "collectedWithin",
        ];

        const urlNames = {
            dateRange: "date_range",
            minLikes: "min_likes",
            maxLikes: "max_likes",
            collectedWithin: "collected_within",
        };

        for (const key of stringFilters) {
            const value = filters[key];

            if (
                value !== "" &&
                value !== "all" &&
                value !== "any" &&
                value != null
            ) {
                params.set(urlNames[key] ?? key, value);
            }
        }

        if (filters.exactHandle) {
            params.set("exact_handle", "true");
        }

        if (filters.showReplies) {
            params.set("show_replies", "true");
        }

        if (filters.showParents) {
            params.set("show_parents", "true");
        }

        //if (filters.showAllContext) {
        //    params.set("show_all_context", "true");
        //}

        setSearchParams(params, { replace: true });
    }, [filters, setSearchParams]);

    const totalPages = Math.max(
        1,
        Math.ceil(result.total / pageSize)
    );

    // Update a comment in the current flat result set.
    const updateResultComment = useCallback(
        (updatedComment) => {
            setResult((previous) => ({
                ...previous,
                items: previous.items.map((item) =>
                    item.id === updatedComment.id
                        ? {
                            ...item,
                            ...updatedComment,
                            is_matched: item.is_matched,
                            is_context: item.is_context,
                        }
                        : item
                ),
            }));
        },
        []
    );

    const handleToggleReviewed = async (comment, reviewed) => {
        try {
            const updatedComment = await markCommentReviewed(
                comment.id,
                reviewed
            );

            notify(
                `Comment ${reviewed
                    ? "marked as reviewed"
                    : "marked as unreviewed"}.`,
                "success",
                2000
            );

            updateResultComment(updatedComment);
            return updatedComment;
        } catch (err) {
            console.error(
                "Failed to update comment review status:",
                err
            );

            setError("Failed to update comment review status.");
            throw err;
        }
    };

    const handleToggleFlag = async (comment, flagged) => {
        try {
            const updatedComment = await flagComment(
                comment.id,
                flagged
            );

            updateResultComment(updatedComment);
            return updatedComment;
        } catch (err) {
            console.error(
                "Failed to update comment flag:",
                err
            );

            setError("Failed to update comment flag.");
            throw err;
        }
    };

    const handleRefreshComment = useCallback(async (comment) => {
        try {
            const updated = await getComment(comment.id);

            notify(
                "Comment refreshed successfully.",
                "success",
                2000
            );

            updateResultComment(updated);
            return updated;
        } catch (err) {
            setError(
                err.response?.data?.detail ??
                err.message ??
                "Failed to refresh comment."
            );
        }
    }, [notify, updateResultComment]);


    const handleLoadReplies = useCallback(
        async (comment, pagination) => {
            return getCommentReplies(comment.id, {
                page: pagination.page,
                pageSize: pagination.page_size,
                excludeIds: pagination.exclude_ids ?? [],
            });
        },
        []
    );


    const handleFilterByVideo = useCallback(
        (comment) => {
            const videoId = comment.video_id ?? comment.videoId;

            if (videoId) {
                updateFilter("video_id", videoId);
            }
        },
        [updateFilter]
    );

    const handleFilterByAuthor = useCallback(
        (comment) => {
            const authorChannelId =
                comment.author_channel_id ??
                comment.authorChannelId;

            if (authorChannelId) {
                updateFilter(
                    "author_channel_id",
                    authorChannelId
                );
            }
        },
        [updateFilter]
    );

    const handleOpenOnYouTube = useCallback((comment) => {
        const videoId = comment.video_id ?? comment.videoId;

        if (!videoId || !comment.id) {
            return;
        }

        const url = new URL("https://www.youtube.com/watch");

        url.searchParams.set("v", videoId);
        url.searchParams.set("lc", comment.id);

        window.open(
            url.toString(),
            "_blank",
            "noopener,noreferrer"
        );
    }, []);

    const activeFilterCount = Object.entries(filters).filter(
        ([key, value]) =>
            key !== "sort" &&
            value !== "" &&
            value !== "all" &&
            value !== "any" &&
            value !== false
    ).length;

    const [pageInput, setPageInput] = useState(String(page));

        useEffect(() => {
             setPageInput(String(page)); 
        }, [page]);

    return (
        <main className="management-page">
            <header className="management-page__header">
                <div>
                    <h1>Comment Search</h1>
                    <p>
                        Search, filter, and review collected YouTube comments.
                    </p>
                </div>
            </header>

            <section className="management-filters">
                <div className="management-filters__primary">
                    <label className="management-field">
                        <span>Comment text</span>
                        <input
                            type="search"
                            placeholder="Search words or phrases..."
                            value={filters.text}
                            onChange={(event) =>
                                updateFilter("text", event.target.value)
                            }
                        />
                    </label>

                    <label className="management-field">
                        <span>Author handle</span>
                        <input
                            type="text"
                            placeholder="@username"
                            value={filters.handle}
                            onChange={(event) =>
                                updateFilter("handle", event.target.value)
                            }
                        />
                    </label>
                </div>

                <div className="management-filters__controls">
                    <label className="management-field">
                        <span>Channel ID</span>
                        <input
                            type="text"
                            placeholder="All channels"
                            value={filters.channel_id}
                            onChange={(event) =>
                                updateFilter("channel_id", event.target.value)
                            }
                        />
                    </label>

                    <label className="management-field">
                        <span>Video ID</span>
                        <input
                            type="text"
                            placeholder="All videos"
                            value={filters.video_id}
                            onChange={(event) =>
                                updateFilter("video_id", event.target.value)
                            }
                        />
                    </label>

                    <label className="management-field">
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

                    <label className="management-field">
                        <span>Review status</span>
                        <select
                            value={filters.status}
                            onChange={(event) =>
                                updateFilter("status", event.target.value)
                            }
                        >
                            <option value="all">All comments</option>
                            <option value="review">Reviewed</option>
                            <option value="unreviewed">Unreviewed</option>
                        </select>
                    </label>
                </div>

                <div className="management-filters__context-options">
                    <label className="management-field__checkbox">
                        <input
                            type="checkbox"
                            checked={filters.showReplies}
                            onChange={(event) =>
                                handleContextFilterChange(
                                    "showReplies",
                                    event.target.checked
                                )
                            }
                        />
                        Show replies
                    </label>

                    <label className="management-field__checkbox">
                        <input
                            type="checkbox"
                            checked={filters.showParents}
                            onChange={(event) =>
                                handleContextFilterChange(
                                    "showParents",
                                    event.target.checked
                                )
                            }
                        />
                        Show parents
                    </label>
                </div>

                <button
                    type="button"
                    className="management-filters__toggle"
                    onClick={() =>
                        setAdvancedOpen((open) => !open)
                    }
                    aria-expanded={advancedOpen}
                >
                    {advancedOpen
                        ? "Hide advanced filters"
                        : "Show advanced filters"}
                    <span>{advancedOpen ? "−" : "+"}</span>
                </button>

                {advancedOpen && (
                    <div className="management-filters__advanced">
                        <label className="management-field">
                            <span>Minimum likes</span>
                            <input
                                type="number"
                                min="0"
                                value={filters.minLikes}
                                onChange={(event) =>
                                    updateFilter("minLikes", event.target.value)
                                }
                            />
                        </label>

                        <label className="management-field">
                            <span>Maximum likes</span>
                            <input
                                type="number"
                                min="0"
                                value={filters.maxLikes}
                                onChange={(event) =>
                                    updateFilter("maxLikes", event.target.value)
                                }
                            />
                        </label>

                        <label className="management-field">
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

                        <label className="management-field">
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

                        <label className="management-field">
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

                        <label className="management-field">
                            <span>Visibility</span>
                            <select
                                value={filters.visibility}
                                onChange={(event) =>
                                    updateFilter("visibility", event.target.value)
                                }
                            >
                                <option value="all">All comments</option>
                                <option value="visible">Visible only</option>
                                <option value="hidden">Hidden only</option>
                            </select>
                        </label>

                        <label className="management-field__checkbox">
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
                    </div>
                )}

                <div className="management-filters__footer">
                    <span>
                        {activeFilterCount} active filters
                    </span>

                    <button
                        type="button"
                        className="management-button"
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                </div>
            </section>

            <section className="management-results">
                <header className="management-results__header">
                    <div>
                        <h2 ref={resultsHeadingRef}>Results</h2>
                        <p>
                            {result.total} comments found
                        </p>
                    </div>

                    <label className="management-field management-results__page-size">
                        <span>Per page</span>
                        <select
                            value={pageSize}
                            onChange={(event) => {
                                setPageSize(Number(event.target.value));
                                setPage(1);
                            }}
                        >
                            <option value={12}>12</option>
                            <option value={24}>24</option>
                            <option value={48}>48</option>
                            <option value={100}>100</option>
                        </select>
                    </label>
                </header>

                {loading ? (
                    <div className="management-empty">
                        <p>Loading comments...</p>
                    </div>
                ) : error ? (
                    <div className="management-empty">
                        <h3>Unable to load comments</h3>
                        <p>{error}</p>
                    </div>
                ) : result.items.length > 0 ? (
                    <>
                        <CommentList
                            comments={result.items}
                            onToggleReviewed={handleToggleReviewed}
                            onToggleFlag={handleToggleFlag}
                            onRefresh={handleRefreshComment}
                            onFilterByVideo={handleFilterByVideo}
                            onFilterByAuthor={handleFilterByAuthor}
                            onOpenOnYouTube={handleOpenOnYouTube}
                            onLoadReplies={handleLoadReplies}
                        />

                        <div className="management-pagination">
                            <button
                                type="button"
                                className="management-button"
                                disabled={page <= 1}
                                onClick={() => {
                                    setPage((current) => current - 1);
                                    scrollToResults();
                                }}
                            >
                                Previous
                            </button>
                            
                            <span>
                                Page{" "}
                                <input
                                    type="number"
                                    className="management-page-input"
                                    min={1}
                                    max={totalPages}
                                    value={pageInput}
                                    onChange={(event) => { setPageInput(event.target.value); }}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            event.preventDefault();

                                            const value = Number(pageInput);

                                            if (value >= 1 && value <= totalPages) {
                                                setPage(value);
                                            } else {
                                                setPageInput(String(page));
                                            }
                                        }
                                    }}
                                />{" "}
                                of {totalPages}
                            </span>
                            <button
                                type="button"
                                className="management-button"
                                disabled={page >= totalPages}
                                onClick={() => {
                                    setPage((current) => current + 1);
                                    scrollToResults();
                                }}
                            >
                                Next
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="management-empty">
                        <h3>No comments found</h3>
                        <p>
                            Try changing your search terms or removing filters.
                        </p>
                        <button
                            type="button"
                            onClick={clearFilters}
                        >
                            Clear all filters
                        </button>
                    </div>
                )}
            </section>
        </main>
    );
}

export default Comments;