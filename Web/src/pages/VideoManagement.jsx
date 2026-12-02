// pages/VideoManagement.jsx
import { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import VideoCard from "../components/VideoCard";
import { getVideos, updateVideo } from "../api/videos";
import { bulkFlagComments } from "../api/comments";
import { useWorkspace } from "../contexts/WorkspaceContext";
import "../styles/ManagementPage.css";
import "../styles/ManagementFilters.css";
import { useManagementFilters } from "../hooks/useManagementFilters";
import MultiValueInput from "../components/filters/MultiValueInput";
import FilterToggle from "../components/filters/FilterToggle";
import FlagResultsModal from "../components/modals/FlagResultsModal";

const DEFAULT_FILTERS = {
    title: [],
    titleOperator: "OR",
    titleCaseSensitive: false,
    sort: "newest",
    visibility: "all",
    excluded: "all",
};
const DEFAULT_PAGE_SIZE = 24;

function Videos({ channelId: channelIdProp }) {
    const [searchParams] = useSearchParams();
    const channelId = channelIdProp || searchParams.get("channelId");

    const {
        draftFilters,
        appliedFilters,
        updateFilter,
        applyFilters,
        clearFilters,
        isDirty,
    } = useManagementFilters(DEFAULT_FILTERS);

    const [videos, setVideos] = useState([]);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [pageInput, setPageInput] = useState(String(page));

    const resultsHeadingRef = useRef(null);
    const [flagResultsOpen, setFlagResultsOpen] = useState(false);
    const navigate = useNavigate();
    const { activeWorkspaceId } = useWorkspace();

    useEffect(() => {
        const controller = new AbortController();

        async function fetchVideos() {
            if (!activeWorkspaceId) {
                setVideos([]);
                setTotal(0);
                setTotalPages(0);
                setLoading(false);
                setError(null);
                return;
            }

            setLoading(true);
            setError(null);

            try {
                const result = await getVideos(activeWorkspaceId, {
                    ch: channelId || undefined,
                    q: appliedFilters.title.join(",") || undefined,
                    title_operator: appliedFilters.titleOperator,
                    title_case_sensitive: appliedFilters.titleCaseSensitive,
                    sort: appliedFilters.sort,
                    visibility: appliedFilters.visibility,
                    excluded:
                        appliedFilters.excluded === "all"
                            ? undefined
                            : appliedFilters.excluded === "excluded",
                    page,
                    page_size: pageSize,
                    signal: controller.signal,
                });

                setVideos(result.items);
                setTotal(result.total);
                setTotalPages(result.total_pages);
            } catch (err) {
                if (
                    err.name === "CanceledError" ||
                    err.code === "ERR_CANCELED"
                ) {
                    return;
                }

                setError(
                    err.response?.data?.detail ||
                    "Failed to retrieve videos."
                );
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchVideos();

        return () => controller.abort();
    }, [activeWorkspaceId, channelId, appliedFilters, page, pageSize]);

    useEffect(() => {
        setPageInput(String(page));
    }, [page]);

    function handleFilterChange(name, value) {
        updateFilter(name, value);
    }

    function handleApplyFilters() {
        applyFilters();
        setPage(1);
    }

    function handleClearFilters() {
        clearFilters();
    }

    function changePageSize(event) {
        setPageSize(Number(event.target.value));
        setPage(1);
    }

    const [isBulkFlagging, setIsBulkFlagging] = useState(false);

    const handleFlagResults = async ({ action }) => {
        try {
            setIsBulkFlagging(true);

            const response = await bulkFlagComments({
                workspaceId: activeWorkspaceId,
                scope: "videos",
                flagged: action === "flag",
                filters: appliedFilters,
                channelId,
            });

            notify(
                `${response.updated_count} comments ${action === "flag" ? "flagged" : "unflagged"
                }.`
            );

            setFlagResultsOpen(false);
        } catch (error) {
            console.error("Bulk video comment flag operation failed:", error);
            notify("Unable to update comment flags.");
        } finally {
            setIsBulkFlagging(false);
        }
    };

    function viewComments(video, filters = {}) {
        if (!video?.youtubeVideoId) {
            console.error("Cannot view comments: video ID is missing.", video);
            return;
        }

        const params = new URLSearchParams({
            video_id: video.youtubeVideoId,
        });

        if (filters.status) {
            params.set("status", filters.status);
        }

        if (filters.collectionStatus) {
            params.set("collection_status", filters.collectionStatus);
            if (filters.estimatedCount != null) {
                params.set("unscanned_estimate", String(filters.estimatedCount));
            }
        }

        navigate(`/comments?${params.toString()}`);
    }

    function renameVideo(video) {
        console.log("Rename video:", video);
    }

    async function toggleExcluded(video) {
        try {
            const updatedVideo = await updateVideo(
                video.youtubeVideoId,
                activeWorkspaceId,
                {
                    is_excluded: !video.isExcluded,
                }
            );

            setVideos((current) =>
                current.map((item) =>
                    item.youtubeVideoId === updatedVideo.youtubeVideoId
                        ? updatedVideo
                        : item
                )
            );
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Failed to update video exclusion."
            );
        }
    }

    function rescanComments(video) {
        console.log("Rescan comments:", video);
    }

    function removeVideo(video) {
        console.log("Remove video from application:", video);
    }

    const activeFilterCount = Object.entries(draftFilters).filter(
        ([key, value]) => {
            if (key === "sort" || key.endsWith("Operator")) {
                return false;
            }

            if (Array.isArray(value)) {
                return value.length > 0;
            }

            return (
                value !== "" &&
                value !== "all" &&
                value !== "any" &&
                value !== false &&
                value != null
            );
        }
    ).length;

    function goToPage() {
        const value = Number(pageInput);

        if (Number.isInteger(value) && value >= 1 && value <= totalPages) {
            setPage(value);
        } else {
            setPageInput(String(page));
        }
    }

    return (
        <main className="management-page">
            <header className="management-page__header">
                <div>
                    <h1>Videos</h1>
                    <p>
                        Search and manage videos
                        {channelId ? " from the selected channel." : "."}
                    </p>
                </div>

                <span className="management-page__count">
                    {total.toLocaleString()} videos
                </span>
            </header>

            <section className="management-filters">
                <div className="management-filters__search">
                    <MultiValueInput
                        label="Video title"
                        values={draftFilters.title}
                        onChange={(values) =>
                            handleFilterChange("title", values)
                        }
                        placeholder="Enter a title and press Enter"
                        operator={draftFilters.titleOperator}
                        onOperatorChange={(value) =>
                            handleFilterChange("titleOperator", value)
                        }
                        controls={
                            <FilterToggle
                                active={draftFilters.titleCaseSensitive}
                                onClick={() =>
                                    handleFilterChange(
                                        "titleCaseSensitive",
                                        !draftFilters.titleCaseSensitive
                                    )
                                }
                            >
                                Match case
                            </FilterToggle>
                        }
                    />
                </div>

                <div className="management-filters__grid management-filters__grid--videos">
                    <label className="management-field">
                        <span>Sort by</span>
                        <select
                            value={draftFilters.sort}
                            onChange={(event) =>
                                handleFilterChange("sort", event.target.value)
                            }
                        >
                            <option value="newest">Upload date: newest</option>
                            <option value="oldest">Upload date: oldest</option>
                            <option value="views">Most views</option>
                            <option value="likes">Most likes</option>
                        </select>
                    </label>

                    <label className="management-field">
                        <span>Visibility</span>
                        <select
                            value={draftFilters.visibility}
                            onChange={(event) =>
                                handleFilterChange("visibility", event.target.value)
                            }
                        >
                            <option value="all">All videos</option>
                            <option value="public">Public</option>
                            <option value="unlisted">Unlisted</option>
                            <option value="private">Private</option>
                            <option value="unknown">Unknown</option>
                        </select>
                    </label>

                    <label className="management-field">
                        <span>Application status</span>
                        <select
                            value={draftFilters.excluded}
                            onChange={(event) =>
                                handleFilterChange("excluded", event.target.value)
                            }
                        >
                            <option value="all">All videos</option>
                            <option value="included">Included</option>
                            <option value="excluded">Excluded</option>
                        </select>
                    </label>
                </div>

                <div className="management-filters__footer">
                    <div className="management-filters__status">
                        <span className="management-filters__count">
                            {activeFilterCount} active filters
                        </span>

                        {isDirty && (
                            <span className="management-filters__dirty">
                                Unapplied changes
                            </span>
                        )}
                    </div>

                    <div className="management-filters__actions">
                        <button
                            type="button"
                            className="management-button"
                            onClick={handleClearFilters}
                        >
                            Clear filters
                        </button>

                        <button
                            type="button"
                            className="management-button management-button--primary"
                            onClick={handleApplyFilters}
                            disabled={!isDirty}
                        >
                            Apply filters
                        </button>
                    </div>
                </div>
            </section>

            <section className="management-results" aria-label="Videos">
                <header className="management-results__header">
                    <div className="management-results__summary">
                        <div className="management-results__title">
                            <h2 ref={resultsHeadingRef} className="results-heading">
                                Results
                            </h2>
                            <p>{total.toLocaleString()} videos found</p>
                        </div>

                        <button
                            type="button"
                            className="management-button"
                            onClick={() => setFlagResultsOpen(true)}
                            disabled={total === 0}
                        >
                            Flag all results
                        </button>
                    </div>

                    <div className="management-results__actions">
                        <label className="management-field">
                            <span>Per page</span>
                            <select value={pageSize} onChange={changePageSize}>
                                <option value={12}>12</option>
                                <option value={24}>24</option>
                                <option value={48}>48</option>
                                <option value={100}>100</option>
                            </select>
                        </label>
                    </div>
                </header>

                {loading ? (
                    <div className="management-empty">
                        <p>Loading videos...</p>
                    </div>
                ) : error ? (
                    <div className="management-empty">
                        <h3>Unable to load videos</h3>
                        <p>{error}</p>
                        <button
                            type="button"
                            className="management-button"
                            onClick={() => setPage((current) => current)}
                        >
                            Retry
                        </button>
                    </div>
                ) : videos.length > 0 ? (
                    <>
                        <div className="management-results__list">
                            {videos.map((video) => (
                                <VideoCard
                                    key={video.youtubeVideoId}
                                    video={video}
                                    onToggleExcluded={toggleExcluded}
                                    onRename={renameVideo}
                                    onViewComments={viewComments}
                                    onRescanComments={rescanComments}
                                    onRemoveFromApp={removeVideo}
                                />
                            ))}
                        </div>

                        <nav
                            className="video-pagination"
                            aria-label="Video pages"
                        >
                            <button
                                type="button"
                                className="management-button"
                                disabled={page <= 1}
                                onClick={() =>
                                    setPage((current) => current - 1)
                                }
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
                                    onChange={(event) =>
                                        setPageInput(event.target.value)
                                    }
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") {
                                            event.preventDefault();
                                            goToPage();
                                        }
                                    }}
                                    onBlur={goToPage}
                                />{" "}
                                of {totalPages}
                            </span>

                            <button
                                type="button"
                                className="management-button"
                                disabled={page >= totalPages}
                                onClick={() =>
                                    setPage((current) => current + 1)
                                }
                            >
                                Next
                            </button>
                        </nav>
                    </>
                ) : (
                    <div className="management-empty">
                        <h3>No videos found</h3>
                        <p>Try changing your search or filters.</p>
                        <button
                            type="button"
                            className="management-button"
                            onClick={handleClearFilters}
                        >
                            Reset filters
                        </button>
                    </div>
                )}
            </section>

            <FlagResultsModal
                open={flagResultsOpen}
                scope="videos"
                isSubmitting={isBulkFlagging}
                onConfirm={handleFlagResults}
                onClose={() => setFlagResultsOpen(false)}
            />
        </main>
    );
}

export default Videos;
