// src/components/modals/AddChannelModal.jsx
import { useEffect, useState } from "react";
import {
    Alert,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    TextField,
    Typography,
} from "@mui/material";

import { useNotification } from "../../hooks/useNotification";
import { addChannel } from "../../api/channels.js";
import "../../styles/Modal.css";

export default function AddChannelModal({
    open,
    onClose,
    onChannelAdded,
    workspaceId,
}) {
    const [channelInput, setChannelInput] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [channels, setChannels] = useState([]);

    const { notify } = useNotification();

    // Read the application's active theme, not the browser preference.
    const theme =
        document.documentElement.getAttribute("data-theme") ||
        document.body.getAttribute("data-theme") ||
        "light";

    useEffect(() => {
        if (open) {
            setChannelInput("");
            setError("");
        }
    }, [open]);

    function handleClose() {
        if (isSubmitting) return;
        setError("");
        onClose();
    }

    async function handleSubmit(event) {
        event.preventDefault();

        const input = channelInput.trim();

        if (!input) {
            setError("Enter a YouTube channel URL or channel ID.");
            return;
        }

        if (!workspaceId) {
            setError("Select a workspace before adding a channel.");
            return;
        }

        setIsSubmitting(true);
        setError("");

        try {
            const channel = await addChannel(input, workspaceId);

            onChannelAdded(channel);
            notify(`Channel "${channel.name}" added successfully.`, "success", 3000);
            setChannelInput("");
            onClose();
        } catch (requestError) {
            const detail = requestError.response?.data?.detail;

            if (requestError.response?.status === 409) {
                setError(
                    typeof detail === "string"
                        ? detail
                        : "This channel has already been added."
                );
            } else if (typeof detail === "string") {
                setError(detail);
            } else if (Array.isArray(detail)) {
                setError(
                    detail.map((item) => item.msg).filter(Boolean).join(" ")
                );
            } else if (!requestError.response) {
                setError(
                    "Could not connect to the server. Check that the backend is running."
                );
            } else {
                setError("The channel could not be added. Please try again.");
            }
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            fullWidth
            maxWidth="sm"
            aria-labelledby="add-channel-dialog-title"
            className={`modal-dialog add-channel-dialog theme-${theme}`}
        >
            <form onSubmit={handleSubmit}>
                <DialogTitle id="add-channel-dialog-title">
                    Add a YouTube channel
                </DialogTitle>

                <DialogContent>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        <Typography variant="body2" className="add-channel-description">
                            Enter a channel URL or channel ID to add it to
                            your moderation workspace.
                        </Typography>

                        <TextField
                            autoFocus
                            fullWidth
                            required
                            label="Channel URL or ID"
                            placeholder="https://www.youtube.com/@GoogleDevelopers"
                            value={channelInput}
                            onChange={(event) => {
                                setChannelInput(event.target.value);
                                setError("");
                            }}
                            disabled={isSubmitting}
                            error={Boolean(error)}
                            helperText={
                                error ||
                                "Supported formats include channel URLs, handles, and channel IDs."
                            }
                            slotProps={{
                                htmlInput: { maxLength: 2048 },
                            }}
                        />
                    </Stack>
                </DialogContent>

                <DialogActions>
                    <Button
                        onClick={handleClose}
                        disabled={isSubmitting}
                        className="modal-button modal-button--cancel"
                    >
                        Cancel
                    </Button>

                    <Button
                        type="submit"
                        variant="contained"
                        disabled={isSubmitting || !channelInput.trim()}
                        className="modal-button modal-button--primary"
                        startIcon={
                            isSubmitting ? (
                                <CircularProgress size={16} color="inherit" />
                            ) : undefined
                        }
                    >
                        {isSubmitting ? "Adding..." : "Add channel"}
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
}
