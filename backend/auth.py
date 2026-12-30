from functools import wraps
from flask import g, jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config
from database import SessionLocal
from models import User

_serializer = URLSafeTimedSerializer(Config.SECRET_KEY, salt='mediflow-auth-v1')


def hash_password(plain_password: str) -> str:
    return generate_password_hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    return check_password_hash(password_hash, plain_password)


def create_access_token(user: User) -> str:
    return _serializer.dumps({
        'user_id': user.id,
        'role': user.role,
        'email': user.email,
        'patient_id': user.patient_id,
        'doctor_id': user.doctor_id,
    })


def decode_access_token(token: str):
    return _serializer.loads(token, max_age=Config.TOKEN_EXPIRES_SECONDS)


def get_current_user_from_request():
    auth_header = request.headers.get('Authorization', '')
    if not auth_header.startswith('Bearer '):
        return None, 'Missing authorization token.'
    token = auth_header.split(' ', 1)[1].strip()
    if not token:
        return None, 'Empty authorization token.'

    try:
        payload = decode_access_token(token)
    except SignatureExpired:
        return None, 'Session expired. Please sign in again.'
    except BadSignature:
        return None, 'Invalid authentication token.'

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == payload.get('user_id')).first()
        if not user or not user.is_active:
            return None, 'Account is inactive or no longer exists.'
        return user.to_dict(), None
    finally:
        db.close()


def require_auth(roles=None):
    allowed = {roles} if isinstance(roles, str) else set(roles) if roles else None

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user_dict, err = get_current_user_from_request()
            if err or not user_dict:
                return jsonify({'error': err or 'Authentication required.'}), 401
            if allowed and user_dict['role'] not in allowed:
                return jsonify({'error': 'Forbidden: insufficient permissions for this portal.'}), 403
            g.current_user = user_dict
            return fn(*args, **kwargs)

        return wrapper

    return decorator
