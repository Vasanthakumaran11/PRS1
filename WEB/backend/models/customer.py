"""
models/customer.py - Pydantic schemas for customer/user data.

Auth is email + OTP based: SendEmailOTPRequest kicks off verification,
VerifyEmailOTPRequest completes it (creating the account on first success).
"""
from pydantic import BaseModel, Field, EmailStr
from typing import Optional, List
from datetime import datetime


class SendEmailOTPRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = Field(None, min_length=2, max_length=100)


class VerifyEmailOTPRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=4, max_length=6)
    name: Optional[str] = Field(None, min_length=2, max_length=100)


class TwoFactorConfirmRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=6)


class TwoFactorVerifyRequest(BaseModel):
    customerId: str
    code: Optional[str] = Field(None, min_length=6, max_length=6)
    backupCode: Optional[str] = Field(None, min_length=8, max_length=32)


class TwoFactorDisableRequest(BaseModel):
    code: Optional[str] = Field(None, min_length=6, max_length=6)
    backupCode: Optional[str] = Field(None, min_length=8, max_length=32)


class TwoFactorSetupResponse(BaseModel):
    qrCodeDataUrl: str
    manualEntryKey: str
    backupCodes: List[str]


class BackupCodesResponse(BaseModel):
    backupCodes: List[str]


class VerifyEmailOTPResponse(BaseModel):
    requires_2fa: bool
    customerId: str
    name: str
    email: str
    access_token: Optional[str] = None


class CustomerOut(BaseModel):
    customerId: str
    name: str
    email: str
    location: str
    createdAt: datetime
    twoFactorEnabled: bool = False


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    customerId: str
    name: str
    email: str
