"""Permission names and scope rules shared by workspace permission flows."""

PERMISSION_GROUPS = [
    {
        "title": "Comment moderation",
        "scope_type": "channel",
        "permissions": [
            {"key": "mark_comments_reviewed", "label": "Mark comments reviewed or unreviewed"},
            {"key": "mark_comments_flagged", "label": "Flag or unflag comments"},
        ],
    },
    {
        "title": "Automatic scanning",
        "scope_type": "channel",
        "permissions": [
            {"key": "auto_scan_channel_metadata", "label": "Set channel metadata scan timeframe"},
            {"key": "auto_scan_all_videos", "label": "Set all video scan timeframe"},
            {"key": "auto_scan_new_videos", "label": "Set new video scan timeframe"},
            {"key": "auto_scan_old_videos", "label": "Set old video scan timeframe"},
            {"key": "auto_scan_all_comments", "label": "Set all comment scan timeframe"},
            {"key": "auto_scan_new_comments", "label": "Set new comment scan timeframe"},
        ],
    },
    {
        "title": "Workspace scanning",
        "scope_type": "workspace",
        "permissions": [
            {"key": "scan_channel_metadata", "label": "Scan channel metadata"},
            {"key": "scan_all_video_metadata", "label": "Scan all video metadata"},
            {"key": "scan_new_videos", "label": "Scan for new videos"},
            {"key": "scan_all_comments", "label": "Scan all comments"},
        ],
    },
    {
        "title": "Channel scanning",
        "scope_type": "channel",
        "permissions": [
            {"key": "scan_video_metadata", "label": "Scan individual video metadata"},
            {"key": "scan_video_comments", "label": "Scan comments on an individual video"},
            {"key": "scan_individual_comments", "label": "Scan or refresh individual comments"},
        ],
    },
    {
        "title": "Exclusions",
        "scope_type": "workspace",
        "permissions": [
            {"key": "exclude_channels", "label": "Exclude channels from scanning"},
        ],
    },
    {
        "title": "Channel exclusions",
        "scope_type": "channel",
        "permissions": [
            {"key": "exclude_videos", "label": "Exclude videos from scanning"},
            {"key": "exclude_commenters_from_scanning", "label": "Exclude commenters from scanning"},
            {"key": "exclude_commenters_from_flagging", "label": "Exclude commenters from being flagged"},
        ],
    },
    {
        "title": "Workspace management",
        "scope_type": "workspace",
        "permissions": [
            {"key": "add_channel", "label": "Add a channel to the workspace"},
            {"key": "create_invites", "label": "Invite new moderators"},
            {"key": "determine_invite_permissions", "label": "Choose permissions for invited moderators"},
            {"key": "view_workspace_logs", "label": "View workspace moderation logs"},
        ],
    },
    {
        "title": "Channel logs",
        "scope_type": "channel",
        "permissions": [
            {"key": "view_channel_logs", "label": "View channel moderation logs"},
        ],
    },
]

PERMISSIONS_BY_KEY = {
    permission["key"]: {
        **permission,
        "scope_type": group["scope_type"],
        "group": group["title"],
    }
    for group in PERMISSION_GROUPS
    for permission in group["permissions"]
}

