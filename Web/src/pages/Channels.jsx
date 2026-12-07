// src/pages/Channels.jsx

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { useNotification } from "../hooks/useNotification";
import { useBackgroundScans } from "../hooks/useBackgroundScans";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { getWorkspaceMembers } from "../api/invitations";

import AddChannelModal from "../components/modals/AddChannelModal";
import RemoveChannelModal from "../components/modals/RemoveChannelModal";
import ScanSelectionModal from "../components/modals/ScanSelectionModal";
import ChannelCard from "../components/ChannelCard";

import { getChannels, deleteChannel } from "../api/channels";
import {
    startChannelScan,
    startAllChannelsScan,
} from "../api/scans";

import "../styles/ManagementPage.css";
import "../styles/ChannelsPage.css";


const formatCount = (value) =>
    new Intl.NumberFormat("en-US").format(value ?? 0);

const formatCompactCount = (value) =>
    new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1,
    }).format(value ?? 0);


// Converts API errors into useful messages for the UI.
function getErrorMessage(error, fallback) {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;

    let message = fallback;

    if (detail) {
        const detailText = typeof detail === "string"
            ? detail
            : JSON.stringify(detail);

        message += `: ${detailText}`;
    } else if (!error.response) {
        message +=
            ". No response was received from the backend. " +
            "Check that the API is running and that the frontend can reach it.";

        if (error.code === "ECONNABORTED") {
            message += " The request timed out.";
        } else if (error.message) {
            message += ` (${error.message})`;
        }
    } else {
        message += ` (HTTP ${status ?? "unknown"}).`;
    }

    if (status) {
        message += ` HTTP status: ${status}.`;
    }

    return message;
}


const channelScanOptions = [
    {
        id: "channel_info",
        label: "Channel information",
        description:
            "Refresh subscriber count, view count, video count, and channel metadata.",
    },
    {
        id: "video_info",
        label: "Video information",
        description:
            "Refresh metadata for videos belonging to the channel.",
    },
    {
        id: "comment_info",
        label: "All comments",
        description:
            "Fetch new comments on all videos. Warning: may take some time.",
        exclusiveGroup: "comments",
    },
    {
        id: "recent_comment_info",
        label: "Recent comments",
        description:
            "Fetch comments only for videos published in the last 7 days.",
        exclusiveGroup: "comments",
    },
];

