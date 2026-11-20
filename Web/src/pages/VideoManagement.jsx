// pages/VideoManagement.jsx
import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import VideoCard from "../components/VideoCard";
import { getVideos, updateVideo } from "../api/videos";
import { useWorkspace } from "../contexts/WorkspaceContext";
import "../styles/ManagementPage.css";

const DEFAULT_FILTERS = {
    title: "",
    sort: "newest",
    visibility: "all",
    excluded: "all",
};

const DEFAULT_PAGE_SIZE = 24;

function Videos({ channelId }) {
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [videos, setVideos] = useState([]);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(0);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const resultsHeadingRef = useRef(null);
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
                    q: filters.title.trim() || undefined,
                    sort: filters.sort,
                    visibility: filters.visibility,
                    excluded:
                        filters.excluded === "all"
                            ? undefined
                            : filters.excluded === "excluded",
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

        const timeout = setTimeout(fetchVideos, 300);

        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [activeWorkspaceId, channelId, filters, page, pageSize]);

    const scrollToResults = () => {
        resultsHeadingRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    };

    function updateFilter(name, value) {
        setFilters(current => ({
            ...current,
            [name]: value,
        }));

        setPage(1);
    }

    function clearFilters() {
        setFilters({ ...DEFAULT_FILTERS });
        setPage(1);
    }

    function changePageSize(event) {
        setPageSize(Number(event.target.value));
        setPage(1);
    }

    function viewComments(video) {
        if (!video?.youtubeVideoId) {
            console.error("Cannot view comments: video ID is missing.", video);
            return;
        }

        const params = new URLSearchParams({
            video_id: video.youtubeVideoId,
        });

        navigate(`/comments?${params.toString()}`);
    }

    function renameVideo(video) {
        // Implement as an application-level title override.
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
    const [pageInput, setPageInput] = useState(String(page));
    useEffect(() => {
        setPageInput(String(page));
    }, [page]);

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

            <section
                className="management-filters"
                aria-label="Video filters"
            >
                <div className="management-filters__primary management-filters__primary--single">
                    <label className="management-field">
                        <span>Search by title</span>
                        <input
                            type="search"
                            placeholder="Enter a video title..."
                            value={filters.title}
                            onChange={event =>
                                updateFilter("title", event.target.value)
                            }
                        />
                    </label>
                </div>

                <div className="management-filters__controls">
                    <label className="management-field">
                        <span>Sort by</span>
                        <select
                            value={filters.sort}
                            onChange={event =>
                                updateFilter("sort", event.target.value)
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
                            value={filters.visibility}
                            onChange={event =>
                                updateFilter("visibility", event.target.value)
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
                            value={filters.excluded}
                            onChange={event =>
                                updateFilter("excluded", event.target.value)
                            }
                        >
                            <option value="all">All videos</option>
                            <option value="included">Included</option>
                            <option value="excluded">Excluded</option>
                        </select>
                    </label>

                    <button
                        type="button"
                        className="management-button management-button--filter"
                        onClick={clearFilters}
                    >
                        Reset filters
                    </button>
                </div>
            </section>

            <section
                className="management-results"
                aria-label="Videos"
            >
                <header className="management-results__header">
                    <div>
                        <h2 ref={resultsHeadingRef} className="results-heading">
                            Results
                        </h2>
                        <p>
                            {total.toLocaleString()} videos found
                        </p>
                    </div>

                    <label className="management-field">
                        <span>Per page</span>
                        <select
                            value={pageSize}
                            onChange={changePageSize}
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
                        <p>Loading videos...</p>
                    </div>
                ) : error ? (
                    <div className="management-empty">
                        <h3>Unable to load videos</h3>
                        <p>{error}</p>
                        <button
                            type="button"
                            className="management-button"
                            onClick={() => setPage(current => current)}
                        >
                            Retry
                        </button>
                    </div>
                ) : videos.length > 0 ? (
                    <>
                        <div className="management-results__list">
                            {videos.map(video => (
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

                        <nav className="video-pagination" aria-label="Video pages">
                            <button
                                type="button"
                                className="management-button"
                                disabled={page <= 1}
                                onClick={() => {
                                    setPage((current) => current - 1);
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
                                    onChange={(event) => {
                                        setPageInput(event.target.value);
                                    }}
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
                                }}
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
                            onClick={clearFilters}
                        >
                            Reset filters
                        </button>
                    </div>
                )}
            </section>
        </main>
    );
}

export default Videos;
