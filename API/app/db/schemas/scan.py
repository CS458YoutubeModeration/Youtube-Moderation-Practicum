from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field, model_validator


class ScanType(str, Enum):
    CHANNEL_INFO = "channel_info"
    VIDEO_INFO = "video_info"
    COMMENT_INFO = "comment_info"
    RECENT_COMMENT_INFO = "recent_comment_info"


class ScanRequest(BaseModel):
    scans: list[ScanType] = Field(min_length=1)

    @model_validator(mode="after")
    def remove_duplicates(self):
        self.scans = list(dict.fromkeys(self.scans))
        return self


class ScanCreatedResponse(BaseModel):
    scan_id: str
    status: str
    message: str


class ScanStatusResponse(BaseModel):
    scan_id: str
    resource_type: str
    resource_id: str | None
    scans: list[str]
    status: str
    results: dict | None
    error: str | None
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None