// src/components/modals/ConfirmationModal.jsx
import { useId } from "react";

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
    Typography,
} from "@mui/material";

import "../../styles/Modal.css";

function ConfirmationModal({
    open,
    title = "Confirm action",
    description,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    isSubmitting = false,
    checkboxLabel,
    checkboxChecked = false,
    onCheckboxChange,
    onConfirm,
    onClose,
}) {
    const generatedId = useId();

    function handleClose() {
        if (isSubmitting) return;
        onClose?.();
    }

    function handleConfirm() {
        if (isSubmitting) return;
        onConfirm?.();
    }

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            disableEscapeKeyDown={isSubmitting}
            fullWidth
            maxWidth="xs"
            className="modal-dialog confirmation-dialog"
            aria-labelledby={`${generatedId}-title`}
            aria-describedby={`${generatedId}-description`}
        >
            <DialogTitle id={`${generatedId}-title`}>
                {title}
            </DialogTitle>

            <DialogContent>
                {description && (
                    <Typography
                        id={`${generatedId}-description`}
                        className="confirmation-description"
                    >
                        {description}
                    </Typography>
                )}

                {checkboxLabel && (
                    <FormGroup className="confirmation-options">
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={checkboxChecked}
                                    onChange={(event) =>
                                        onCheckboxChange?.(event.target.checked)
                                    }
                                    disabled={isSubmitting}
                                />
                            }
                            label={
                                <Box>
                                    <Typography className="confirmation-option-title">
                                        {checkboxLabel}
                                    </Typography>
                                </Box>
                            }
                        />
                    </FormGroup>
                )}
            </DialogContent>

            <DialogActions>
                <Button
                    className="modal-button modal-button--cancel"
                    onClick={handleClose}
                    disabled={isSubmitting}
                >
                    {cancelLabel}
                </Button>

                <Button
                    className="modal-button modal-button--primary"
                    onClick={handleConfirm}
                    disabled={isSubmitting}
                >
                    {confirmLabel}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

export default ConfirmationModal;