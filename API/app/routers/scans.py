# app/routers/scans.py
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    status,
)
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_account
from app.db.database import get_db
from app.db.schemas.scan import (
    ScanCreatedResponse,
    ScanRequest,
    ScanStatusResponse,
)
from app.services.scan_service import (
    create_all_channels_scan,
    create_channel_scan,
    get_scan,
    process_scan,
)
from app.services.workspace_access import (
    get_accessible_channel_ids,
)
from app.services.permission_service import require_permission


router = APIRouter(tags=["Scans"])


SCAN_PERMISSION_MAP = {
    "channel_info": ("scan_channel_metadata",),
    # This operation discovers new uploads and refreshes all saved video metadata.
    "video_info": ("scan_all_video_metadata", "scan_new_videos"),
    "comment_info": ("scan_all_comments",),
    "recent_comment_info": ("scan_all_comments",),
}


def _require_scan_permissions(db, account_id, workspace_id, scans):
    try:
        for scan in scans:
            scan_type = scan.value if hasattr(scan, "value") else str(scan)
            for permission in SCAN_PERMISSION_MAP.get(scan_type, ()):
                require_permission(
                    db,
                    account_id,
                    workspace_id,
                    permission,
                    "workspace",
                )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@router.post(
    "/channels/{channel_id}/scan",
    response_model=ScanCreatedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def scan_channel(
    channel_id: str,
    request: ScanRequest,
    background_tasks: BackgroundTasks,
    workspace_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_account=Depends(get_current_account),
):
    _require_scan_permissions(
        db,
        current_account.account_id,
        workspace_id,
        request.scans,
    )
    try:
        job = create_channel_scan(
            db=db,
            account_id=current_account.account_id,
            workspace_id=workspace_id,
            channel_id=channel_id,
            scans=request.scans,
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    background_tasks.add_task(process_scan, job.scan_id)

    return ScanCreatedResponse(
        scan_id=job.scan_id,
        status=job.status,
        message="Channel scan queued successfully.",
    )


@router.post(
    "/channels/scan",
    response_model=ScanCreatedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def scan_all_channels(
    request: ScanRequest,
    background_tasks: BackgroundTasks,
    workspace_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_account=Depends(get_current_account),
):
    _require_scan_permissions(
        db,
        current_account.account_id,
        workspace_id,
        request.scans,
    )
    try:
        job = create_all_channels_scan(
            db=db,
            account_id=current_account.account_id,
            workspace_id=workspace_id,
            scans=request.scans,
        )
    except PermissionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    background_tasks.add_task(process_scan, job.scan_id)

    return ScanCreatedResponse(
        scan_id=job.scan_id,
        status=job.status,
        message="Scan queued for all accessible workspace channels.",
    )


@router.get(
    "/scans/{scan_id}",
    response_model=ScanStatusResponse,
)
def get_scan_status(
    scan_id: str,
    workspace_id: int = Query(..., ge=1),
    db: Session = Depends(get_db),
    current_account=Depends(get_current_account),
):
    # Verify that the account is an active workspace member
    # and retrieve their currently accessible channels.
    try:
        accessible_channel_ids = set(
            get_accessible_channel_ids(
                db=db,
                account_id=current_account.account_id,
                workspace_id=workspace_id,
            )
        )
    except PermissionError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Scan job not found.",
        )

    job = get_scan(
        db=db,
        scan_id=scan_id,
        workspace_id=workspace_id,
    )

    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Scan job not found.",
        )

    # Do not expose results for channels the account can no longer access.
    job_channel_ids = set(job.channel_ids or [])

    if not job_channel_ids.issubset(accessible_channel_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Scan job not found.",
        )

    return ScanStatusResponse(
        scan_id=job.scan_id,
        resource_type=job.resource_type,
        resource_id=job.resource_id,
        scans=job.scans,
        status=job.status,
        results=job.results,
        error=job.error,
        created_at=job.created_at,
        started_at=job.started_at,
        completed_at=job.completed_at,
    )
