# app/db/schemas/workspace.py
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Workspace name cannot be empty")
        return value


class WorkspaceUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Workspace name cannot be empty")
        return value


class YouTubeApiKeyUpdate(BaseModel):
    api_key: str = Field(min_length=1, max_length=200)

    @field_validator("api_key")
    @classmethod
    def validate_api_key(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("API key cannot be empty")
        return value


class YouTubeApiKeyStatus(BaseModel):
    has_key: bool
    last4: str | None
    using_fallback: bool
    # Active members sharing a personal key as a backup for this workspace.
    backup_key_count: int
    # About the current account.
    has_personal_key: bool
    # "shared", "own" or "never": how the current account's personal key
    # may be used in this workspace.
    personal_key_use: str


class AccountApiKeyStatus(BaseModel):
    has_key: bool
    last4: str | None


class PersonalKeyUseUpdate(BaseModel):
    mode: Literal["shared", "own", "never"]


class WorkspaceResponse(BaseModel):
    id: int
    name: str
    owner_id: int
    role: str
    created_at: datetime


class WorkspaceListResponse(BaseModel):
    workspaces: list[WorkspaceResponse]


class WorkspaceDetailResponse(WorkspaceResponse):
    owner_username: str
    member_count: int
    channel_count: int
