import os
from pathlib import Path
from dotenv import load_dotenv
from utils_date import get_ist_today

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / '.env')


class Config:
    PORT = int(os.getenv('PORT', '5000'))
    FLASK_ENV = os.getenv('FLASK_ENV', 'development')
    SECRET_KEY = os.getenv('SECRET_KEY', 'mediflow-ai-dev-secret-change-in-prod')
    TOKEN_EXPIRES_SECONDS = int(os.getenv('TOKEN_EXPIRES_SECONDS', '86400'))
    DATABASE_URL = os.getenv('DATABASE_URL', f"sqlite:///{(BASE_DIR / 'mediflow.db').as_posix()}")
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            'CORS_ORIGINS',
            'http://localhost:5173,http://127.0.0.1:5173',
        ).split(',')
        if origin.strip()
    ]
    TIMEZONE = 'Asia/Kolkata'
    LLM_API_KEY = os.getenv('LLM_API_KEY', '').strip()
    LLM_MODEL = os.getenv('LLM_MODEL', 'gpt-4o-mini')
    DEMO_ADMIN_EMAIL = os.getenv('DEMO_ADMIN_EMAIL', 'admin@mediflowai.in').strip().lower()
    DEMO_ADMIN_PASSWORD = os.getenv('DEMO_ADMIN_PASSWORD', 'Admin@MediFlow2026')
    DEMO_PATIENT_PASSWORD = os.getenv('DEMO_PATIENT_PASSWORD', 'Patient@MediFlow2026')
    GOVERNANCE_STATEMENT = 'Operational & Administrative Support Only – Non-Clinical System.'

    # SMTP Email Notification Service (Backend-only; never expose credentials to frontend)
    SMTP_HOST = os.getenv('SMTP_HOST', '').strip()
    SMTP_PORT = int(os.getenv('SMTP_PORT', '587') or '587')
    SMTP_USERNAME = os.getenv('SMTP_USERNAME', '').strip()
    SMTP_PASSWORD = os.getenv('SMTP_PASSWORD', '').strip()
    SMTP_FROM_EMAIL = os.getenv('SMTP_FROM_EMAIL', '').strip() or os.getenv('SMTP_USERNAME', '').strip()
    SMTP_FROM_NAME = os.getenv('SMTP_FROM_NAME', 'MediFlow AI').strip() or 'MediFlow AI'
    SMTP_USE_TLS = os.getenv('SMTP_USE_TLS', 'True').strip().lower() in ('1', 'true', 'yes', 'on')
    EMAIL_REMINDER_POLL_SECONDS = int(os.getenv('EMAIL_REMINDER_POLL_SECONDS', '60') or '60')
    EMAIL_MAX_RETRIES = int(os.getenv('EMAIL_MAX_RETRIES', '3') or '3')

    @classmethod
    def smtp_status(cls):
        missing = []
        if not cls.SMTP_HOST:
            missing.append('SMTP_HOST')
        if not cls.SMTP_USERNAME:
            missing.append('SMTP_USERNAME')
        if not cls.SMTP_PASSWORD:
            missing.append('SMTP_PASSWORD')
        if not cls.SMTP_FROM_EMAIL:
            missing.append('SMTP_FROM_EMAIL')
        configured = len(missing) == 0
        return {
            'configured': configured,
            'mode': 'smtp_configured' if configured else 'dev_mode_not_sent',
            'host': cls.SMTP_HOST or 'Not configured',
            'port': cls.SMTP_PORT,
            'fromName': cls.SMTP_FROM_NAME,
            'fromEmail': cls.SMTP_FROM_EMAIL if configured else 'Not configured',
            'useTls': cls.SMTP_USE_TLS,
            'missingFields': missing,
        }

    @staticmethod
    def clinic_today():
        return get_ist_today()
