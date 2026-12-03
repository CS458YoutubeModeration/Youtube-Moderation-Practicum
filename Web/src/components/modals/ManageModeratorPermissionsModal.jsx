import { useEffect, useState } from "react";

import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Typography,
} from "@mui/material";

import { setModeratorPermissions } from "../../api/invitations";
import { useNotification } from "../../hooks/useNotification";
import PermissionPicker from "./PermissionPicker";
import "../../styles/Modal.css";

function ManageModeratorPermissionsModal({
    open,
    workspaceId,
    channels,
    grantablePermissions,
    moderator,
    onClose,
    onSaved,
}) {
    const { notify } = useNotification();
    const [selectedPermissions, setSelectedPermissions] = useState([]);
    const [isSaving, setIsSaving] = useState(false);
    const currentPermissions = moderator?.permissions ?? [];
    const initialPermissionsKey = JSON.stringify(currentPermissions);

    useEffect(() => {
        if (open) setSelectedPermissions(currentPermissions);
    }, [open, moderator, initialPermissionsKey]);

    const selectedPermissionsKey = JSON.stringify(selectedPermissions);
    const hasChanges = selectedPermissionsKey !== initialPermissionsKey;

    function handleClose() {
        if (isSaving) return;
        onClose();
    }

    async function handleSave() {
        if (!workspaceId || !moderator || isSaving || !hasChanges) return;

        setIsSaving(true);
        try {
            const result = await setModeratorPermissions(
                workspaceId,
                moderator.member_id,
                selectedPermissions
            );
            onSaved?.(result);
            notify(`Permissions updated for ${moderator.username}.`, "success");
            onClose();
        } catch (error) {
            notify(
                error.response?.data?.detail ||
                    "Unable to update moderator permissions.",
                "error",
                6000
            );
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            disableEscapeKeyDown={isSaving}
            fullWidth
            maxWidth="md"
            className="modal-dialog moderator-permissions-dialog"
            aria-labelledby="moderator-permissions-title"
            aria-describedby="moderator-permissions-description"
        >
            <DialogTitle id="moderator-permissions-title">
                Moderator permissions
            </DialogTitle>

            <DialogContent>
                <Typography
                    id="moderator-permissions-description"
                    className="moderator-permissions-dialog__description"
                >
                    Choose what {moderator?.username || "this moderator"} can
                    do. Channel permissions apply separately to each channel.
                </Typography>

                <PermissionPicker
                    workspaceId={workspaceId}
                    channels={channels}
                    availablePermissions={grantablePermissions}
                    selectedPermissions={selectedPermissions}
                    onChange={setSelectedPermissions}
                    disabled={isSaving}
                />
            </DialogContent>

            <DialogActions>
                <Button
                    type="button"
                    className="modal-button modal-button--cancel"
                    onClick={handleClose}
                    disabled={isSaving}
                >
                    Cancel
                </Button>
                <Button
                    type="button"
                    className="modal-button modal-button--primary"
                    onClick={handleSave}
                    disabled={isSaving || !hasChanges}
                >
                    {isSaving ? "Saving…" : "Save permissions"}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

export default ManageModeratorPermissionsModal;
