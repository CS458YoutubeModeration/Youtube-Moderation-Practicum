
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ChannelCard from '../components/ChannelCard';
import '../styles/ManagementPage.css';
import '../styles/ChannelsPage.css';

// Temporary proof-of-concept data.
// Replace this with an API request once channel ownership is implemented.
const initialChannels = [
    {
        id: 'UC001',
        name: 'Technology Explained',
        avatar: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=160&h=160&fit=crop',
        youtubeUrl: 'https://www.youtube.com/channel/UC001',
        videoCount: 248,
        subscriberCount: 125000,
        viewCount: 18500000,
        commentCount: 48200,
    },
    {
        id: 'UC002',
        name: 'Gaming Central',
        avatar: 'https://images.unsplash.com/photo-1547394765-185e1e68f34e?w=160&h=160&fit=crop',
        youtubeUrl: 'https://www.youtube.com/channel/UC002',
        videoCount: 516,
        subscriberCount: 84200,
        viewCount: 12300000,
        commentCount: 76300,
    },
    {
        id: 'UC003',
        name: 'The Cooking Studio',
        avatar: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=160&h=160&fit=crop',
        youtubeUrl: 'https://www.youtube.com/channel/UC003',
        videoCount: 132,
        subscriberCount: 67300,
        viewCount: 8900000,
        commentCount: 21600,
    },
    {
        id: 'UC004',
        name: 'Science Weekly',
        avatar: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=160&h=160&fit=crop',
        youtubeUrl: 'https://www.youtube.com/channel/UC004',
        videoCount: 94,
        subscriberCount: 41200,
        viewCount: 5100000,
        commentCount: 14800,
    },
];

const formatCount = (value) =>
    new Intl.NumberFormat('en-US').format(value);

const formatCompactCount = (value) =>
    new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(value);

function Channels() {
    const navigate = useNavigate();
    const [channels, setChannels] = useState(initialChannels);

    const totals = useMemo(
        () =>
            channels.reduce(
                (result, channel) => ({
                    subscribers:
                        result.subscribers + channel.subscriberCount,
                    videos: result.videos + channel.videoCount,
                    comments: result.comments + channel.commentCount,
                    views: result.views + channel.viewCount,
                }),
                {
                    subscribers: 0,
                    videos: 0,
                    comments: 0,
                    views: 0,
                },
            ),
        [channels],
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

    const removeChannel = (channel) => {
        const confirmed = window.confirm(
            `Remove "${channel.name}" from the application?`,
        );

        if (!confirmed) return;

        setChannels((currentChannels) =>
            currentChannels.filter(
                (item) => item.id !== channel.id,
            ),
        );
    };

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
                    onClick={() =>
                        window.alert('Channel connection is coming soon.')
                    }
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
                    value={formatCount(totals.subscribers)}
                />
                <StatCard
                    label="Total videos"
                    value={formatCount(totals.videos)}
                />
                <StatCard
                    label="Total comments"
                    value={formatCount(totals.comments)}
                />
                <StatCard
                    label="Total views"
                    value={formatCompactCount(totals.views)}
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
                        {channels.map((channel) => (
                            <ChannelCard
                                key={channel.id}
                                channel={channel}
                                onOpenVideos={openVideos}
                                onOpenYouTube={() =>
                                    window.open(
                                        channel.youtubeUrl,
                                        '_blank',
                                        'noopener,noreferrer',
                                    )
                                }
                                onRescan={() => rescanChannel(channel)}
                                onRemove={() => removeChannel(channel)}
                                onManageModerators={() =>
                                    openModerators(channel)
                                }
                            />
                        ))}
                    </div>
                ) : (
                    <div className="channels-empty card">
                        <h3>No channels connected</h3>
                        <p>
                            Add a YouTube channel to start managing its
                            videos, comments, and moderators.
                        </p>
                        <button
                            type="button"
                            className="button-primary"
                            onClick={() =>
                                window.alert(
                                    'Channel connection is coming soon.',
                                )
                            }
                        >
                            Add your first channel
                        </button>
                    </div>
                )}
            </section>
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
