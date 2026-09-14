"""totp_service.py - TOTP and backup-code helpers for 2FA.

This module provides secure TOTP secret encryption, QR code generation,
backup-code generation, and verification helpers for the PRS backend.
"""
import base64
import os
import secrets
from datetime import datetime, timedelta
from typing import List, Optional, Tuple

import pyotp
import qrcode
from passlib.hash import bcrypt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from config import TOTP_ENCRYPTION_KEY, TOTP_ISSUER

BACKUP_CODE_COUNT = 10
BACKUP_CODE_LENGTH = 10
BACKUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

RATE_LIMIT_WINDOW = timedelta(minutes=5)
RATE_LIMIT_MAX_ATTEMPTS = 5


class TotpServiceError(Exception):
    pass


def _decode_encryption_key() -> bytes:
    if not TOTP_ENCRYPTION_KEY:
        raise TotpServiceError("TOTP_ENCRYPTION_KEY is required for encrypting secrets.")

    try:
        key_bytes = base64.urlsafe_b64decode(TOTP_ENCRYPTION_KEY)
    except Exception as exc:
        raise TotpServiceError("TOTP_ENCRYPTION_KEY must be a URL-safe base64 encoded 32-byte key.") from exc

    if len(key_bytes) != 32:
        raise TotpServiceError("TOTP_ENCRYPTION_KEY must decode to exactly 32 bytes for AES-256-GCM.")
    return key_bytes


def encrypt_totp_secret(secret: str) -> str:
    key = _decode_encryption_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, secret.encode("utf-8"), None)
    return base64.urlsafe_b64encode(nonce + ciphertext).decode("utf-8")


def decrypt_totp_secret(encrypted_secret: str) -> str:
    key = _decode_encryption_key()
    aesgcm = AESGCM(key)
    payload = base64.urlsafe_b64decode(encrypted_secret)
    nonce = payload[:12]
    ciphertext = payload[12:]
    return aesgcm.decrypt(nonce, ciphertext, None).decode("utf-8")


def generate_totp_secret() -> str:
    return pyotp.random_base32()


def make_otpauth_url(secret: str, account_name: str, issuer: Optional[str] = None) -> str:
    return pyotp.totp.TOTP(secret).provisioning_uri(name=account_name, issuer_name=issuer or TOTP_ISSUER)


def build_qr_code_data_url(otpauth_url: str) -> str:
    qr = qrcode.QRCode(box_size=4, border=2)
    qr.add_data(otpauth_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")

    from io import BytesIO

    buffered = BytesIO()
    img.save(buffered, format="PNG")
    encoded = base64.b64encode(buffered.getvalue()).decode("utf-8")
    return f"data:image/png;base64,{encoded}"


def generate_backup_codes(count: int = BACKUP_CODE_COUNT) -> Tuple[List[str], List[str]]:
    raw_codes = ["" for _ in range(count)]
    hashed_codes = []
    for idx in range(count):
        raw_code = "".join(secrets.choice(BACKUP_CODE_ALPHABET) for _ in range(BACKUP_CODE_LENGTH))
        raw_codes[idx] = raw_code
        hashed_codes.append(hash_backup_code(raw_code))
    return raw_codes, hashed_codes


def hash_backup_code(code: str) -> str:
    return bcrypt.hash(code)


def verify_backup_code(hashed_codes: List[str], code: str) -> Optional[int]:
    for idx, hashed_code in enumerate(hashed_codes):
        if bcrypt.verify(code, hashed_code):
            return idx
    return None


def verify_totp_code(secret: str, code: str) -> bool:
    totp = pyotp.TOTP(secret)
    return bool(totp.verify(code, valid_window=1))


def is_rate_limited(customer: dict) -> bool:
    window_start = customer.get("totpFailedWindowStart")
    if not window_start:
        return False
    return window_start + RATE_LIMIT_WINDOW > datetime.utcnow() and customer.get("totpFailedAttempts", 0) >= RATE_LIMIT_MAX_ATTEMPTS


def increment_rate_limit(customer: dict) -> dict:
    now = datetime.utcnow()
    window_start = customer.get("totpFailedWindowStart")
    attempts = customer.get("totpFailedAttempts", 0)

    if not window_start or window_start + RATE_LIMIT_WINDOW <= now:
        window_start = now
        attempts = 1
    else:
        attempts += 1

    return {"totpFailedAttempts": attempts, "totpFailedWindowStart": window_start}


def reset_rate_limit() -> dict:
    return {"totpFailedAttempts": 0, "totpFailedWindowStart": None}
