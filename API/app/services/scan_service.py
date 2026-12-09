# app/services/scan_service.py
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import SessionLocal
from app.db.models.channel import Channel
from app.db.models.scan_job import ScanJob

from app.integrations.youtube.key_chain import QuotaExhaustedError
from app.services.youtube_key_service import build_workspace_key_chain
from app.services.workspace_access import (
    get_accessible_channel_ids,
)

from app.services.scan_operations.channels import (
    refresh_channel_information,
)
from app.services.scan_operations.videos import (
    refresh_video_information,
)
from app.services.scan_operations.comments import (
    refresh_channel_comments,
    refresh_recent_channel_comments,
)


OPERATIONS = {
    "channel_info": refresh_channel_information,
    "video_info": refresh_video_information,
    "comment_info": refresh_channel_comments,
    "recent_comment_info": refresh_recent_channel_comments,
}


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def create_channel_scan(
    db: Session,
    account_id: int,
    workspace_id: int,
    channel_id: str,
    scans: list,
) -> ScanJob:
    accessible_channel_ids = get_accessible_channel_ids(
        db,
        account_id,
        workspace_id,
    )

    if channel_id not in accessible_channel_ids:
        raise PermissionError(
            "You do not have access to this channel."
        )

    return create_scan_job(
        db=db,
        workspace_id=workspace_id,
        requested_by_account_id=account_id,
        resource_type="channel",
        resource_id=channel_id,
        channel_ids=[channel_id],
        scans=scans,
    )


def create_all_channels_scan(
    db: Session,
    account_id: int,
    workspace_id: int,
    scans: list,
) -> ScanJob:
    accessible_channel_ids = get_accessible_channel_ids(
        db,
        account_id,
        workspace_id,
    )

    if not accessible_channel_ids:
        raise ValueError(
            "You do not have access to any channels in this workspace."
        )

    return create_scan_job(
        db=db,
        workspace_id=workspace_id,
        requested_by_account_id=account_id,
        resource_type="all_channels",
        resource_id=None,
        channel_ids=accessible_channel_ids,
        scans=scans,
    )


def create_scan_job(
    db: Session,
    workspace_id: int,
    resource_type: str,
    resource_id: str | None,
    channel_ids: list[str],
    scans: list,
    requested_by_account_id: int | None = None,
) -> ScanJob:
    scan_values = [
        scan.value if hasattr(scan, "value") else str(scan)
        for scan in scans
    ]

    invalid_scans = set(scan_values) - set(OPERATIONS)

    if invalid_scans:
        raise ValueError(
            f"Unsupported scan types: {', '.join(sorted(invalid_scans))}"
        )

    if not scan_values:
        raise ValueError("At least one scan operation is required.")

    job = ScanJob(
        scan_id=str(uuid4()),
        workspace_id=workspace_id,
        resource_type=resource_type,
        resource_id=resource_id,
        channel_ids=channel_ids,
        scans=scan_values,
        requested_by_account_id=requested_by_account_id,
        status="pending",
    )

    db.add(job)
    db.commit()
    db.refresh(job)

    return job


def get_scan(
    db: Session,
    scan_id: str,
    workspace_id: int,
) -> ScanJob | None:
    return db.scalar(
        select(ScanJob).where(
            ScanJob.scan_id == scan_id,
            ScanJob.workspace_id == workspace_id,
        )
    )


def process_scan(scan_id: str) -> None:
    """
    Background task entry point.

    Uses its own SQLAlchemy session because the request session must not
    be shared with background processing.
    """
    with SessionLocal() as db:
        job = db.get(ScanJob, scan_id)

        if job is None:
            return

        # Never fall back to a global channel query.
        channel_ids = job.channel_ids or []

        if not channel_ids:
            job.status = "failed"
            job.error = "The scan job contains no authorized channels."
            job.completed_at = utc_now_naive()
            db.commit()
            return

        try:
            api_key = build_workspace_key_chain(
                db,
                job.workspace_id,
                requested_by_account_id=job.requested_by_account_id,
                context=f"Scan {job.scan_id[:8]}",
            )
        except Exception as exc:
            job.status = "failed"
            job.error = str(exc)
            job.completed_at = utc_now_naive()
            db.commit()
            return

        job.status = "running"
        job.started_at = utc_now_naive()
        db.commit()

        try:
            results = {}
            total_operations = 0
            successful_operations = 0
            failed_operations = 0

            for channel_id in channel_ids:
                # A channel may have been deleted after job creation.
                if db.get(Channel, channel_id) is None:
                    results[channel_id] = {
                        scan_type: {
                            "status": "failed",
                            "error": "Channel no longer exists.",
                        }
                        for scan_type in job.scans
                    }
                    total_operations += len(job.scans)
                    failed_operations += len(job.scans)
                    continue

                results[channel_id] = {}

                for scan_type in job.scans:
                    total_operations += 1
                    operation = OPERATIONS.get(scan_type)

                    if operation is None:
                        results[channel_id][scan_type] = {
                            "status": "failed",
                            "error": f"Unsupported scan type: {scan_type}",
                        }
                        failed_operations += 1
                        continue

                    try:
                        operation_result = operation(db, channel_id, api_key)
                        db.commit()

                        results[channel_id][scan_type] = {
                            "status": "completed",
                            "data": operation_result,
                        }
                        successful_operations += 1

                    except QuotaExhaustedError as exc:
                        db.rollback()

                        results[channel_id][scan_type] = {
                            "status": "failed",
                            "error": str(exc),
                            "quota_exhausted": True,
                        }
                        failed_operations += 1

                    except Exception as exc:
                        db.rollback()

                        results[channel_id][scan_type] = {
                            "status": "failed",
                            "error": str(exc),
                        }
                        failed_operations += 1

                    job.results = {
                        "channels": results,
                        "summary": {
                            "channels_processed": len(results),
                            "operations_total": total_operations,
                            "operations_completed": successful_operations,
                            "operations_failed": failed_operations,
                        },
                    }
                    db.commit()

            job.results = {
                "channels": results,
                "summary": {
                    "channels_processed": len(channel_ids),
                    "operations_total": total_operations,
                    "operations_completed": successful_operations,
                    "operations_failed": failed_operations,
                },
            }

            if failed_operations == 0:
                job.status = "completed"
            elif successful_operations == 0:
                job.status = "failed"
            else:
                job.status = "partially_completed"

        except Exception as exc:
            db.rollback()
            job = db.get(ScanJob, scan_id)

            if job is not None:
                job.status = "failed"
                job.error = str(exc)

        finally:
            job = db.get(ScanJob, scan_id)

            if job is not None:
                job.completed_at = utc_now_naive()
                db.commit()
