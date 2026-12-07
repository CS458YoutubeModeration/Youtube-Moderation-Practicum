
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from "react-router-dom";
import ContextMenu from "./ContextMenu";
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
    canRescan = true,
    canRemove = true,
}) {
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);

    const youtubeUrl =
        channel.youtubeUrl ||
        (channel.id
            ? `https://www.youtube.com/channel/${encodeURIComponent(channel.id)}`
            : null);

    function handleOpenYouTube() {
        if (onOpenYouTube) {
            onOpenYouTube();
            return;
        }

        if (youtubeUrl) {
            window.open(youtubeUrl, "_blank", "noopener,noreferrer");
        }
    }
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
                        alt={`${channel.name} avatar`}
                        onError={(event) => {
                            event.currentTarget.style.display = "none";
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
                    <ContextMenu
                        label={`Actions for ${channel.name}`}
                        items={[
                            {
                                id: "open-youtube",
                                label: "Open on YouTube",
                                onClick: handleOpenYouTube,
                            },
                            ...(canRescan ? [{
                                id: "rescan",
                                label: "Update",
                                onClick: onRescan,
                            }] : []),
                            {
                                id: "manage-moderators",
                                label: "Manage moderators",
                                onClick: () => navigate("/moderators"),
                            },
                            ...(canRemove ? [{
                                id: "remove",
                                label: "Remove channel",
                                variant: "danger",
                                onClick: onRemove,
                            }] : []),
                        ]}
                    />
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
