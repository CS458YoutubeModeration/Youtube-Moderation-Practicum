import { Checkbox, FormControlLabel, Typography } from "@mui/material";

import {
    normalizePermissionGrant,
    permissionGrantKey,
    permissionGroups,
} from "../../permissions/permissionCatalog";

function PermissionPicker({
    workspaceId,
    channels = [],
    availablePermissions = [],
    selectedPermissions = [],
    onChange,
    disabled = false,
}) {
    const availableKeys = new Set(
        availablePermissions.map((grant) => permissionGrantKey(grant, workspaceId))
    );
    const selectedKeys = new Set(
        selectedPermissions.map((grant) => permissionGrantKey(grant, workspaceId))
    );

    function renderPermission(permission, scopeType, scopeId) {
        const grant = {
            permission: permission.key,
            scope_type: scopeType,
            scope_id: scopeId,
        };
        const key = permissionGrantKey(grant, workspaceId);
        if (!availableKeys.has(key)) return null;

        const checked = selectedKeys.has(key);
        return (
            <FormControlLabel
                key={key}
                className="permission-picker__option"
                control={
                    <Checkbox
                        checked={checked}
                        onChange={(event) => {
                            const next = checked
                                ? selectedPermissions.filter(
                                    (selected) => permissionGrantKey(selected, workspaceId) !== key
                                )
                                : [
                                    ...selectedPermissions,
                                    normalizePermissionGrant(grant, workspaceId),
                                ];
                            onChange(next);
                        }}
                        disabled={disabled}
                    />
                }
                label={permission.label}
            />
        );
    }

    const workspaceGroups = permissionGroups.filter(
        (group) => group.scopeType === "workspace"
    );
    const channelGroups = permissionGroups.filter(
        (group) => group.scopeType === "channel"
    );

    return (
        <div className="permission-picker">
            {workspaceGroups.length > 0 && (
                <section className="permission-picker__section">
                    <Typography component="h3" className="permission-picker__heading">
                        Workspace permissions
                    </Typography>
                    {workspaceGroups.map((group) => {
                        const options = group.permissions
                            .map((permission) => renderPermission(permission, "workspace", workspaceId))
                            .filter(Boolean);
                        if (!options.length) return null;
                        return (
                            <div className="permission-picker__group" key={group.title}>
                                <Typography component="h4" className="permission-picker__group-title">
                                    {group.title}
                                </Typography>
                                <div className="permission-picker__options">{options}</div>
                            </div>
                        );
                    })}
                </section>
            )}

            {channels.length > 0 && channelGroups.length > 0 && (
                <section className="permission-picker__section">
                    <Typography component="h3" className="permission-picker__heading">
                        Channel permissions
                    </Typography>
                    {channels.map((channel) => {
                        const channelId = channel.workspace_channel_id ?? channel.scope_id;
                        const groups = channelGroups.map((group) => {
                            const options = group.permissions
                                .map((permission) => renderPermission(permission, "channel", channelId))
                                .filter(Boolean);
                            return options.length ? (
                                <div className="permission-picker__group" key={group.title}>
                                    <Typography component="h4" className="permission-picker__group-title">
                                        {group.title}
                                    </Typography>
                                    <div className="permission-picker__options">{options}</div>
                                </div>
                            ) : null;
                        });
                        if (!groups.some(Boolean)) return null;
                        return (
                            <details className="permission-picker__channel" key={channelId}>
                                <summary>{channel.channel_name ?? channel.name ?? "Channel"}</summary>
                                {groups}
                            </details>
                        );
                    })}
                </section>
            )}
        </div>
    );
}

export default PermissionPicker;