function estimateYoutubeQuota(scanTypes, targetChannels) {
    if (scanTypes.length === 0 || targetChannels.length === 0) {
        return null;
    }

    const selected = new Set(scanTypes);
    const channelCount = targetChannels.length;
    const videoCounts = targetChannels.map((channel) =>
        Math.max(0, Number(channel.videoCount) || 0)
    );
    const details = [];
    let units = 0;

    if (selected.has("channel_info")) {
        units += channelCount;
        details.push(`${channelCount} channel information request${channelCount === 1 ? "" : "s"}`);
    }

    if (selected.has("video_info")) {
        const channelLookups = channelCount;
        const uploadPages = videoCounts.reduce(
            (sum, count) => sum + Math.max(1, Math.ceil(count / 50)),
            0
        );
        const videoBatches = videoCounts.reduce(
            (sum, count) => sum + Math.ceil(count / 50),
            0
        );

        units += channelLookups + uploadPages + videoBatches;
        details.push(
            `${channelLookups} channel lookups, ${uploadPages} upload-list pages, and ${videoBatches} video metadata batches`
        );
    }

    let commentEstimateAvailable = true;
    let estimatedMissingVideoCount = 0;
    let channelsWithoutCommentMetadata = 0;
    let commentEstimateNote = "";

    if (selected.has("comment_info")) {
        const channelsWithCommentMetadata = targetChannels.filter(
            (channel) => channel.videosWithCommentCount > 0
        );
        const channelsWithoutMetadata = targetChannels.filter((channel) =>
            channel.savedVideoCount > 0
                ? channel.videosWithCommentCount === 0
                : channel.videoCount > 0
        );
        const commentThreadPages = channelsWithCommentMetadata.reduce(
            (sum, channel) =>
                sum + (channel.estimatedCommentThreadPages ?? 0),
            0
        );

        estimatedMissingVideoCount =
            channelsWithCommentMetadata.reduce(
                (sum, channel) =>
                    sum + (channel.videosMissingCommentCount ?? 0),
                0
            );
        channelsWithoutCommentMetadata = channelsWithoutMetadata.length;
        commentEstimateAvailable = channelsWithoutMetadata.length === 0;
        units += commentThreadPages;

        if (channelsWithCommentMetadata.length > 0) {
            details.push(
                `about ${commentThreadPages} comment-thread pages estimated from saved per-video comment totals`
            );
        }
        if (estimatedMissingVideoCount > 0) {
            details.push(
                `average-based estimates for ${estimatedMissingVideoCount} saved video${estimatedMissingVideoCount === 1 ? "" : "s"} with missing totals`
            );
        }
        if (channelsWithoutCommentMetadata > 0) {
            details.push(
                `comment usage unknown for ${channelsWithoutCommentMetadata} channel${channelsWithoutCommentMetadata === 1 ? "" : "s"} with no saved per-video totals`
            );
        }

        commentEstimateNote =
            "The estimate uses saved per-video YouTube comment totals, which may be stale or rounded. " +
            (estimatedMissingVideoCount > 0
                ? "Videos missing totals are estimated using the average for videos in the same channel. "
                : "") +
            (channelsWithoutCommentMetadata > 0
                ? `Comment usage is unknown for ${channelsWithoutCommentMetadata} channel${channelsWithoutCommentMetadata === 1 ? "" : "s"} with no saved totals${selected.has("video_info") ? "; the selected video information scan may provide them. " : "; run a video information scan first. "}`
                : "") +
            "Reply lookup requests are not included because video totals do not show which threads have replies." +
            (selected.has("video_info")
                ? " The selected video information scan may change these totals."
                : "");
    }

    // A full comment scan already covers recent videos, so only count
    // the recent scan on its own.
    if (selected.has("recent_comment_info") && !selected.has("comment_info")) {
        const recentVideoCount = targetChannels.reduce(
            (sum, channel) => sum + (channel.recentVideoCount ?? 0),
            0
        );
        const recentPages = targetChannels.reduce(
            (sum, channel) =>
                sum + (channel.recentEstimatedCommentThreadPages ?? 0),
            0
        );

        units += recentPages;
        details.push(
            `about ${recentPages} comment-thread page${recentPages === 1 ? "" : "s"} for ${recentVideoCount} video${recentVideoCount === 1 ? "" : "s"} from the last 7 days`
        );
        commentEstimateNote =
            "The estimate uses saved per-video YouTube comment totals and saved publish dates, which may be stale. " +
            "Reply lookup requests are not included." +
            (selected.has("video_info")
                ? " The selected video information scan may add newly uploaded videos."
                : "");
    }

    return {
        units,
        includesCommentScan:
            selected.has("comment_info") ||
            selected.has("recent_comment_info"),
        commentEstimateAvailable,
        estimatedMissingVideoCount,
        channelsWithoutCommentMetadata,
        commentEstimateNote,
        videoInfoSelected: selected.has("video_info"),
        breakdown: details.join(" + "),
    };
}


