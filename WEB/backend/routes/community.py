"""
routes/community.py - Community Connect feature.

A community is a group of trusted people (family / friends) linked to the
owner account via verified email OTP. Once added, community members share
visibility of each other's reviews and platform ratings.

POST /community/invite           - Owner sends OTP to a new member's email
POST /community/confirm          - Member verifies OTP → added to owner's community
GET  /community/members          - List all confirmed members for the logged-in user
DELETE /community/members/{email}- Remove a member (owner only)
"""
import logging
import random
import smtplib
import uuid
from datetime import datetime, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from fastapi import APIRouter, HTTPException, status, Depends
from pydantic import BaseModel, EmailStr, Field
from typing import Optional

from database import community_col, customers_col, email_otps_col
from routes.auth import get_current_customer
from config import (
    SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD,
    EMAIL_FROM, EMAIL_FROM_NAME,
)

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Community"])

OTP_TTL_MINUTES = 15


# ── Schemas ────────────────────────────────────────────────────────────────
class InviteRequest(BaseModel):
    memberName: str = Field(..., min_length=2, max_length=100)
    memberEmail: EmailStr


class ConfirmInviteRequest(BaseModel):
    ownerCustomerId: str          # ID of the account that sent the invite
    memberEmail: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)
    memberName: Optional[str] = None


# ── Email helper ───────────────────────────────────────────────────────────
def _smtp_configured() -> bool:
    return bool(SMTP_USER and SMTP_PASSWORD)


def _send_invite_email(member_email: str, member_name: str, owner_name: str, otp: str) -> bool:
    subject = f"{owner_name} invited you to Revu Community Connect"
    html_body = f"""
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:480px;margin:0 auto;background:#f8fafc;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0">
      <div style="background:linear-gradient(135deg,#0d9488,#0f766e);padding:32px 32px 24px">
        <h1 style="color:#fff;margin:0;font-size:24px;font-weight:800;letter-spacing:-0.5px">Revu</h1>
        <p style="color:#ccfbf1;margin:6px 0 0;font-size:13px">Community Connect</p>
      </div>
      <div style="padding:32px">
        <p style="color:#1e293b;font-size:16px;margin:0 0 8px">Hi {member_name},</p>
        <p style="color:#475569;font-size:15px;margin:0 0 20px">
          <strong>{owner_name}</strong> has invited you to join their Revu community — 
          a trusted group where family and friends can share product insights and reviews together.
        </p>
        <p style="color:#475569;font-size:14px;margin:0 0 24px">Use the code below to confirm your membership. It expires in {OTP_TTL_MINUTES} minutes.</p>
        <div style="background:#fff;border:2px dashed #0d9488;border-radius:12px;padding:24px;text-align:center;margin-bottom:28px">
          <span style="font-size:40px;font-weight:900;letter-spacing:12px;color:#0f172a;font-family:monospace">{otp}</span>
        </div>
        <p style="color:#94a3b8;font-size:13px;margin:0">If you don't know {owner_name} or didn't expect this, you can safely ignore this email.</p>
      </div>
    </div>
    """
    text_body = f"{owner_name} invited you to Revu Community Connect.\nYour OTP: {otp}\nExpires in {OTP_TTL_MINUTES} minutes."

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{EMAIL_FROM_NAME} <{EMAIL_FROM}>"
        msg["To"] = member_email
        msg.attach(MIMEText(text_body, "plain"))
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(EMAIL_FROM, [member_email], msg.as_string())
        return True
    except Exception as exc:
        logger.error("Community invite email failed to=%s: %s", member_email, exc)
        return False


# ── Routes ─────────────────────────────────────────────────────────────────

@router.post("/community/invite", status_code=status.HTTP_200_OK)
def invite_member(
    data: InviteRequest,
    current_customer: dict = Depends(get_current_customer),
):
    """Owner sends OTP invite to a friend/family member's email."""
    owner_id = current_customer["customerId"]
    owner_name = current_customer["name"]
    member_email = data.memberEmail.strip().lower()

    # Prevent self-invite
    if member_email == current_customer.get("email", "").lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot invite yourself.",
        )

    # Prevent duplicate confirmed member
    already = community_col().find_one({
        "ownerId": owner_id,
        "memberEmail": member_email,
        "confirmed": True,
    })
    if already:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{member_email} is already in your community.",
        )

    otp = f"{random.randint(0, 999999):06d}"
    otp_key = f"community_invite:{owner_id}:{member_email}"

    email_otps_col().update_one(
        {"email": otp_key},
        {"$set": {
            "email": otp_key,
            "otp": otp,
            "memberName": data.memberName,
            "memberEmail": member_email,
            "ownerId": owner_id,
            "expiresAt": datetime.utcnow() + timedelta(minutes=OTP_TTL_MINUTES),
        }},
        upsert=True,
    )

    if _smtp_configured():
        success = _send_invite_email(member_email, data.memberName, owner_name, otp)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to send invite email. Check SMTP settings in .env",
            )
        return {"message": f"Invite OTP sent to {member_email}."}

    # Dev fallback
    logger.info("[DEV] Community invite OTP for %s: %s", member_email, otp)
    print(f"[PRS-DEV] Community invite OTP for {member_email}: {otp}")
    return {"message": "Invite sent (dev mode).", "dev_otp": otp}


@router.post("/community/confirm", status_code=status.HTTP_201_CREATED)
def confirm_invite(data: ConfirmInviteRequest):
    """Member verifies OTP → gets added to owner's community."""
    member_email = data.memberEmail.strip().lower()
    otp_key = f"community_invite:{data.ownerCustomerId}:{member_email}"

    record = email_otps_col().find_one({"email": otp_key})
    if not record or record.get("otp") != data.otp:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP.",
        )
    if record.get("expiresAt") < datetime.utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP expired. Ask the owner to send a new invite.",
        )

    email_otps_col().delete_one({"email": otp_key})

    member_name = data.memberName or record.get("memberName") or "Member"

    # Upsert the member into the community
    community_col().update_one(
        {"ownerId": data.ownerCustomerId, "memberEmail": member_email},
        {"$set": {
            "ownerId": data.ownerCustomerId,
            "memberEmail": member_email,
            "memberName": member_name,
            "confirmed": True,
            "joinedAt": datetime.utcnow(),
        }},
        upsert=True,
    )

    # Fetch owner info for response
    owner = customers_col().find_one({"customerId": data.ownerCustomerId}) or {}

    return {
        "message": f"You have joined {owner.get('name', 'the')}\'s community!",
        "ownerName": owner.get("name", ""),
    }


@router.get("/community/members")
def get_members(current_customer: dict = Depends(get_current_customer)):
    """Return all confirmed members in the current user's community."""
    members = list(community_col().find(
        {"ownerId": current_customer["customerId"], "confirmed": True},
        {"_id": 0, "memberEmail": 1, "memberName": 1, "joinedAt": 1},
    ))
    return members


@router.delete("/community/members/{member_email}", status_code=status.HTTP_200_OK)
def remove_member(
    member_email: str,
    current_customer: dict = Depends(get_current_customer),
):
    """Owner removes a member from their community."""
    result = community_col().delete_one({
        "ownerId": current_customer["customerId"],
        "memberEmail": member_email.strip().lower(),
    })
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found in your community.",
        )
    return {"message": "Member removed."}
