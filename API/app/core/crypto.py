# app/core/crypto.py
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings


class EncryptionNotConfiguredError(RuntimeError):
    pass


def _get_fernet() -> Fernet:
    if not settings.encryption_key:
        raise EncryptionNotConfiguredError(
            "ENCRYPTION_KEY is not configured on the server."
        )

    return Fernet(settings.encryption_key.encode())


def encrypt_secret(value: str) -> str:
    return _get_fernet().encrypt(value.encode()).decode()


def decrypt_secret(value: str) -> str:
    try:
        return _get_fernet().decrypt(value.encode()).decode()
    except InvalidToken as exc:
        raise RuntimeError(
            "A stored secret could not be decrypted. "
            "Was ENCRYPTION_KEY changed?"
        ) from exc
