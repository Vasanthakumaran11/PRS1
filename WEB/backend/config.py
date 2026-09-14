"""
config.py - Loads all environment variables for the PRS backend.
"""
import os
from dotenv import load_dotenv

# Load .env from the backend directory
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), ".env"))

MONGO_URI: str = os.getenv("MONGO_URI", "mongodb://localhost:27017").strip()
DB_NAME: str = os.getenv("DB_NAME", "prs_db").strip()
SECRET_KEY: str = os.getenv("SECRET_KEY", "fallback_secret_key_please_change").strip()
ALGORITHM: str = os.getenv("ALGORITHM", "HS256").strip()
ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440").strip())
TOTP_ENCRYPTION_KEY: str = os.getenv("TOTP_ENCRYPTION_KEY", "").strip()
TOTP_ISSUER: str = os.getenv("TOTP_ISSUER", "PRS1").strip()

# Email OTP (SMTP) settings
SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587").strip())
SMTP_USER: str = os.getenv("SMTP_USER", "").strip()
SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "").strip()
EMAIL_FROM: str = os.getenv("EMAIL_FROM", SMTP_USER).strip()
EMAIL_FROM_NAME: str = os.getenv("EMAIL_FROM_NAME", "Revu PRS").strip()
