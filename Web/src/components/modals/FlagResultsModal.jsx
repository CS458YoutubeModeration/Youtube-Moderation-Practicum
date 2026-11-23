// src/components/modals/FlagResultsModal.jsx
import { useEffect, useId, useState } from "react";

import {
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    FormGroup,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from "@mui/material";

import "../../styles/Modal.css";
import "../../styles/FlagResultsModal.css";

function FlagResultsModal({
    open,
    scope = "comments",
    isSubmitting = false,
    onConfirm,
    onClose,
}) {
    const generatedId = useId();

    const [action, setAction] = useState("flag");
    const [includeParents, setIncludeParents] = useState(false);
    const [includeReplies, setIncludeReplies] = useState(false);

    const isVideoScope = scope === "videos";

    useEffect(() => {
        if (!open) return;

        setAction("flag");
        setIncludeParents(false);
        setIncludeReplies(false);
    }, [open]);

    function handleClose() {
        if (isSubmitting) return;
        onClose();
    }

    function handleConfirm() {
        if (isSubmitting) return;

        onConfirm({
            action,
            includeParents: !isVideoScope && includeParents,
            includeReplies: !isVideoScope && includeReplies,
        });
    }

    const title = action === "flag"
        ? "Flag results"
        : "Unflag results";

    const confirmLabel = action === "flag"
        ? "Flag comments"
        : "Unflag comments";

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            disableEscapeKeyDown={isSubmitting}
            fullWidth
            maxWidth="sm"
            className="modal-dialog flag-results-dialog"
            aria-labelledby={`${generatedId}-title`}
        >
            <DialogTitle id={`${generatedId}-title`}>
                {title}
            </DialogTitle>

            <DialogContent>
                <Typography className="flag-results-description">
                    {isVideoScope
                        ? "Apply this operation to every comment belonging to videos that match your current filters."
                        : "Apply this operation to your matching comment results. You can also include comments displayed as parent or reply context."
                    }
                </Typography>

                {/* Flag / Unflag selector */}
                <Box className="flag-results-action">
                    <Typography className="flag-results-section-label">
                        Operation
                    </Typography>

                    <ToggleButtonGroup
                        exclusive
                        fullWidth
                        value={action}
                        onChange={(_, value) => {
                            if (value) setAction(value);
                        }}
                        disabled={isSubmitting}
                        className="flag-results-action-toggle"
                        aria-label="Flag operation"
                    >
                        <ToggleButton
                            value="flag"
                            className="flag-results-action-button flag-results-action-button--flag"
                        >
                            <span className="flag-results-action-title">
                                Flag
                            </span>
                            <span className="flag-results-action-description">
                                Mark comments for review
                            </span>
                        </ToggleButton>

                        <ToggleButton
                            value="unflag"
                            className="flag-results-action-button flag-results-action-button--unflag"
                        >
                            <span className="flag-results-action-title">
                                Unflag
                            </span>
                            <span className="flag-results-action-description">
                                Remove the flag from comments
                            </span>
                        </ToggleButton>
                    </ToggleButtonGroup>
                </Box>

                {/* Context selection */}
                {!isVideoScope && (
                    <Box className="flag-results-context">
                        <Typography className="flag-results-section-label">
                            Include contextual comments
                        </Typography>

                        <Typography className="flag-results-context-description">
                            By default, only matching comments are affected.
                            Enable these options to include contextual comments
                            displayed alongside matching results.
                        </Typography>

                        <FormGroup className="flag-results-context-options">
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={includeParents}
                                        onChange={(event) =>
                                            setIncludeParents(event.target.checked)
                                        }
                                        disabled={isSubmitting}
                                    />
                                }
                                label={
                                    <Box>
                                        <Typography className="flag-results-option-title">
                                            Parent comments
                                        </Typography>
                                        <Typography className="flag-results-option-description">
                                            Include parent comments displayed
                                            for matching replies.
                                        </Typography>
                                    </Box>
                                }
                            />

                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={includeReplies}
                                        onChange={(event) =>
                                            setIncludeReplies(event.target.checked)
                                        }
                                        disabled={isSubmitting}
                                    />
                                }
                                label={
                                    <Box>
                                        <Typography className="flag-results-option-title">
                                            Reply comments
                                        </Typography>
                                        <Typography className="flag-results-option-description">
                                            Include replies displayed beneath
                                            matching comments.
                                        </Typography>
                                    </Box>
                                }
                            />
                        </FormGroup>
                    </Box>
                )}
            </DialogContent>

            <DialogActions>
                <Button
                    className="modal-button modal-button--cancel"
                    onClick={handleClose}
                    disabled={isSubmitting}
                >
                    Cancel
                </Button>

                <Button
                    className={
                        `modal-button ${action === "flag"
                            ? "modal-button--primary"
                            : "modal-button--danger"
                        }`
                    }
                    onClick={handleConfirm}
                    disabled={isSubmitting}
                >
                    {confirmLabel}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

export default FlagResultsModal;