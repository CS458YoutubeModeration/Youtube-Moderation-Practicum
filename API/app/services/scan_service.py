from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import SessionLocal
from app.db.models.channel import Channel
from app.db.models.scan_job import ScanJob

from app.services.scan_operations.channels import (
    refresh_channel_information,
)
from app.services.scan_operations.videos import (
    refresh_video_information,
)
from app.services.scan_operations.comments import (
    refresh_channel_comments,
)


OPERATIONS = {
    "channel_info": refresh_channel_information,
    "video_info": refresh_video_information,
    "comment_info": refresh_channel_comments,
}


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def create_channel_scan(
    db: Session,
    channel_id: str,
    scans: list,
) -> ScanJob:
    channel = db.get(Channel, channel_id)

    if channel is None:
        raise ValueError("Channel not found.")

    return create_scan_job(
        db=db,
        resource_type="channel",
        resource_id=channel_id,
        scans=scans,
    )


def create_all_channels_scan(
    db: Session,
    scans: list,
) -> ScanJob:
    channel_exists = db.scalar(
        select(Channel.channel_id).limit(1)
    )

    if channel_exists is None:
        raise ValueError("There are no channels to scan.")

    return create_scan_job(
        db=db,
        resource_type="all_channels",
        resource_id=None,
        scans=scans,
    )


def create_scan_job(
    db: Session,
    resource_type: str,
    resource_id: str | None,
    scans: list,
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

    job = ScanJob(
        scan_id=str(uuid4()),
        resource_type=resource_type,
        resource_id=resource_id,
        scans=scan_values,
        status="pending",
    )

    db.add(job)
    db.commit()
    db.refresh(job)

    return job


def get_scan(db: Session, scan_id: str) -> ScanJob | None:
    return db.get(ScanJob, scan_id)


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

        job.status = "running"
        job.started_at = utc_now_naive()
        db.commit()

        try:
            if job.resource_type == "channel":
                channel_ids = [job.resource_id]
            else:
                channel_ids = list(
                    db.scalars(
                        select(Channel.channel_id).order_by(Channel.channel_id)
                    ).all()
                )

            results = {}
            total_operations = 0
            successful_operations = 0
            failed_operations = 0

            for channel_id in channel_ids:
                if channel_id is None:
                    continue

                results[channel_id] = {}

                for scan_type in job.scans:
                    total_operations += 1
                    operation = OPERATIONS[scan_type]

                    try:
                        # Each operation is isolated. A failed operation
                        # should not prevent the remaining scans.
                        operation_result = operation(db, channel_id)
                        db.commit()

                        results[channel_id][scan_type] = {
                            "status": "completed",
                            "data": operation_result,
                        }
                        successful_operations += 1

                    except Exception as exc:
                        db.rollback()

                        results[channel_id][scan_type] = {
                            "status": "failed",
                            "error": str(exc),
                        }
                        failed_operations += 1

                    # Persist progress after every operation.
                    job.results = results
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