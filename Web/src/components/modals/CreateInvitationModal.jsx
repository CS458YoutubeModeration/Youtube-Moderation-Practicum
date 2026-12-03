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

function CreateInvitationModal({
    open,
    workspaceId,
    canDetermineInvitePermissions = false,
    channels = [],
    grantablePermissions = [],
    onClose,
}) {
    const { notify } = useNotification();
    const [expiresInDays, setExpiresInDays] = useState("7");
    const [invitationLink, setInvitationLink] = useState("");
    const [expiresAt, setExpiresAt] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [selectedPermissions, setSelectedPermissions] = useState([]);
    const linkInputRef = useRef(null);

    useEffect(() => {
        if (open) {
            setExpiresInDays("7");
            setInvitationLink("");
            setExpiresAt(null);
            setSelectedPermissions([]);
        }
    }, [open]);

    function handleClose() {
        if (isSubmitting) return;
        onClose();
    }

    async function handleCreate(event) {
        event.preventDefault();

        const days = Number(expiresInDays);
        if (!Number.isInteger(days) || days < 1 || days > 365) {
            notify("Choose an expiration between 1 and 365 days.", "error");
            return;
        }

        setIsSubmitting(true);

        try {
            const invitation = await createWorkspaceInvitation(
                workspaceId,
                days,
                canDetermineInvitePermissions ? selectedPermissions : []
            );
            const link = new URL(
                `/invitations/accept/${encodeURIComponent(invitation.token)}`,
                window.location.origin
            ).toString();

            setInvitationLink(link);
            setExpiresAt(invitation.expires_at);
            notify("Moderator invitation created.", "success");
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

    async function handleCopyLink() {
        try {
            await navigator.clipboard.writeText(invitationLink);
            notify("Invitation link copied.", "success");
        } catch {
            linkInputRef.current?.focus();
            linkInputRef.current?.select();
            notify("Select and copy the invitation link.", "info");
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
                {invitationLink ? (
                    <div className="invitation-created">
                        <Typography className="invitation-dialog__description">
                            Share this link with the person you want to invite.
                            It can be accepted once and expires on{" "}
                            {new Date(expiresAt).toLocaleString()}.
                        </Typography>

                        <div className="invitation-link-row">
                            <input
                                ref={linkInputRef}
                                aria-label="Moderator invitation link"
                                value={invitationLink}
                                readOnly
                                onFocus={(event) => event.target.select()}
                            />
                            <Button
                                type="button"
                                className="button-secondary invitation-copy-button"
                                onClick={handleCopyLink}
                            >
                                Copy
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
                            Choose how long the invitation remains valid. Each
                            link can be accepted by one application account.
                            The new moderator will receive access to the
                            channels you can currently access. Invitations
                            start with no additional moderator permissions.
                            {canDetermineInvitePermissions
                                ? " Choose any permissions to grant below."
                                : " The workspace owner can grant permissions after acceptance."}
                        </Typography>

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

                        {canDetermineInvitePermissions && (
                            <section className="invitation-permissions">
                                <Typography component="h2">
                                    Permissions for the new moderator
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
                    {invitationLink ? "Done" : "Cancel"}
                </Button>
                {!invitationLink && (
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
