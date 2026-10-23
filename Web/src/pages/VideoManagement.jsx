import { useMemo, useState } from "react";
import VideoCard from "../components/VideoCard";
import "../styles/ManagementPage.css";

const DEFAULT_FILTERS = {
    title: "",
    sort: "newest",
    visibility: "all",
};

const MOCK_VIDEOS = [
    {
        id: 1,
        youtubeVideoId: "abcdefghijk",
        title: "Example Video: Network Security",
        uploadedAt: "2026-10-12T14:30:00Z",
        thumbnailUrl: "https://placehold.co/320x180?text=Video+1",
        viewCount: 12500,
        likeCount: 430,
        commentCount: 86,
        isHidden: false,
    },
    {
        id: 2,
        youtubeVideoId: "lmnopqrstuv",
        title: "Introduction to Cybersecurity",
        uploadedAt: "2026-09-20T10:00:00Z",
        thumbnailUrl: "https://placehold.co/320x180?text=Video+2",
        viewCount: 48200,
        likeCount: 2100,
        commentCount: 315,
        isHidden: false,
    },
    {
        id: 3,
        youtubeVideoId: "wxyzabcdefg",
        title: "Old Channel Update",
        uploadedAt: "2025-12-05T18:00:00Z",
        thumbnailUrl: "https://placehold.co/320x180?text=Video+3",
        viewCount: 8300,
        likeCount: 190,
        commentCount: 42,
        isHidden: true,
    },
];

function Videos() {
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [videos, setVideos] = useState(MOCK_VIDEOS);

    const filteredVideos = useMemo(() => {
        const titleQuery = filters.title.trim().toLowerCase();

        return videos
            .filter((video) =>
                (video.title || "").toLowerCase().includes(titleQuery)
            )
            .filter((video) => {
                if (filters.visibility === "visible") {
                    return !video.isHidden;
                }

                if (filters.visibility === "hidden") {
                    return video.isHidden;
                }

                return true;
            })
            .sort((a, b) => {
                switch (filters.sort) {
                    case "views":
                        return (b.viewCount ?? 0) - (a.viewCount ?? 0);

                    case "likes":
                        return (b.likeCount ?? 0) - (a.likeCount ?? 0);

                    case "oldest":
                        return (
                            new Date(a.uploadedAt || 0) -
                            new Date(b.uploadedAt || 0)
                        );

                    case "newest":
                    default:
                        return (
                            new Date(b.uploadedAt || 0) -
                            new Date(a.uploadedAt || 0)
                        );
                }
            });
    }, [videos, filters]);

    function updateFilter(name, value) {
        setFilters((current) => ({
            ...current,
            [name]: value,
        }));
    }

    function toggleHidden(video) {
        setVideos((current) =>
            current.map((item) =>
                item.id === video.id
                    ? { ...item, isHidden: !item.isHidden }
                    : item
            )
        );
    }

    function renameVideo(video) {
        const newTitle = window.prompt(
            "Enter the new video title:",
            video.title
        );

        if (newTitle === null || !newTitle.trim()) return;

        setVideos((current) =>
            current.map((item) =>
                item.id === video.id
                    ? { ...item, title: newTitle.trim() }
                    : item
            )
        );
    }

    function removeVideo(video) {
        const confirmed = window.confirm(
            `Remove "${video.title}" and its comments from this application? This does not delete the video from YouTube.`
        );

        if (!confirmed) return;

        setVideos((current) =>
            current.filter((item) => item.id !== video.id)
        );
    }

    function rescanComments(video) {
        // Replace with a FastAPI request when the endpoint is available.
        console.log("Re-scan comments for video:", video.id);
    }

    function viewComments(video) {
        // Replace with your application's actual comments route.
        const params = new URLSearchParams({
            videoId: String(video.id),
        });

        window.location.href = `/comments?${params.toString()}`;
    }

    function clearFilters() {
        setFilters({ ...DEFAULT_FILTERS });
    }

    return (
        <main className="management-page">
            <header className="management-page__header">
                <div>
                    <h1>Videos</h1>
                    <p>Search and manage videos from the selected channel.</p>
                </div>

                <span className="management-page__count">
                    {filteredVideos.length} videos
                </span>
            </header>

            <section
                className="management-filters"
                aria-label="Video filters"
            >
                <div className="management-filters__primary management-filters__primary--single">
                    <label
                        className="management-field"
                        htmlFor="video-title-search"
                    >
                        <span>Search by title</span>
                        <input
                            id="video-title-search"
                            type="search"
                            placeholder="Enter a video title..."
                            value={filters.title}
                            onChange={(event) =>
                                updateFilter("title", event.target.value)
                            }
                        />
                    </label>
                </div>

                <div className="management-filters__controls">
                    <label
                        className="management-field"
                        htmlFor="video-sort"
                    >
                        <span>Sort by</span>
                        <select
                            id="video-sort"
                            value={filters.sort}
                            onChange={(event) =>
                                updateFilter("sort", event.target.value)
                            }
                        >
                            <option value="newest">Upload date: newest</option>
                            <option value="oldest">Upload date: oldest</option>
                            <option value="views">Most views</option>
                            <option value="likes">Most likes</option>
                        </select>
                    </label>

                    <label
                        className="management-field"
                        htmlFor="video-visibility"
                    >
                        <span>Visibility</span>
                        <select
                            id="video-visibility"
                            value={filters.visibility}
                            onChange={(event) =>
                                updateFilter("visibility", event.target.value)
                            }
                        >
                            <option value="all">All videos</option>
                            <option value="visible">Visible only</option>
                            <option value="hidden">Hidden only</option>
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
                        <h2>Results</h2>
                        <p>
                            {filteredVideos.length}{" "}
                            {filteredVideos.length === 1 ? "video" : "videos"}{" "}
                            found
                        </p>
                    </div>
                </header>

                {filteredVideos.length > 0 ? (
                    <div className="management-results__list">
                        {filteredVideos.map((video) => (
                            <VideoCard
                                key={video.id}
                                video={video}
                                onToggleHidden={toggleHidden}
                                onRename={renameVideo}
                                onViewComments={viewComments}
                                onRescanComments={rescanComments}
                                onRemoveFromApp={removeVideo}
                            />
                        ))}
                    </div>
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