
import { useMemo, useState, useEffect } from 'react';
import AddChannelModal from "../components/AddChannelModal";
import RemoveChannelModal from "../components/RemoveChannelModal";
import { useNavigate } from 'react-router-dom';
import { getChannels, deleteChannel } from "../api/channels.js";
import ChannelCard from '../components/ChannelCard';
import '../styles/ManagementPage.css';
import '../styles/ChannelsPage.css';


const formatCount = (value) =>
    new Intl.NumberFormat('en-US').format(value);

const formatCompactCount = (value) =>
    new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(value);

function Channels() {
    const navigate = useNavigate();
    const [channels, setChannels] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [channelToRemove, setChannelToRemove] = useState(null);
    const [isRemoving, setIsRemoving] = useState(false);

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

    const totalVideos = channels.reduce(
        (total, channel) => total + channel.videoCount,
        0
    );

    const totalSubscribers = channels.reduce(
        (total, channel) => total + channel.subscriberCount,
        0
    );

    const totalViews = channels.reduce(
        (total, channel) => total + channel.viewCount,
        0
    );

    const openVideos = (channel) => {
        // Adjust this URL to match the application's existing videos route.
        navigate(`/videos?channelId=${encodeURIComponent(channel.id)}`);
    };

    const openModerators = (channel) => {
        // Adjust this URL to match the application's moderator-management route.
        navigate(
            `/channels/${encodeURIComponent(channel.id)}/moderators`,
        );
    };

    const rescanChannel = (channel) => {
        // Placeholder until the backend implements channel rescanning.
        window.alert(`Video rescan requested for "${channel.name}".`);
    };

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
            await deleteChannel(channelToRemove.id);

            setChannels((currentChannels) =>
                currentChannels.filter(
                    (channel) => channel.id !== channelToRemove.id
                )
            );

            setChannelToRemove(null);
        } catch (error) {
            console.error("Failed to remove channel:", error);

            // Replace this with your existing notification provider if available.
            const detail = error.response?.data?.detail;
            alert(
                typeof detail === "string"
                    ? detail
                    : "Failed to remove the channel. Please try again."
            );
        } finally {
            setIsRemoving(false);
        }
    }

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

                <button
                    type="button"
                    className="channels-add-button"
                    onClick={() => setIsAddModalOpen(true)}
                >
                    Add channel
                </button>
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

                {channels.length > 0 ? (
                    <div className="channels-grid">
                        {isLoading ? (
                            <p>Loading channels...</p>
                        ) : loadError ? (
                            <p role="alert">{loadError}</p>
                        ) : channels.length === 0 ? (
                            <p>No channels have been added yet.</p>
                        ) : (
                            channels.map((channel) => (
                                <ChannelCard
                                    key={channel.id}
                                    channel={channel}
                                    onOpen={() => handleOpenChannel(channel)}
                                    onManageModerators={() => handleManageModerators(channel)}
                                    onRescan={() => handleRescanChannel(channel)}
                                    onRemove={() => handleRemoveRequest(channel)}
                                />
                            ))
                        )}
                    </div>
                ) : (
                    <div className="channels-empty card">
                        <h3>No channels Found</h3>
                        <p>
                            Either connection with the backend is severed or no channels have been added yet.
                        </p>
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
