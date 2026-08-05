"""
models/customer.py - Pydantic schemas for customer/user data.

Auth is phone + OTP based: SendOTPRequest kicks off verification,
VerifyOTPRequest completes it (creating the account on first success).
"""
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class SendOTPRequest(BaseModel):
    phone: str = Field(..., min_length=7, max_length=15)
    name: Optional[str] = Field(None, min_length=2, max_length=100)


class VerifyOTPRequest(BaseModel):
    phone: str = Field(..., min_length=7, max_length=15)
    otp: str = Field(..., min_length=4, max_length=6)
    name: Optional[str] = Field(None, min_length=2, max_length=100)


class CustomerOut(BaseModel):
    customerId: str
    name: str
    phone: str
    location: str
    createdAt: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    customerId: str
    name: str
    phone: str
