import { useEffect, useRef, useState } from "react";

import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Typography,
} from "@mui/material";

import { createWorkspaceInvitation } from "../../api/invitations";
import { useNotification } from "../../hooks/useNotification";
import PermissionPicker from "./PermissionPicker";

import "../../styles/Modal.css";

const USAGE_SINGLE = "single";
const USAGE_LIMITED = "limited";
const USAGE_UNLIMITED = "unlimited";

function describeUses(maxUses) {
    if (maxUses === 1) return "It can be used once";
    if (maxUses === null) {
        return "Any number of people can use it";
    }
    return `Up to ${maxUses} people can use it`;
}

function CreateInvitationModal({
    open,
    workspaceId,
    isOwner = false,
    canDetermineInvitePermissions = false,
    channels = [],
    grantablePermissions = [],
    onClose,
    onCreated,
}) {
    const { notify } = useNotification();
    const [expiresInDays, setExpiresInDays] = useState("7");
    const [usage, setUsage] = useState(USAGE_SINGLE);
    const [maxUsesInput, setMaxUsesInput] = useState("5");
    const [createdInvitation, setCreatedInvitation] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedPermissions, setSelectedPermissions] = useState([]);
    const codeInputRef = useRef(null);
    const linkInputRef = useRef(null);

    useEffect(() => {
        if (open) {
            setExpiresInDays("7");
            setUsage(USAGE_SINGLE);
            setMaxUsesInput("5");
            setCreatedInvitation(null);
            setSelectedPermissions([]);
        }
    }, [open]);

    function handleClose() {
        if (isSubmitting) return;
        onClose();
    }

    function resolveMaxUses() {
        if (!isOwner || usage === USAGE_SINGLE) return 1;
        if (usage === USAGE_UNLIMITED) return null;

        const uses = Number(maxUsesInput);
        if (!Number.isInteger(uses) || uses < 2 || uses > 1000) {
            return undefined;
        }
        return uses;
    }

    async function handleCreate(event) {
        event.preventDefault();

        const days = Number(expiresInDays);
        if (!Number.isInteger(days) || days < 1 || days > 365) {
            notify("Choose an expiration between 1 and 365 days.", "error");
            return;
        }

        const maxUses = resolveMaxUses();
        if (maxUses === undefined) {
            notify("Choose a use limit between 2 and 1000.", "error");
            return;
        }

        setIsSubmitting(true);

        try {
            const invitation = await createWorkspaceInvitation(
                workspaceId,
                days,
                canDetermineInvitePermissions ? selectedPermissions : [],
                maxUses
            );
            const link = new URL(
                `/invitations/accept/${encodeURIComponent(invitation.code)}`,
                window.location.origin
            ).toString();

            setCreatedInvitation({ ...invitation, link });
            notify("Moderator invitation created.", "success");
            onCreated?.(invitation);
        } catch (error) {
            notify(
                error.response?.data?.detail ||
                    "Unable to create the invitation.",
                "error",
                6000
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function handleCopy(value, inputRef, label) {
        try {
            await navigator.clipboard.writeText(value);
            notify(`Invitation ${label} copied.`, "success");
        } catch {
            inputRef.current?.focus();
            inputRef.current?.select();
            notify(`Select and copy the invitation ${label}.`, "info");
        }
    }

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            disableEscapeKeyDown={isSubmitting}
            fullWidth
            maxWidth={canDetermineInvitePermissions ? "md" : "sm"}
            className="modal-dialog invitation-dialog"
            aria-labelledby="invitation-dialog-title"
        >
            <DialogTitle id="invitation-dialog-title">
                Create moderator invitation
            </DialogTitle>

            <DialogContent>
                {createdInvitation ? (
                    <div className="invitation-created">
                        <Typography className="invitation-dialog__description">
                            Share this code with the people you want to
                            invite. They can enter it under{" "}
                            <strong>Join workspace</strong> in the workspace
                            menu, or open the link below.{" "}
                            {describeUses(createdInvitation.max_uses)}, and it
                            expires on{" "}
                            {new Date(
                                createdInvitation.expires_at
                            ).toLocaleString()}
                            . The code is shown only once.
                        </Typography>

                        <div className="invitation-link-row">
                            <input
                                ref={codeInputRef}
                                className="invitation-code-display"
                                aria-label="Moderator invitation code"
                                value={createdInvitation.code}
                                readOnly
                                onFocus={(event) => event.target.select()}
                            />
                            <Button
                                type="button"
                                className="button-secondary invitation-copy-button"
                                onClick={() =>
                                    handleCopy(
                                        createdInvitation.code,
                                        codeInputRef,
                                        "code"
                                    )
                                }
                            >
                                Copy code
                            </Button>
                        </div>

                        <div className="invitation-link-row">
                            <input
                                ref={linkInputRef}
                                aria-label="Moderator invitation link"
                                value={createdInvitation.link}
                                readOnly
                                onFocus={(event) => event.target.select()}
                            />
                            <Button
                                type="button"
                                className="button-secondary invitation-copy-button"
                                onClick={() =>
                                    handleCopy(
                                        createdInvitation.link,
                                        linkInputRef,
                                        "link"
                                    )
                                }
                            >
                                Copy link
                            </Button>
                        </div>
                    </div>
                ) : (
                    <form
                        id="create-invitation-form"
                        className="invitation-dialog__form"
                        onSubmit={handleCreate}
                    >
                        <Typography className="invitation-dialog__description">
                            Choose how long the invitation remains valid.
                            {isOwner
                                ? " You can make it single use or let several people join with the same code."
                                : " Each code can be used by one account."}{" "}
                            New moderators receive access to the channels you
                            can currently access. Invitations start with no
                            additional moderator permissions.
                            {canDetermineInvitePermissions
                                ? " Choose any permissions to grant below."
                                : " The workspace owner can grant permissions after acceptance."}
                        </Typography>

                        <div className="invitation-options-row">
                            <label
                                className="invitation-duration-field"
                                htmlFor="invitation-expires-days"
                            >
                                <span>Valid for (days)</span>
                                <input
                                    id="invitation-expires-days"
                                    type="number"
                                    min="1"
                                    max="365"
                                    step="1"
                                    required
                                    value={expiresInDays}
                                    onChange={(event) =>
                                        setExpiresInDays(event.target.value)
                                    }
                                />
                            </label>

                            {isOwner && (
                                <label
                                    className="invitation-duration-field"
                                    htmlFor="invitation-usage"
                                >
                                    <span>Uses</span>
                                    <select
                                        id="invitation-usage"
                                        value={usage}
                                        onChange={(event) =>
                                            setUsage(event.target.value)
                                        }
                                    >
                                        <option value={USAGE_SINGLE}>
                                            Single use
                                        </option>
                                        <option value={USAGE_LIMITED}>
                                            Limited number of uses
                                        </option>
                                        <option value={USAGE_UNLIMITED}>
                                            Unlimited until it expires
                                        </option>
                                    </select>
                                </label>
                            )}

                            {isOwner && usage === USAGE_LIMITED && (
                                <label
                                    className="invitation-duration-field"
                                    htmlFor="invitation-max-uses"
                                >
                                    <span>Maximum uses</span>
                                    <input
                                        id="invitation-max-uses"
                                        type="number"
                                        min="2"
                                        max="1000"
                                        step="1"
                                        required
                                        value={maxUsesInput}
                                        onChange={(event) =>
                                            setMaxUsesInput(event.target.value)
                                        }
                                    />
                                </label>
                            )}
                        </div>

                        {canDetermineInvitePermissions && (
                            <section className="invitation-permissions">
                                <Typography component="h2">
                                    Permissions for the new moderator
                                    {isOwner && usage !== USAGE_SINGLE
                                        ? "s"
                                        : ""}
                                </Typography>
                                <PermissionPicker
                                    workspaceId={workspaceId}
                                    channels={channels}
                                    availablePermissions={grantablePermissions}
                                    selectedPermissions={selectedPermissions}
                                    onChange={setSelectedPermissions}
                                    disabled={isSubmitting}
                                />
                            </section>
                        )}
                    </form>
                )}
            </DialogContent>

            <DialogActions>
                <Button
                    type="button"
                    className="modal-button modal-button--cancel"
                    onClick={handleClose}
                    disabled={isSubmitting}
                >
                    {createdInvitation ? "Done" : "Cancel"}
                </Button>
                {!createdInvitation && (
                    <Button
                        type="submit"
                        form="create-invitation-form"
                        className="modal-button modal-button--primary"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? "Creating…" : "Create invitation"}
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    );
}

export default CreateInvitationModal;
