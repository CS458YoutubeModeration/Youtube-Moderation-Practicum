// src/components/modals/RemoveChannelModal.jsx
import {
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Typography,
} from "@mui/material";

import "../../styles/Modal.css";

export default function RemoveChannelDialog({
    open,
    channel,
    isRemoving,
    onClose,
    onConfirm,
}) {
    if (!channel) {
        return null;
    }

    return (
        <Dialog
            open={open}
            onClose={isRemoving ? undefined : onClose}
            fullWidth
            maxWidth="sm"
            aria-labelledby="remove-channel-dialog-title"
            className="modal-dialog remove-channel-dialog"
        >
            <DialogTitle id="remove-channel-dialog-title">
                Remove channel?
            </DialogTitle>

            <DialogContent>
                <Typography className="remove-channel-warning">
                    You are about to remove{" "}
                    <strong>{channel.name}</strong> from your moderation workspace.
                </Typography>

                <Typography className="remove-channel-warning-detail">
                    The channel will no longer be accessible from this workspace.
                    Its collected videos, comments, and associated data will remain
                    in the database. You can add the channel again later.
                </Typography>
            </DialogContent>

            <DialogActions>
                <Button
                    onClick={onClose}
                    disabled={isRemoving}
                    className="modal-button modal-button--cancel"
                >
                    Cancel
                </Button>

                <Button
                    onClick={onConfirm}
                    disabled={isRemoving}
                    variant="contained"
                    color="error"
                    className="modal-button modal-button--danger"
                    startIcon={
                        isRemoving ? (
                            <CircularProgress size={16} color="inherit" />
                        ) : undefined
                    }
                >
                    {isRemoving ? "Removing..." : "Remove channel"}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
