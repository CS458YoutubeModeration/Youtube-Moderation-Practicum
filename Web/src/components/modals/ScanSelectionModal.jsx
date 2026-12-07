// src/components/modals/ScanSelectionModal.jsx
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
    Typography,
} from "@mui/material";

import { useWorkspace } from "../../contexts/WorkspaceContext";

import "../../styles/Modal.css";

function ScanSelectionModal({
    open,
    title,
    description,
    options = [],
    initialSelected = [],
    getQuotaEstimate,
    isSubmitting = false,
    confirmLabel = "Start scan",
    cancelLabel = "Cancel",
    onConfirm,
    onClose,
}) {
    const generatedId = useId();

    const optionIds = options.map((option) => option.id);
    const optionIdsKey = optionIds.join("|");
    const initialSelectedKey = initialSelected.join("|");

    const [selectedIds, setSelectedIds] = useState([]);

    useEffect(() => {
        if (!open) return;

        const validSelections = new Set(
            initialSelected.filter(
                (id) =>
                    optionIds.includes(id) &&
                    !options.find((option) => option.id === id)?.disabled
            )
        );

        setSelectedIds([...validSelections]);
    }, [open, optionIdsKey, initialSelectedKey]);

    const enabledOptions = options.filter((option) => !option.disabled);
    const enabledOptionIds = enabledOptions.map((option) => option.id);

    // Options sharing an exclusiveGroup can't be selected together.
    // "Select all" picks only the first option of each group.
    const selectAllIds = enabledOptions
        .filter((option, index) =>
            !option.exclusiveGroup ||
            enabledOptions.findIndex(
                (other) => other.exclusiveGroup === option.exclusiveGroup
            ) === index
        )
        .map((option) => option.id);

    function getGroupMateIds(optionId) {
        const group = options.find((option) => option.id === optionId)
            ?.exclusiveGroup;

        if (!group) return [];

        return options
            .filter((option) =>
                option.exclusiveGroup === group && option.id !== optionId
            )
            .map((option) => option.id);
    }

    const selectedEnabledCount = enabledOptionIds.filter((id) =>
        selectedIds.includes(id)
    ).length;
    const quotaEstimate = getQuotaEstimate?.(selectedIds) ?? null;

    // A group counts as filled when any one of its options is selected.
    const allSelected =
        selectAllIds.length > 0 &&
        selectAllIds.every((id) =>
            selectedIds.includes(id) ||
            getGroupMateIds(id).some((mateId) =>
                selectedIds.includes(mateId) &&
                enabledOptionIds.includes(mateId)
            )
        );

    function handleToggle(optionId) {
        setSelectedIds((current) => {
            if (current.includes(optionId)) {
                return current.filter((id) => id !== optionId);
            }

            const groupMateIds = getGroupMateIds(optionId);

            return [
                ...current.filter((id) => !groupMateIds.includes(id)),
                optionId,
            ];
        });
    }

    function handleSelectAll() {
        setSelectedIds((current) => {
            if (allSelected) {
                return current.filter((id) => !enabledOptionIds.includes(id));
            }

            const replacedIds = selectAllIds.flatMap(getGroupMateIds);

            return [
                ...new Set([
                    ...current.filter((id) => !replacedIds.includes(id)),
                    ...selectAllIds,
                ]),
            ];
        });
    }

    function handleClose() {
        if (isSubmitting) return;
        onClose();
    }

    function handleConfirm() {
        const validSelections = selectedIds.filter((id) =>
            enabledOptionIds.includes(id)
        );

        if (isSubmitting || validSelections.length === 0) return;

        onConfirm(validSelections);
    }

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            disableEscapeKeyDown={isSubmitting}
            fullWidth
            maxWidth="sm"
            className="modal-dialog scan-selection-dialog"
            aria-labelledby={`${generatedId}-title`}
            aria-describedby={
                description ? `${generatedId}-description` : undefined
            }
        >
            <DialogTitle id={`${generatedId}-title`}>
                {title}
            </DialogTitle>

            <DialogContent>
                {description && (
                    <Typography
                        id={`${generatedId}-description`}
                        className="scan-selection-description"
                    >
                        {description}
                    </Typography>
                )}

                <Box className="scan-selection-controls">
                    <Typography className="text-secondary">
                        {selectedEnabledCount} of {selectAllIds.length} selected
                    </Typography>

                    <Button
                        className="button-secondary scan-selection-toggle"
                        onClick={handleSelectAll}
                        disabled={isSubmitting || enabledOptionIds.length === 0}
                    >
                        {allSelected ? "Clear selection" : "Select all"}
                    </Button>
                </Box>

                <FormGroup className="scan-selection-options">
                    {options.map((option) => {
                        const isSelected = selectedIds.includes(option.id);

                        return (
                            <Box
                                key={option.id}
                                className={[
                                    "card",
                                    "scan-selection-option",
                                    isSelected && "scan-selection-option--selected",
                                    option.disabled && "scan-selection-option--disabled",
                                ]
                                    .filter(Boolean)
                                    .join(" ")}
                            >
                                <FormControlLabel
                                    className="scan-selection-option-control"
                                    control={
                                        <Checkbox
                                            checked={isSelected}
                                            onChange={() => handleToggle(option.id)}
                                            disabled={isSubmitting || option.disabled}
                                            className="scan-selection-checkbox"
                                            name={`${generatedId}-${option.id}`}
                                        />
                                    }
                                    label={
                                        <Box className="scan-selection-option-label">
                                            <Typography className="scan-selection-option-title">
                                                {option.label}
                                            </Typography>

                                            {option.description && (
                                                <Typography className="scan-selection-option-description">
                                                    {option.description}
                                                </Typography>
                                            )}
                                        </Box>
                                    }
                                />
                            </Box>
                        );
                    })}
                </FormGroup>

                {getQuotaEstimate && (
                    <Box
                        className="scan-quota-estimate"
                        role="status"
                        aria-live="polite"
                    >
                        {quotaEstimate ? (
                            <>
                                <Box className="scan-quota-estimate__heading">
                                    <Typography className="scan-quota-estimate__label">
                                        Estimated YouTube API quota
                                    </Typography>
                                    <Typography className="scan-quota-estimate__value">
                                        {!quotaEstimate.commentEstimateAvailable
                                            ? quotaEstimate.units > 0
                                                ? `Partial estimate: about ${new Intl.NumberFormat().format(quotaEstimate.units)} units + unknown comment usage`
                                                : "Comment estimate unavailable"
                                            : `About ${new Intl.NumberFormat().format(quotaEstimate.units)} units`}
                                    </Typography>
                                </Box>
                                <Typography className="scan-quota-estimate__breakdown">
                                    {quotaEstimate.breakdown}
                                </Typography>
                                <Typography className="scan-quota-estimate__note">
                                    {quotaEstimate.includesCommentScan
                                        ? quotaEstimate.commentEstimateNote
                                        : "This counts YouTube quota units, not billing or AI tokens. List requests and each additional page use quota."}
                                </Typography>
                            </>
                        ) : (
                            <Typography className="scan-quota-estimate__note">
                                Select one or more scan types to estimate quota usage.
                            </Typography>
                        )}
                    </Box>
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
                    disabled={isSubmitting || selectedEnabledCount === 0}
                >
                    {confirmLabel}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

export default ScanSelectionModal;
