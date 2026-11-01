
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotification } from "../hooks/useNotification";
import AddChannelModal from "../components/modals/AddChannelModal";
import RemoveChannelModal from "../components/modals/RemoveChannelModal";
import ScanSelectionModal from "../components/modals/ScanSelectionModal";
import ChannelCard from '../components/ChannelCard';
import { getChannels, deleteChannel } from "../api/channels.js";
import '../styles/ManagementPage.css';
import '../styles/ChannelsPage.css';
import {
    startChannelScan,
    startAllChannelsScan,
} from "../api/scans";

import { waitForScan } from "../api/scanPolling";


const formatCount = (value) =>
    new Intl.NumberFormat('en-US').format(value ?? 0);

const formatCompactCount = (value) =>
    new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(value ?? 0);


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
    const [channels, setChannels] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [channelToRemove, setChannelToRemove] = useState(null);
    const [isRemoving, setIsRemoving] = useState(false);
    const { notify } = useNotification();

    // Scan modal state
    const [scanDialogOpen, setScanDialogOpen] = useState(false);
    const [scanTarget, setScanTarget] = useState(null);
    const [initialScanSelection, setInitialScanSelection] = useState([]);
    const [isScanning, setIsScanning] = useState(false);
    const [activeScan, setActiveScan] = useState(null);
    const [scanError, setScanError] = useState(null);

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


    // Load channels
    useEffect(() => {
        let cancelled = false;

        async function loadChannels() {
            try {
                setIsLoading(true);
                setLoadError("");

                const data = await getChannels();

                if (!cancelled) {
                    setChannels(data);
                }
            } catch (error) {
                if (!cancelled) {
                    setLoadError(
                        error.response?.data?.detail ||
                        "Failed to load channels. Check that the backend is running."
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
    }, []);


    // Channel navigation
    const openVideos = (channel) => {
        navigate(`/videos?channelId=${encodeURIComponent(channel.id)}`);
    };

    const openModerators = (channel) => {
        navigate(
            `/channels/${encodeURIComponent(channel.id)}/moderators`
        );
    };


    // Scan modal
    function openChannelScan(channel) {
        setScanTarget({
            type: "channel",
            channel,
        });
        console.log("Channel selected for scan:", channel);
        // No categories selected by default for an individual channel
        setInitialScanSelection([]);
        setScanDialogOpen(true);
    }

    function openScanAll() {
        setScanTarget({
            type: "all",
        });

        // Preselect every available scan category
        setInitialScanSelection(
            channelScanOptions.map((option) => option.id)
        );

        setScanDialogOpen(true);
    }

    function handleScanClose() {
        if (isScanning) return;

        setScanDialogOpen(false);
        setScanTarget(null);
    }

    const handleScanConfirm = async (selectedIds) => {
        if (!scanTarget || selectedIds.length === 0) {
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
                    selectedIds
                )
                : await startAllChannelsScan(selectedIds);

            setActiveScan({
                scanId: scan.scan_id,
                status: scan.status,
                message: scan.message,
            });

            const result = await waitForScan(scan.scan_id, {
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
                    result.error || "The scan failed."
                );
            }

            setActiveScan({
                scanId: result.scan_id,
                status: result.status,
                results: result.results,
                error: result.error,
            });

            setScanDialogOpen(false);

        } catch (error) {
            console.error("Scan failed:", error);

            setScanError(
                error.response?.data?.detail ||
                error.message ||
                "An unexpected error occurred while scanning."
            );
        } finally {
            setIsScanning(false);
        }
    };


    // Remove channel
    function handleRemoveRequest(channel) {
        setChannelToRemove(channel);
    }

    function handleRemoveCancel() {
        if (isRemoving) return;

        setChannelToRemove(null);
    }

    async function handleRemoveConfirm() {
        if (!channelToRemove || isRemoving) return;

        setIsRemoving(true);

        try {
            const deleted = await deleteChannel(channelToRemove.id);

            setChannels((currentChannels) =>
                currentChannels.filter(
                    (channel) => channel.id !== channelToRemove.id
                )
            );

            notify(`Removed channel: ${channelToRemove.name} successfully.`, "success", 3000);

            setChannelToRemove(null);
        } catch (error) {
            console.error("Failed to remove channel:", error);

            const detail = error.response?.data?.detail;

            notify(
                "Failed to remove the channel. Please try again.",
                "error",
                5000
            );
        } finally {
            setIsRemoving(false);
        }
    }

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
                        disabled={isLoading || channels.length === 0}
                    >
                        Scan all
                    </button>

                    <button
                        type="button"
                        className="channels-add-button"
                        onClick={() => setIsAddModalOpen(true)}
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
                            {channels.length}{' '}
                            {channels.length === 1 ? 'channel' : 'channels'}{' '}
                            connected
                        </p>
                    </div>
                </div>

                {isLoading ? (
                    <p>Loading channels...</p>
                ) : loadError ? (
                    <p role="alert">{loadError}</p>
                ) : channels.length === 0 ? (
                    <div className="channels-empty card">
                        <h3>No channels found</h3>
                        <p>
                            Either connection with the backend is severed
                            or no channels have been added yet.
                        </p>
                    </div>
                ) : (
                    <div className="channels-grid">
                        {channels.map((channel) => (
                            <ChannelCard
                                key={channel.id}
                                channel={channel}
                                onOpen={() => openVideos(channel)}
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
                            Scan status: {activeScan.status.replaceAll("_", " ")}
                        </span>

                        {activeScan.status === "running" && (
                            <span>Refreshing channel information...</span>
                        )}

                        {activeScan.status === "partially_completed" && (
                            <span>Some scan operations failed. Check the scan results.</span>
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
