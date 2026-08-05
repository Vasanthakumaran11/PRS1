"""
routes/auth.py - Phone + OTP authentication.

POST /send-otp       - Send (mock) OTP to a phone number
POST /verify-otp     - Verify OTP; creates the account on first success, returns JWT
GET  /me             - Get current authenticated user info
"""
import random
import uuid
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt

from database import customers_col, otp_col
from models.customer import SendOTPRequest, VerifyOTPRequest, TokenResponse, CustomerOut
from config import SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES

router = APIRouter(tags=["Authentication"])

security = HTTPBearer()

OTP_TTL_MINUTES = 5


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


# ---------------------------------------------------------------------------
# POST /send-otp
# ---------------------------------------------------------------------------
@router.post("/send-otp")
def send_otp(data: SendOTPRequest):
    phone = data.phone.strip()
    if not phone.isdigit():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid phone number.")

    otp = f"{random.randint(0, 999999):06d}"

    otp_col().update_one(
        {"phone": phone},
        {"$set": {
            "phone": phone,
            "otp": otp,
            "name": data.name,
            "expiresAt": datetime.utcnow() + timedelta(minutes=OTP_TTL_MINUTES),
        }},
        upsert=True,
    )

    # NOTE: this is a namesake/dev-only OTP flow — no SMS gateway is wired up.
    # Swap this print + dev_otp response for a real provider (e.g. Twilio/MSG91) in production.
    print(f"[PRS] OTP for {phone}: {otp}")

    return {"message": "OTP sent successfully.", "dev_otp": otp}


# ---------------------------------------------------------------------------
# POST /verify-otp
# ---------------------------------------------------------------------------
@router.post("/verify-otp", response_model=TokenResponse)
def verify_otp(data: VerifyOTPRequest):
    phone = data.phone.strip()
    record = otp_col().find_one({"phone": phone})

    if not record or record.get("otp") != data.otp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid OTP.")

    if record.get("expiresAt") < datetime.utcnow():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="OTP expired. Please request a new one.")

    otp_col().delete_one({"phone": phone})

    customer = customers_col().find_one({"phone": phone})
    if not customer:
        name = data.name or record.get("name") or "User"
        customer = {
            "customerId": str(uuid.uuid4()),
            "name": name,
            "phone": phone,
            "location": "Unknown",
            "createdAt": datetime.utcnow(),
        }
        customers_col().insert_one(customer)

    token = create_access_token({"sub": customer["customerId"]})
    return TokenResponse(
        access_token=token,
        customerId=customer["customerId"],
        name=customer["name"],
        phone=customer["phone"],
    )


# ---------------------------------------------------------------------------
# GET /me  - Protected route
# ---------------------------------------------------------------------------
@router.get("/me", response_model=CustomerOut)
def get_me(current_customer: dict = Depends(get_current_customer)):
    return CustomerOut(
        customerId=current_customer["customerId"],
        name=current_customer["name"],
        phone=current_customer.get("phone", ""),
        location=current_customer.get("location", "Unknown"),
        createdAt=current_customer["createdAt"],
    )
