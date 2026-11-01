from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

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


router = APIRouter(tags=["Scans"])


@router.post(
    "/channels/{channel_id}/scan",
    response_model=ScanCreatedResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def scan_channel(
    channel_id: str,
    request: ScanRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    try:
        job = create_channel_scan(
            db=db,
            channel_id=channel_id,
            scans=request.scans,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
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
    db: Session = Depends(get_db),
):
    try:
        job = create_all_channels_scan(
            db=db,
            scans=request.scans,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    background_tasks.add_task(process_scan, job.scan_id)

    return ScanCreatedResponse(
        scan_id=job.scan_id,
        status=job.status,
        message="Scan queued for all connected channels.",
    )


@router.get(
    "/scans/{scan_id}",
    response_model=ScanStatusResponse,
)
def get_scan_status(
    scan_id: str,
    db: Session = Depends(get_db),
):
    job = get_scan(db, scan_id)

    if job is None:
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