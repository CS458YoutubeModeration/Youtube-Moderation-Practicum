
import { useEffect, useRef, useState } from 'react';
import '../styles/ChannelCard.css';

const formatCount = (value) =>
    new Intl.NumberFormat('en-US').format(value);

function ChannelCard({
    channel,
    onOpenVideos,
    onOpenYouTube,
    onRescan,
    onRemove,
    onManageModerators,
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!menuOpen) return undefined;

        const handlePointerDown = (event) => {
            if (!menuRef.current?.contains(event.target)) {
                setMenuOpen(false);
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setMenuOpen(false);
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener(
                'pointerdown',
                handlePointerDown,
            );
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [menuOpen]);

    const runAction = (action) => {
        setMenuOpen(false);
        action();
    };

    return (
        <article className="channel-card card">
            <div className="channel-card__top">
                <button
                    type="button"
                    className="channel-card__main"
                    onClick={() => onOpenVideos(channel)}
                    aria-label={`View videos for ${channel.name}`}
                >
                    <img
                        className="channel-card__avatar"
                        src={channel.avatar}
                        alt=""
                        loading="lazy"
                        onError={(event) => {
                            event.currentTarget.style.visibility = 'hidden';
                        }}
                    />

                    <span className="channel-card__identity">
                        <span className="channel-card__name">
                            {channel.name}
                        </span>
                        <span className="channel-card__id">
                            Channel ID: {channel.id}
                        </span>
                    </span>
                </button>

                <div className="channel-card__menu" ref={menuRef}>
                    <button
                        type="button"
                        className="channel-card__menu-trigger"
                        aria-label={`Actions for ${channel.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => setMenuOpen((open) => !open)}
                    >
                        <span aria-hidden="true">⋮</span>
                    </button>

                    {menuOpen && (
                        <div
                            className="channel-card__menu-dropdown"
                            role="menu"
                            aria-label={`${channel.name} actions`}
                        >
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                    runAction(onOpenYouTube)
                                }
                            >
                                Open on YouTube
                            </button>

                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => runAction(onRescan)}
                            >
                                Re-scan videos
                            </button>

                            <button
                                type="button"
                                role="menuitem"
                                onClick={() =>
                                    runAction(onManageModerators)
                                }
                            >
                                Manage moderators
                            </button>

                            <div
                                className="channel-card__menu-divider"
                                role="separator"
                            />

                            <button
                                type="button"
                                role="menuitem"
                                className="channel-card__menu-danger"
                                onClick={() => runAction(onRemove)}
                            >
                                Remove channel
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="channel-card__stats">
                <div className="channel-card__stat">
                    <span className="channel-card__stat-label">
                        Videos
                    </span>
                    <span className="channel-card__stat-value">
                        {formatCount(channel.videoCount)}
                    </span>
                </div>

                <div className="channel-card__stat">
                    <span className="channel-card__stat-label">
                        Subscribers
                    </span>
                    <span className="channel-card__stat-value">
                        {formatCount(channel.subscriberCount)}
                    </span>
                </div>

                <div className="channel-card__stat">
                    <span className="channel-card__stat-label">
                        Total views
                    </span>
                    <span className="channel-card__stat-value">
                        {formatCount(channel.viewCount)}
                    </span>
                </div>
            </div>
        </article>
    );
}

export default ChannelCard;
