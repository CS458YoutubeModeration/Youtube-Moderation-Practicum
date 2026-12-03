# app/core/config.py
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    database_url: str
    # Fallback key for workspaces that have not saved their own.
    youtube_api_key: str | None = None
    # Fernet key used to encrypt per-workspace secrets at rest.
    encryption_key: str | None = None

    secret_key: str

    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7

    frontend_url: str = "http://localhost:5173"
    cookie_secure: bool = False

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
    )


settings = Settings()