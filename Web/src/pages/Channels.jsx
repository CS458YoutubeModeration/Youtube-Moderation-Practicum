// src/pages/Channels.jsx

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { useNotification } from "../hooks/useNotification";
import { useWorkspace } from "../contexts/WorkspaceContext";

import AddChannelModal from "../components/modals/AddChannelModal";
import RemoveChannelModal from "../components/modals/RemoveChannelModal";
import ScanSelectionModal from "../components/modals/ScanSelectionModal";
import ChannelCard from "../components/ChannelCard";

import { getChannels, deleteChannel } from "../api/channels";
import {
    startChannelScan,
    startAllChannelsScan,
} from "../api/scans";
import { waitForScan } from "../api/scanPolling";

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
        label: "Comment information",
        description:
            "Fetch new comments and refresh locally stored comment information.",
    },
];


function Channels() {
    const navigate = useNavigate();
    const { activeWorkspaceId } = useWorkspace();
    const { notify } = useNotification();

    // Channel state
    const [channels, setChannels] = useState([]);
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
    const [activeScan, setActiveScan] = useState(null);
    const [scanError, setScanError] = useState(null);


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
        setScanError(null);
        setScanDialogOpen(true);
    }

    function openScanAll() {
        setScanTarget({
            type: "all",
        });

        setInitialScanSelection(
            channelScanOptions.map((option) => option.id)
        );

        setScanError(null);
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
            setScanError("Cannot start a scan without an active workspace.");
            return;
        }

        setIsScanning(true);
        setScanError(null);

        setActiveScan({
            status: "submitting",
            message: "Submitting scan...",
        });

        try {
            const scan = scanTarget.type === "channel"
                ? await startChannelScan(
                    scanTarget.channel.id,
                    selectedIds,
                    activeWorkspaceId
                )
                : await startAllChannelsScan(
                    selectedIds,
                    activeWorkspaceId
                );

            setActiveScan({
                scanId: scan.scan_id,
                status: scan.status,
                message: scan.message,
            });

            const result = await waitForScan(scan.scan_id, {
                workspaceId: activeWorkspaceId,
                interval: 2000,
                onUpdate: (updatedScan) => {
                    setActiveScan({
                        scanId: updatedScan.scan_id,
                        status: updatedScan.status,
                        results: updatedScan.results,
                        error: updatedScan.error,
                    });
                },
            });

            if (result.status === "failed") {
                throw new Error(
                    result.error || "The scan failed without providing an error message."
                );
            }

            setActiveScan({
                scanId: result.scan_id,
                status: result.status,
                results: result.results,
                error: result.error,
            });

            setScanDialogOpen(false);

            notify(
                result.status === "partially_completed"
                    ? "The scan finished, but some operations failed."
                    : "Scan completed successfully.",
                result.status === "partially_completed" ? "warning" : "success",
                4000
            );

        } catch (error) {
            console.error("Scan failed:", error);

            setScanError(
                getErrorMessage(error, "Unable to complete the scan")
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

                    <button
                        type="button"
                        className="channels-add-button"
                        onClick={() => setIsAddModalOpen(true)}
                        disabled={!activeWorkspaceId}
                    >
                        Add channel
                    </button>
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
                                onRemove={() => handleRemoveRequest(channel)}
                            />
                        ))}
                    </div>
                )}


                {activeScan && (
                    <div className="scan-status">
                        <span>
                            Scan status:{" "}
                            {activeScan.status.replaceAll("_", " ")}
                        </span>

                        {activeScan.status === "running" && (
                            <span>Refreshing channel information...</span>
                        )}

                        {activeScan.status === "partially_completed" && (
                            <span>
                                Some scan operations failed. Check the scan results.
                            </span>
                        )}
                    </div>
                )}

                {scanError && (
                    <div className="scan-error" role="alert">
                        {scanError}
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
                options={channelScanOptions}
                initialSelected={initialScanSelection}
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