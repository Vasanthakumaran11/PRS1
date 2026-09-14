"""
routes/auth.py - Email + OTP authentication with TOTP 2FA support.

POST /send-otp         - Send email OTP for first-factor login
POST /verify-otp       - Verify email OTP; issues JWT immediately if 2FA is off
POST /2fa/setup        - Begin 2FA setup, return QR code + manual key + backup codes
POST /2fa/confirm      - Confirm TOTP setup before enabling 2FA
POST /2fa/verify       - Verify TOTP or backup code and issue JWT
POST /2fa/disable      - Disable 2FA after re-authentication
POST /2fa/backup-codes - Regenerate backup codes after re-authentication
GET  /me               - Get current authenticated user info
"""
import logging
import random
import re
import smtplib
import uuid
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional, List

from fastapi import APIRouter, HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt

from database import customers_col, email_otps_col
from models.customer import (
    SendEmailOTPRequest,
    VerifyEmailOTPRequest,
    TokenResponse,
    CustomerOut,
    TwoFactorConfirmRequest,
    TwoFactorVerifyRequest,
    TwoFactorDisableRequest,
    TwoFactorSetupResponse,
    BackupCodesResponse,
    VerifyEmailOTPResponse,
)
from config import (
    SECRET_KEY,
    ALGORITHM,
    ACCESS_TOKEN_EXPIRE_MINUTES,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    EMAIL_FROM,
    EMAIL_FROM_NAME,
)
from services.totp_service import (
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_totp_secret,
    make_otpauth_url,
    build_qr_code_data_url,
    generate_backup_codes,
    verify_totp_code,
    verify_backup_code,
    is_rate_limited,
    increment_rate_limit,
    reset_rate_limit,
)

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Authentication"])
security = HTTPBearer()
OTP_TTL_MINUTES = 10


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_customer(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Dependency: validates JWT and returns the customer document."""
    token = credentials.credentials
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        customer_id: str = payload.get("sub")
        if customer_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    customer = customers_col().find_one({"customerId": customer_id})
    if customer is None:
        raise credentials_exception
    return customer


def _ensure_customer_fields(customer: dict):
    update = {}
    if customer.get("twoFactorEnabled") is None:
        update["twoFactorEnabled"] = False
    if customer.get("backupCodesHash") is None:
        update["backupCodesHash"] = []
    if customer.get("totpFailedAttempts") is None:
        update["totpFailedAttempts"] = 0
    if customer.get("totpFailedWindowStart") is None:
        update["totpFailedWindowStart"] = None
    if update:
        customers_col().update_one({"customerId": customer["customerId"]}, {"$set": update})
        customer.update(update)


def _validate_two_factor_input(code: Optional[str], backup_code: Optional[str]):
    if not code and not backup_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a TOTP code or a backup code.",
        )


def _verify_two_factor(customer: dict, code: Optional[str], backup_code: Optional[str]) -> dict:
    if is_rate_limited(customer):
        logger.warning("Rate limited 2FA attempt for customerId=%s", customer["customerId"])
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many verification attempts. Try again later.",
        )

    secret = customer.get("twoFactorSecret")
    if not secret:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA setup is not complete.")

    decrypted_secret = decrypt_totp_secret(secret)
    backup_hashes = customer.get("backupCodesHash", []) or []

    if backup_code:
        code_index = verify_backup_code(backup_hashes, backup_code)
        if code_index is not None:
            updated_hashes = [h for idx, h in enumerate(backup_hashes) if idx != code_index]
            return {"valid": True, "used_backup": True, "backup_hashes": updated_hashes}

    if code and verify_totp_code(decrypted_secret, code):
        return {"valid": True, "used_backup": False, "backup_hashes": backup_hashes}

    logger.warning("Failed 2FA verification for customerId=%s", customer["customerId"])
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid TOTP or backup code.")


def _smtp_configured() -> bool:
    return bool(SMTP_USER and SMTP_PASSWORD)


def _send_email_otp(email: str, otp: str, name: str = "there") -> bool:
    """Send an OTP via SMTP email. Returns True on success, False on failure."""
    subject = "Your Revu sign-in code"
    html_body = f"""
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:480px;margin:0 auto;background:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0">
      <div style="background:linear-gradient(135deg,#0d9488,#0f766e);padding:32px 32px 24px">
        <h1 style="color:#fff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px">Revu</h1>
        <p style="color:#ccfbf1;margin:6px 0 0;font-size:13px">Product Review System</p>
      </div>
      <div style="padding:32px">
        <p style="color:#1e293b;font-size:16px;margin:0 0 8px">Hi {name},</p>
        <p style="color:#475569;font-size:15px;margin:0 0 28px">Use the code below to sign in to your Revu account. It expires in {OTP_TTL_MINUTES} minutes.</p>
        <div style="background:#fff;border:2px dashed #0d9488;border-radius:12px;padding:24px;text-align:center;margin-bottom:28px">
          <span style="font-size:40px;font-weight:900;letter-spacing:12px;color:#0f172a;font-family:monospace">{otp}</span>
        </div>
        <p style="color:#94a3b8;font-size:13px;margin:0">If you didn't request this, you can safely ignore this email.</p>
      </div>
    </div>
    """
    text_body = f"Your Revu sign-in code is: {otp}\nIt expires in {OTP_TTL_MINUTES} minutes."

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{EMAIL_FROM_NAME} <{EMAIL_FROM}>"
        msg["To"] = email
        msg.attach(MIMEText(text_body, "plain"))
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(EMAIL_FROM, [email], msg.as_string())
        return True
    except Exception as exc:
        logger.error("Email OTP send failed to=%s: %s", email, exc)
        return False


# ---------------------------------------------------------------------------
# POST /send-otp
# ---------------------------------------------------------------------------
@router.post("/send-otp")
def send_otp(data: SendEmailOTPRequest):
    email = data.email.strip().lower()
    otp = f"{random.randint(0, 999999):06d}"

    email_otps_col().update_one(
        {"email": email},
        {"$set": {
            "email": email,
            "otp": otp,
            "name": data.name,
            "expiresAt": datetime.utcnow() + timedelta(minutes=OTP_TTL_MINUTES),
        }},
        upsert=True,
    )

    if _smtp_configured():
        friendly_name = data.name or "there"
        success = _send_email_otp(email, otp, name=friendly_name)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to send OTP email. Check your SMTP settings in .env",
            )
        logger.info("Sent email OTP to=%s", email)
        return {"message": "OTP sent to your email address."}

    # Dev fallback (no SMTP configured)
    logger.info("SMTP not configured — using dev OTP fallback for email=%s", email)
    print(f"[PRS-DEV] Email OTP for {email}: {otp}")
    return {"message": "OTP sent (dev mode).", "dev_otp": otp}


# ---------------------------------------------------------------------------
# POST /verify-otp
# ---------------------------------------------------------------------------
@router.post("/verify-otp", response_model=VerifyEmailOTPResponse)
def verify_otp(data: VerifyEmailOTPRequest):
    email = data.email.strip().lower()

    record = email_otps_col().find_one({"email": email})
    if not record or record.get("otp") != data.otp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid OTP.")

    if record.get("expiresAt") < datetime.utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP expired. Please request a new one.",
        )

    email_otps_col().delete_one({"email": email})

    customer = customers_col().find_one({"email": email})
    if not customer:
        name = data.name or record.get("name") or "User"
        customer = {
            "customerId": str(uuid.uuid4()),
            "name": name,
            "email": email,
            "location": "Unknown",
            "createdAt": datetime.utcnow(),
            "twoFactorEnabled": False,
            "backupCodesHash": [],
            "totpFailedAttempts": 0,
            "totpFailedWindowStart": None,
        }
        customers_col().insert_one(customer)
    else:
        _ensure_customer_fields(customer)

    requires_2fa = bool(customer.get("twoFactorEnabled", False))

    # Issue JWT immediately when 2FA is not required
    access_token = None
    if not requires_2fa:
        access_token = create_access_token({"sub": customer["customerId"]})

    return VerifyEmailOTPResponse(
        requires_2fa=requires_2fa,
        customerId=customer["customerId"],
        name=customer["name"],
        email=customer["email"],
        access_token=access_token,
    )


# ---------------------------------------------------------------------------
# GET /me  - Protected route
# ---------------------------------------------------------------------------
@router.get("/me", response_model=CustomerOut)
def get_me(current_customer: dict = Depends(get_current_customer)):
    _ensure_customer_fields(current_customer)
    return CustomerOut(
        customerId=current_customer["customerId"],
        name=current_customer["name"],
        email=current_customer.get("email", ""),
        location=current_customer.get("location", "Unknown"),
        createdAt=current_customer["createdAt"],
        twoFactorEnabled=current_customer.get("twoFactorEnabled", False),
    )


# ---------------------------------------------------------------------------
# POST /2fa/setup
# ---------------------------------------------------------------------------
@router.post("/2fa/setup", response_model=TwoFactorSetupResponse)
def two_factor_setup(current_customer: dict = Depends(get_current_customer)):
    _ensure_customer_fields(current_customer)
    if current_customer.get("twoFactorEnabled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is already enabled.")

    secret = generate_totp_secret()
    encrypted_secret = encrypt_totp_secret(secret)
    raw_backup_codes, hashed_backup_codes = generate_backup_codes()

    customers_col().update_one(
        {"customerId": current_customer["customerId"]},
        {"$set": {
            "twoFactorSecret": encrypted_secret,
            "backupCodesHash": hashed_backup_codes,
            "twoFactorEnabled": False,
            "totpFailedAttempts": 0,
            "totpFailedWindowStart": None,
        }},
    )

    otpauth_url = make_otpauth_url(
        secret,
        account_name=current_customer.get("email") or current_customer["customerId"],
    )
    qr_code_data_url = build_qr_code_data_url(otpauth_url)

    logger.info("Started 2FA setup for customerId=%s", current_customer["customerId"])
    return TwoFactorSetupResponse(
        qrCodeDataUrl=qr_code_data_url,
        manualEntryKey=secret,
        backupCodes=raw_backup_codes,
    )


# ---------------------------------------------------------------------------
# POST /2fa/confirm
# ---------------------------------------------------------------------------
@router.post("/2fa/confirm")
def confirm_two_factor(data: TwoFactorConfirmRequest, current_customer: dict = Depends(get_current_customer)):
    _ensure_customer_fields(current_customer)
    if current_customer.get("twoFactorEnabled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is already enabled.")

    if not current_customer.get("twoFactorSecret"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA setup has not been initiated.")

    if not verify_totp_code(decrypt_totp_secret(current_customer["twoFactorSecret"]), data.code):
        current_customer.update(increment_rate_limit(current_customer))
        customers_col().update_one(
            {"customerId": current_customer["customerId"]},
            {"$set": {
                "totpFailedAttempts": current_customer["totpFailedAttempts"],
                "totpFailedWindowStart": current_customer["totpFailedWindowStart"],
            }},
        )
        logger.warning("Failed 2FA confirmation for customerId=%s", current_customer["customerId"])
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid 2FA verification code.")

    customers_col().update_one(
        {"customerId": current_customer["customerId"]},
        {"$set": {
            "twoFactorEnabled": True,
            "totpFailedAttempts": 0,
            "totpFailedWindowStart": None,
        }},
    )
    logger.info("Enabled 2FA for customerId=%s", current_customer["customerId"])
    return {"message": "Two-factor authentication enabled."}


# ---------------------------------------------------------------------------
# POST /2fa/verify
# ---------------------------------------------------------------------------
@router.post("/2fa/verify", response_model=TokenResponse)
def verify_two_factor(data: TwoFactorVerifyRequest):
    customer = customers_col().find_one({"customerId": data.customerId})
    if not customer or not customer.get("twoFactorEnabled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid 2FA verification request.")

    _ensure_customer_fields(customer)
    _validate_two_factor_input(data.code, data.backupCode)
    validations = _verify_two_factor(customer, data.code, data.backupCode)
    update_payload = reset_rate_limit()

    if validations["used_backup"]:
        update_payload["backupCodesHash"] = validations["backup_hashes"]
        logger.info("Backup code used for customerId=%s", customer["customerId"])

    customers_col().update_one(
        {"customerId": customer["customerId"]},
        {"$set": update_payload},
    )

    logger.info("Completed 2FA login for customerId=%s", customer["customerId"])
    token = create_access_token({"sub": customer["customerId"]})
    return TokenResponse(
        access_token=token,
        customerId=customer["customerId"],
        name=customer["name"],
        email=customer.get("email", ""),
    )


# ---------------------------------------------------------------------------
# POST /2fa/disable
# ---------------------------------------------------------------------------
@router.post("/2fa/disable")
def disable_two_factor(data: TwoFactorDisableRequest, current_customer: dict = Depends(get_current_customer)):
    _ensure_customer_fields(current_customer)
    if not current_customer.get("twoFactorEnabled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is not enabled.")

    _validate_two_factor_input(data.code, data.backupCode)
    validations = _verify_two_factor(current_customer, data.code, data.backupCode)

    updated_fields = {
        "twoFactorEnabled": False,
        "twoFactorSecret": None,
        "backupCodesHash": [],
        "totpFailedAttempts": 0,
        "totpFailedWindowStart": None,
    }
    if validations["used_backup"]:
        updated_fields["backupCodesHash"] = validations["backup_hashes"]

    customers_col().update_one(
        {"customerId": current_customer["customerId"]},
        {"$set": updated_fields},
    )

    logger.info("Disabled 2FA for customerId=%s", current_customer["customerId"])
    return {"message": "Two-factor authentication disabled."}


# ---------------------------------------------------------------------------
# POST /2fa/backup-codes
# ---------------------------------------------------------------------------
@router.post("/2fa/backup-codes", response_model=BackupCodesResponse)
def regenerate_backup_codes(data: TwoFactorVerifyRequest, current_customer: dict = Depends(get_current_customer)):
    _ensure_customer_fields(current_customer)
    if not current_customer.get("twoFactorEnabled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is not enabled.")

    _validate_two_factor_input(data.code, data.backupCode)
    _verify_two_factor(current_customer, data.code, data.backupCode)

    raw_backup_codes, hashed_backup_codes = generate_backup_codes()
    customers_col().update_one(
        {"customerId": current_customer["customerId"]},
        {"$set": {
            "backupCodesHash": hashed_backup_codes,
            "totpFailedAttempts": 0,
            "totpFailedWindowStart": None,
        }},
    )

    logger.info("Regenerated backup codes for customerId=%s", current_customer["customerId"])
    return BackupCodesResponse(backupCodes=raw_backup_codes)