function Channels() {
    const navigate = useNavigate();
    const { activeWorkspaceId } = useWorkspace();
    const { notify } = useNotification();
    const { trackScan, lastCompletedScan } = useBackgroundScans();

    // Channel state
    const [channels, setChannels] = useState([]);
    const [canAddChannel, setCanAddChannel] = useState(false);
    const [canManageChannels, setCanManageChannels] = useState(false);
    const [workspacePermissions, setWorkspacePermissions] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    // Channel modal state
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [channelToRemove, setChannelToRemove] = useState(null);
    const [isRemoving, setIsRemoving] = useState(false);

    // Scan state
    const [scanDialogOpen, setScanDialogOpen] = useState(false);
    const [scanTarget, setScanTarget] = useState(null);
    const [initialScanSelection, setInitialScanSelection] = useState([]);
    const [isScanning, setIsScanning] = useState(false);


    // Load channels whenever the active workspace changes.
    useEffect(() => {
        let cancelled = false;

        async function loadChannels() {
            // No active workspace selected.
            if (!activeWorkspaceId) {
                setChannels([]);
                setLoadError("");
                setIsLoading(false);
                return;
            }

            setIsLoading(true);
            setLoadError("");
            setChannels([]);

            try {
                const data = await getChannels(activeWorkspaceId);

                if (!cancelled) {
                    setChannels(data);
                }
            } catch (error) {
                console.error("Failed to load workspace channels:", error);

                if (!cancelled) {
                    setChannels([]);
                    setLoadError(
                        getErrorMessage(
                            error,
                            "Unable to retrieve channels for this workspace"
                        )
                    );
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        }

        loadChannels();

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId]);

    useEffect(() => {
        let cancelled = false;

        if (!activeWorkspaceId) {
            setCanAddChannel(false);
            setCanManageChannels(false);
            setWorkspacePermissions([]);
            return undefined;
        }

        getWorkspaceMembers(activeWorkspaceId)
            .then((result) => {
                if (!cancelled) {
                    setCanAddChannel(result.can_add_channel);
                    setCanManageChannels(result.can_manage_permissions);
                    setWorkspacePermissions(result.grantable_permissions ?? []);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setCanAddChannel(false);
                    setCanManageChannels(false);
                    setWorkspacePermissions([]);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId]);

    const hasWorkspacePermission = (permission) =>
        workspacePermissions.some(
            (grant) => grant.permission === permission &&
                grant.scope_type === "workspace"
        );
    const availableChannelScanOptions = channelScanOptions.filter((option) => {
        if (option.id === "channel_info") {
            return hasWorkspacePermission("scan_channel_metadata");
        }
        if (option.id === "video_info") {
            return hasWorkspacePermission("scan_all_video_metadata") &&
                hasWorkspacePermission("scan_new_videos");
        }
        return hasWorkspacePermission("scan_all_comments");
    });

    useEffect(() => {
        if (
            !activeWorkspaceId ||
            lastCompletedScan?.workspaceId !== activeWorkspaceId
        ) {
            return undefined;
        }

        let cancelled = false;

        getChannels(activeWorkspaceId)
            .then((data) => {
                if (!cancelled) setChannels(data);
            })
            .catch((error) => {
                console.warn(
                    "Unable to refresh channels after a scan:",
                    error
                );
            });

        return () => {
            cancelled = true;
        };
    }, [activeWorkspaceId, lastCompletedScan?.scanId]);


    // Add channel
    function handleChannelAdded(channel) {
        setChannels((currentChannels) => {
            const alreadyExists = currentChannels.some(
                (existing) => existing.id === channel.id
            );

            if (alreadyExists) {
                return currentChannels;
            }

            return [...currentChannels, channel];
        });
    }


    // Channel navigation
    function openVideos(channel) {
        navigate(
            `/videos?channelId=${encodeURIComponent(channel.id)}`
        );
    }

    function openModerators(channel) {
        navigate(
            `/channels/${encodeURIComponent(channel.id)}/moderators`
        );
    }


    // Scan modal
    function openChannelScan(channel) {
        setScanTarget({
            type: "channel",
            channel,
        });

        setInitialScanSelection([]);
        setScanDialogOpen(true);
    }

    function openScanAll() {
        setScanTarget({
            type: "all",
        });

        setInitialScanSelection(
            availableChannelScanOptions
                .map((option) => option.id)
                // A full comment scan already covers recent comments.
                .filter((id) => id !== "recent_comment_info")
        );

        setScanDialogOpen(true);
    }

    function handleScanClose() {
        if (isScanning) return;

        setScanDialogOpen(false);
        setScanTarget(null);
    }

    async function handleScanConfirm(selectedIds) {
        if (!scanTarget || selectedIds.length === 0) return;

        if (!activeWorkspaceId) {
            notify(
                "Cannot start a scan without an active workspace.",
                "error",
                6000
            );
            return;
        }

        setIsScanning(true);

        try {
            const target = scanTarget;
            const scan = target.type === "channel"
                ? await startChannelScan(
                    target.channel.id,
                    selectedIds,
                    activeWorkspaceId
                )
                : await startAllChannelsScan(
                    selectedIds,
                    activeWorkspaceId
                );

            const label = target.type === "channel"
                ? `Scan for ${target.channel.name}`
                : "Scan for all channels";

            if (!trackScan(scan, { workspaceId: activeWorkspaceId, label })) {
                throw new Error("The scan was accepted but could not be tracked.");
            }

            setScanDialogOpen(false);
            setScanTarget(null);

            notify(
                `${label} started in the background. You can keep using the app while it runs.`,
                "info",
                5000
            );

        } catch (error) {
            console.error("Unable to start scan:", error);
            notify(
                getErrorMessage(error, "Unable to start the scan"),
                "error",
                6000
            );
        } finally {
            setIsScanning(false);
        }
    }


    // Remove channel from the active workspace
    function handleRemoveRequest(channel) {
        setChannelToRemove(channel);
    }

    function handleRemoveCancel() {
        if (isRemoving) return;

        setChannelToRemove(null);
    }

    async function handleRemoveConfirm() {
        if (!channelToRemove || isRemoving) return;

        if (!activeWorkspaceId) {
            notify(
                "Cannot remove the channel because no workspace is selected.",
                "error",
                5000
            );
            return;
        }

        setIsRemoving(true);

        try {
            await deleteChannel(
                channelToRemove.id,
                activeWorkspaceId
            );

            setChannels((currentChannels) =>
                currentChannels.filter(
                    (channel) => channel.id !== channelToRemove.id
                )
            );

            notify(
                `Removed ${channelToRemove.name} from this workspace.`,
                "success",
                3000
            );

            setChannelToRemove(null);

        } catch (error) {
            console.error("Failed to remove channel:", error);

            notify(
                getErrorMessage(error, "Unable to remove the channel"),
                "error",
                6000
            );
        } finally {
            setIsRemoving(false);
        }
    }


    // Combined channel statistics
    const totalVideos = channels.reduce(
        (total, channel) => total + (channel.videoCount ?? 0),
        0
    );

    const totalSubscribers = channels.reduce(
        (total, channel) => total + (channel.subscriberCount ?? 0),
        0
    );

    const totalViews = channels.reduce(
        (total, channel) => total + (channel.viewCount ?? 0),
        0
    );

    const scanEstimateChannels = scanTarget?.type === "all"
        ? channels
        : scanTarget?.channel
            ? [scanTarget.channel]
            : [];


    return (
        <main className="management-page channels-page">
            <header className="management-page__header">
                <div>
                    <h1>Channel Management</h1>
                    <p>
                        Manage your connected YouTube channels, review
                        their statistics, and configure moderators.
                    </p>
                </div>

                <div className="channels-page__actions">
                    {availableChannelScanOptions.length > 0 && (
                        <button
                            type="button"
                            className="channels-add-button"
                            onClick={openScanAll}
                            disabled={
                                isLoading ||
                                channels.length === 0 ||
                                !activeWorkspaceId
                            }
                        >
                            Scan all
                        </button>
                    )}

                    {canAddChannel && (
                        <button
                            type="button"
                            className="channels-add-button"
                            onClick={() => setIsAddModalOpen(true)}
                        >
                            Add channel
                        </button>
                    )}
                </div>
            </header>


            <section
                className="channels-overview"
                aria-label="Combined channel statistics"
            >
                <StatCard
                    label="Total subscribers"
                    value={formatCount(totalSubscribers)}
                />

                <StatCard
                    label="Total videos"
                    value={formatCount(totalVideos)}
                />

                <StatCard
                    label="Total views"
                    value={formatCompactCount(totalViews)}
                />
            </section>


            <section className="channels-list-section">
                <div className="channels-list-section__header">
                    <div>
                        <h2>Your channels</h2>
                        <p>
                            {channels.length}{" "}
                            {channels.length === 1 ? "channel" : "channels"} connected
                        </p>
                    </div>
                </div>


                {isLoading ? (
                    <p>Loading channels...</p>

                ) : !activeWorkspaceId ? (
                    <div className="channels-empty card">
                        <h3>No workspace selected</h3>
                        <p>
                            Select a workspace to view and manage its YouTube channels.
                        </p>
                    </div>

                ) : loadError ? (
                    <div className="channels-error card" role="alert">
                        <h3>Unable to load channels</h3>
                        <p>{loadError}</p>
                        <button
                            type="button"
                            onClick={() => {
                                // Changing the workspace triggers the loading effect.
                                // A manual retry is handled by the retry state below.
                                setLoadError("");
                                setIsLoading(true);
                                getChannels(activeWorkspaceId)
                                    .then(setChannels)
                                    .catch((error) => {
                                        console.error("Channel retry failed:", error);
                                        setLoadError(
                                            getErrorMessage(
                                                error,
                                                "Unable to retrieve channels for this workspace"
                                            )
                                        );
                                    })
                                    .finally(() => setIsLoading(false));
                            }}
                        >
                            Retry
                        </button>
                    </div>

                ) : channels.length === 0 ? (
                    <div className="channels-empty card">
                        <h3>No channels in this workspace</h3>
                        <p>
                            This workspace does not currently have any YouTube
                            channels associated with it. Add a channel to begin
                            collecting video and comment information.
                        </p>
                    </div>

                ) : (
                    <div className="channels-grid">
                        {channels.map((channel) => (
                            <ChannelCard
                                key={channel.id}
                                channel={channel}
                                onOpenVideos={() => openVideos(channel)}
                                onManageModerators={() => openModerators(channel)}
                                onRescan={() => openChannelScan(channel)}
                                canRescan={availableChannelScanOptions.length > 0}
                                canRemove={canManageChannels}
                                onRemove={() => handleRemoveRequest(channel)}
                            />
                        ))}
                    </div>
                )}


            </section>


            <AddChannelModal
                open={isAddModalOpen}
                workspaceId={activeWorkspaceId}
                onClose={() => setIsAddModalOpen(false)}
                onChannelAdded={handleChannelAdded}
            />

            <RemoveChannelModal
                open={Boolean(channelToRemove)}
                channel={channelToRemove}
                isRemoving={isRemoving}
                onClose={handleRemoveCancel}
                onConfirm={handleRemoveConfirm}
            />

            <ScanSelectionModal
                open={scanDialogOpen}
                title={
                    scanTarget?.type === "all"
                        ? "Scan all channels"
                        : "Rescan channel"
                }
                description="Select the information you want to refresh."
                options={availableChannelScanOptions}
                initialSelected={initialScanSelection}
                getQuotaEstimate={(selectedIds) =>
                    estimateYoutubeQuota(selectedIds, scanEstimateChannels)
                }
                isSubmitting={isScanning}
                confirmLabel="Start scan"
                onConfirm={handleScanConfirm}
                onClose={handleScanClose}
            />
        </main>
    );
}


function StatCard({ label, value }) {
    return (
        <article className="channels-stat-card card">
            <p className="channels-stat-card__label">{label}</p>
            <p className="channels-stat-card__value">{value}</p>
        </article>
    );
}


export default Channels;
