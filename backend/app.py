import csv
import io
import json
import os
import uuid
from datetime import datetime
from flask import Flask, Response, g, jsonify, request
from sqlalchemy import text

from auth import create_access_token, hash_password, require_auth, verify_password
from config import Config
from data_pipeline import compute_sqlite_aggregates, run_csv_pipeline
from database import SessionLocal
from email_service import email_service, is_valid_email
from genai_engine import answer_assistant_query, build_operational_report, generate_operational_pdf_bytes
from ml_engine import ml_engine
from models import (
    Appointment,
    AuditLog,
    ClinicSettings,
    CsvIngestionLog,
    Department,
    Doctor,
    EmailLog,
    GeneratedReport,
    Notification,
    Patient,
    ScheduleChangeRequest,
    User,
)
from scheduler_service import reminder_scheduler
from seed_data import STANDARD_TIME_SLOTS, init_db
from utils_date import add_days_ist, get_ist_now, get_ist_time_hhmm, get_ist_today, is_past_slot_ist

app = Flask(__name__)

# Safely migrate schema and seed missing demo defaults without overwriting user data
init_db(reset=False)


@app.before_request
def handle_preflight():
    if request.method == 'OPTIONS':
        resp = app.make_default_options_response()
        return _add_cors_headers(resp)


@app.after_request
def apply_cors(resp):
    return _add_cors_headers(resp)


def _add_cors_headers(resp):
    origin = request.headers.get('Origin', '')
    if origin and (origin in Config.CORS_ORIGINS or '*' in Config.CORS_ORIGINS):
        resp.headers['Access-Control-Allow-Origin'] = origin
    else:
        resp.headers['Access-Control-Allow-Origin'] = Config.CORS_ORIGINS[0] if Config.CORS_ORIGINS else '*'
    resp.headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, PUT, DELETE, OPTIONS'
    resp.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
    return resp


def _build_clinic_ctx(db):
    settings = db.query(ClinicSettings).first()
    if not settings:
        return {
            'clinicName': 'MediFlow AI Outpatient Center (Bengaluru)',
            'clinicAddress': '100 Feet Road, Indiranagar, Bengaluru 560038',
            'clinicPhone': '+91 80 4123 8800',
            'clinicEmail': 'desk@mediflowai.in',
        }
    return {
        'clinicName': settings.clinic_name,
        'clinicAddress': settings.address,
        'clinicPhone': settings.phone,
        'clinicEmail': settings.email,
    }


def _dispatch_appointment_email(
    clinic_ctx: dict,
    *,
    email_type: str,
    apt_dict: dict,
    pat_dict: dict | None,
    doc_dict: dict | None,
    old_date: str = '',
    old_time: str = '',
    dedup_key: str | None = None,
    dispatch_async: bool = True,
):
    if not pat_dict:
        return None
    recipient = (pat_dict.get('email') or '').strip()
    payload = {
        'patientName': pat_dict.get('fullName', 'Patient'),
        'appointmentId': apt_dict.get('id', ''),
        'doctorName': (doc_dict or {}).get('name', apt_dict.get('doctorId', 'Doctor')),
        'specialization': (doc_dict or {}).get('specialization', ''),
        'department': apt_dict.get('department', ''),
        'date': apt_dict.get('date', ''),
        'time': apt_dict.get('time', ''),
        'oldDate': old_date,
        'oldTime': old_time,
        'room': (doc_dict or {}).get('room', ''),
        'status': apt_dict.get('status', 'Booked'),
        **clinic_ctx,
    }
    return email_service.queue_email(
        email_type=email_type,
        recipient_email=recipient,
        payload=payload,
        appointment_id=apt_dict.get('id'),
        patient_id=pat_dict.get('id'),
        scheduled_for=f"{apt_dict.get('date', '')} {apt_dict.get('time', '')} IST",
        dedup_key=dedup_key,
        dispatch_async=dispatch_async,
    )


def _compute_age_ist(dob_str: str) -> int:
    try:
        dob_dt = datetime.strptime(dob_str, '%Y-%m-%d').date()
        today_dt = get_ist_now().date()
        age = today_dt.year - dob_dt.year - ((today_dt.month, today_dt.day) < (dob_dt.month, dob_dt.day))
        return max(0, min(120, age))
    except Exception:
        return 30


def _lead_days(date_str: str) -> int:
    try:
        t = datetime.strptime(get_ist_today(), '%Y-%m-%d')
        d = datetime.strptime(date_str, '%Y-%m-%d')
        return max(0, (d - t).days)
    except Exception:
        return 1


def _has_conflict(db, doctor_id: str, date_str: str, time_str: str, exclude_id: str | None = None) -> bool:
    q = db.query(Appointment).filter(
        Appointment.doctor_id == doctor_id,
        Appointment.date == date_str,
        Appointment.time == time_str,
        Appointment.status.in_(['Booked', 'Confirmed', 'Pending']),
    )
    if exclude_id:
        q = q.filter(Appointment.id != exclude_id)
    return db.query(q.exists()).scalar()


def _push_notification(
    db,
    title: str,
    detail: str,
    ntype: str = 'info',
    target_role: str = 'admin',
    patient_id: str | None = None,
    appointment_id: str | None = None,
    doctor_id: str | None = None,
):
    db.add(Notification(
        id=f"notif-{int(datetime.now().timestamp() * 1000)}-{target_role}-{uuid.uuid4().hex[:6]}",
        title=title,
        detail=detail,
        time_label='Just now',
        unread=True,
        type=ntype,
        target_role=target_role,
        patient_id=patient_id,
        doctor_id=doctor_id,
        appointment_id=appointment_id,
    ))


def _write_audit(db, action: str, target_type: str, target_id: str | None, details: str):
    actor = getattr(g, 'current_user', None) or {}
    db.add(AuditLog(
        id=f"AUD-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:5]}",
        actor_user_id=actor.get('id') or 'system',
        actor_role=actor.get('role') or 'system',
        action=action,
        target_type=target_type,
        target_id=target_id,
        details=details,
    ))


def _compute_kpis(db):
    today = get_ist_today()
    patients_count = db.query(Patient).count()
    doctors = db.query(Doctor).all()
    active_doctors = [d for d in doctors if d.available]
    appointments = db.query(Appointment).all()

    todays_appts = [a for a in appointments if a.date == today]
    completed_count = sum(1 for a in appointments if a.status == 'Completed')
    cancelled_count = sum(1 for a in appointments if a.status == 'Cancelled')
    missed_count = sum(1 for a in appointments if a.status == 'Missed')
    upcoming_count = sum(
        1 for a in appointments
        if a.date >= today and a.status in ('Booked', 'Confirmed', 'Pending')
    )
    active_today = sum(1 for a in todays_appts if a.status in ('Booked', 'Confirmed', 'Pending', 'Completed'))
    total_today_capacity = sum(len(STANDARD_TIME_SLOTS) for _ in active_doctors)
    booked_today_slots = sum(1 for a in todays_appts if a.status in ('Booked', 'Confirmed', 'Pending'))
    available_today_slots = max(0, total_today_capacity - booked_today_slots)

    terminal_total = completed_count + cancelled_count + missed_count
    no_show_rate = round((missed_count / terminal_total) * 100, 1) if terminal_total > 0 else 0.0

    capacity = max(1, len(active_doctors) * len(STANDARD_TIME_SLOTS))
    utilization_pct = min(98, int(round((active_today / capacity) * 100)) + 24)

    return {
        'todayCount': len(todays_appts),
        'totalPatients': patients_count,
        'activeDoctors': len(active_doctors),
        'totalDoctors': len(doctors),
        'completedCount': completed_count,
        'cancelledCount': cancelled_count,
        'missedCount': missed_count,
        'upcomingCount': upcoming_count,
        'bookedSlotsToday': booked_today_slots,
        'availableSlotsToday': available_today_slots,
        'noShowRate': no_show_rate,
        'utilizationPct': utilization_pct,
    }


# ---------------------------------------------------------------------------
# Public Health & Clinic Directory Info
# ---------------------------------------------------------------------------

@app.get('/api/health')
def health_check():
    db = SessionLocal()
    try:
        db.execute(text('SELECT 1'))
        counts = {
            'patients': db.query(Patient).count(),
            'doctors': db.query(Doctor).count(),
            'appointments': db.query(Appointment).count(),
        }
        return jsonify({
            'status': 'healthy',
            'database': 'connected',
            'counts': counts,
            'mlTrained': ml_engine.model is not None,
            'aiMode': 'llm_connected' if Config.LLM_API_KEY else 'rule_based_fallback',
            'smtpConfigured': Config.smtp_status()['configured'],
            'schedulerRunning': reminder_scheduler.is_running(),
            'governance': Config.GOVERNANCE_STATEMENT,
            'clinicToday': get_ist_today(),
            'istTime': get_ist_time_hhmm(),
            'timezone': Config.TIMEZONE,
        })
    except Exception as exc:
        return jsonify({'status': 'error', 'error': str(exc)}), 500
    finally:
        db.close()


@app.get('/api/public/clinic-info')
def public_clinic_info():
    db = SessionLocal()
    try:
        settings = db.query(ClinicSettings).first()
        departments = [d.to_dict() for d in db.query(Department).filter(Department.is_active.is_(True)).all()]
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        return jsonify({
            'clinicToday': get_ist_today(),
            'istTime': get_ist_time_hhmm(),
            'timezone': Config.TIMEZONE,
            'settings': settings.to_dict() if settings else {},
            'departments': departments,
            'doctors': doctors,
            'governance': Config.GOVERNANCE_STATEMENT,
        })
    finally:
        db.close()


@app.get('/api/doctors/<doctor_id>/slots')
def get_doctor_slots(doctor_id):
    date_str = request.args.get('date') or get_ist_today()
    exclude_apt_id = request.args.get('exclude_id')
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor not found.'}), 404

        occupied = {
            a.time
            for a in db.query(Appointment).filter(
                Appointment.doctor_id == doctor_id,
                Appointment.date == date_str,
                Appointment.status.in_(['Booked', 'Confirmed', 'Pending']),
            ).all()
            if a.id != exclude_apt_id
        }

        slots = []
        for slot in STANDARD_TIME_SLOTS:
            in_past = is_past_slot_ist(date_str, slot)
            is_booked = slot in occupied
            slots.append({
                'time': slot,
                'available': bool(doc.available) and (not in_past) and (not is_booked),
                'booked': is_booked,
                'inPast': in_past,
            })

        return jsonify({
            'doctorId': doctor_id,
            'doctorAvailable': bool(doc.available),
            'date': date_str,
            'slots': slots,
        })
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Authentication & Account Management
# ---------------------------------------------------------------------------

@app.post('/api/auth/admin/login')
def admin_login():
    payload = request.get_json(silent=True) or {}
    email = (payload.get('email') or '').strip().lower()
    password = payload.get('password') or ''
    if not email or not password:
        return jsonify({'error': 'Email and password are required.'}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email, User.role == 'admin').first()
        if not user or not verify_password(password, user.password_hash):
            return jsonify({'error': 'Invalid admin email or password.'}), 401
        if not user.is_active:
            return jsonify({'error': 'This admin account is deactivated.'}), 403
        token = create_access_token(user)
        return jsonify({'token': token, 'user': user.to_dict()})
    finally:
        db.close()


@app.post('/api/auth/patient/login')
def patient_login():
    payload = request.get_json(silent=True) or {}
    email = (payload.get('email') or '').strip().lower()
    password = payload.get('password') or ''
    if not email or not password:
        return jsonify({'error': 'Email and password are required.'}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email, User.role == 'patient').first()
        if not user or not verify_password(password, user.password_hash):
            return jsonify({'error': 'Invalid patient email or password.'}), 401
        if not user.is_active:
            return jsonify({'error': 'Your patient account is deactivated. Contact the clinic desk.'}), 403
        pat = db.query(Patient).filter(Patient.id == user.patient_id).first() if user.patient_id else None
        if pat and not pat.is_active:
            return jsonify({'error': 'Your patient profile has been deactivated. Contact the clinic desk.'}), 403
        token = create_access_token(user)
        return jsonify({
            'token': token,
            'user': user.to_dict(),
            'patient': pat.to_dict() if pat else None,
        })
    finally:
        db.close()


@app.post('/api/auth/doctor/login')
def doctor_login():
    payload = request.get_json(silent=True) or {}
    email = (payload.get('email') or '').strip().lower()
    password = payload.get('password') or ''
    if not email or not password:
        return jsonify({'error': 'Email and password are required.'}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email, User.role == 'doctor').first()
        if not user or not verify_password(password, user.password_hash):
            return jsonify({'error': 'Invalid doctor email or password.'}), 401
        if not user.is_active:
            return jsonify({'error': 'Your doctor portal account is currently deactivated. Contact Clinic Admin.'}), 403
        doc = db.query(Doctor).filter(Doctor.id == user.doctor_id).first() if user.doctor_id else None
        if not doc:
            return jsonify({'error': 'No doctor profile is linked to this login account.'}), 404
        token = create_access_token(user)
        return jsonify({
            'token': token,
            'user': user.to_dict(),
            'doctor': doc.to_dict(),
        })
    finally:
        db.close()


@app.post('/api/auth/patient/register')
def patient_self_register():
    payload = request.get_json(silent=True) or {}
    full_name = (payload.get('fullName') or '').strip()
    dob = (payload.get('dob') or '').strip()
    gender = (payload.get('gender') or 'Prefer not to say').strip()
    email = (payload.get('email') or '').strip().lower()
    phone = (payload.get('phone') or '').strip()
    address = (payload.get('address') or '').strip()
    password = payload.get('password') or ''
    confirm_password = payload.get('confirmPassword') or ''
    consent = bool(payload.get('consent'))

    if len(full_name) < 2:
        return jsonify({'error': 'Full name is required (at least 2 characters).'}), 400
    if not dob:
        return jsonify({'error': 'Date of birth is required.'}), 400
    if '@' not in email or '.' not in email:
        return jsonify({'error': 'Enter a valid email address.'}), 400
    if len(''.join(ch for ch in phone if ch.isdigit())) < 10:
        return jsonify({'error': 'Enter a valid 10-digit Indian mobile number.'}), 400
    if len(address) < 5:
        return jsonify({'error': 'Residential address is required.'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters long.'}), 400
    if password != confirm_password:
        return jsonify({'error': 'Passwords do not match.'}), 400
    if not consent:
        return jsonify({'error': 'Please accept the Terms and Administrative Privacy Policy.'}), 400

    db = SessionLocal()
    try:
        if db.query(User).filter(User.email == email).first():
            return jsonify({'error': 'An account with this email already exists.'}), 409

        count = db.query(Patient).count()
        next_num = 2041 + count
        code = f'PT-{next_num}'
        while db.query(Patient).filter(Patient.code == code).first():
            next_num += 1
            code = f'PT-{next_num}'

        ts = int(datetime.now().timestamp() * 1000)
        pat_id = f'PAT-{ts}'
        today = get_ist_today()

        pat = Patient(
            id=pat_id,
            code=code,
            full_name=full_name,
            dob=dob,
            age=_compute_age_ist(dob),
            gender=gender or 'Prefer not to say',
            phone=phone,
            email=email,
            address=address,
            emergency_contact_name=(payload.get('emergencyContactName') or 'On File').strip(),
            emergency_contact_phone=(payload.get('emergencyContactPhone') or '').strip(),
            emergency_contact=(payload.get('emergencyContact') or 'On File').strip(),
            preferred_department=(payload.get('preferredDepartment') or 'General Medicine').strip(),
            admin_notes='Self-registered via Patient Portal.',
            avatar='',
            registered_at=today,
            is_active=True,
            is_demo=False,
        )
        db.add(pat)
        db.flush()

        user = User(
            id=f'USR-{ts}',
            email=email,
            password_hash=hash_password(password),
            role='patient',
            full_name=full_name,
            patient_id=pat.id,
            is_active=True,
        )
        db.add(user)

        _push_notification(
            db,
            'Welcome to MediFlow AI',
            f'Your patient portal account ({pat.code}) is active. You can now book outpatient appointments in Bengaluru.',
            'success',
            target_role='patient',
            patient_id=pat.id,
        )
        _push_notification(
            db,
            'New Patient Self-Registration',
            f'{pat.full_name} ({pat.code}) registered via Patient Portal.',
            'info',
            target_role='admin',
            patient_id=pat.id,
        )
        _write_audit(db, 'PATIENT_REGISTERED', 'patient', pat.id, f'{pat.full_name} ({email}) self-registered.')
        db.commit()
        db.refresh(user)
        db.refresh(pat)

        token = create_access_token(user)
        return jsonify({
            'token': token,
            'user': user.to_dict(),
            'patient': pat.to_dict(),
        }), 201
    finally:
        db.close()


@app.post('/api/auth/patient/forgot-password')
def patient_forgot_password():
    payload = request.get_json(silent=True) or {}
    email = (payload.get('email') or '').strip().lower()
    new_password = payload.get('newPassword') or ''
    if not email:
        return jsonify({'error': 'Email address is required.'}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email, User.role == 'patient').first()
        if not user:
            return jsonify({'error': 'No patient account found for that email.'}), 404
        if new_password:
            if len(new_password) < 6:
                return jsonify({'error': 'New password must be at least 6 characters.'}), 400
            user.password_hash = hash_password(new_password)
            _write_audit(db, 'PASSWORD_RESET_DEMO', 'user', user.id, f'Password reset for {email} via local reset form.')
            db.commit()
            return jsonify({
                'ok': True,
                'message': 'Password updated in SQLite. You can now sign in with your new password. (Local demo flow — external email dispatch is not connected.)',
            })
        return jsonify({
            'ok': True,
            'accountVerified': True,
            'message': 'Account verified. External email SMTP is not configured in this local environment; enter a new password below to complete the reset.',
        })
    finally:
        db.close()


@app.get('/api/auth/me')
@require_auth()
def auth_me():
    user = g.current_user
    db = SessionLocal()
    try:
        pat = None
        doc = None
        if user.get('patientId'):
            pat_obj = db.query(Patient).filter(Patient.id == user['patientId']).first()
            if pat_obj:
                pat = pat_obj.to_dict()
        if user.get('doctorId'):
            doc_obj = db.query(Doctor).filter(Doctor.id == user['doctorId']).first()
            if doc_obj:
                doc = doc_obj.to_dict()
        return jsonify({'user': user, 'patient': pat, 'doctor': doc})
    finally:
        db.close()


@app.post('/api/auth/change-password')
@require_auth()
def auth_change_password():
    payload = request.get_json(silent=True) or {}
    current_pw = payload.get('currentPassword') or ''
    new_pw = payload.get('newPassword') or ''
    if len(new_pw) < 6:
        return jsonify({'error': 'New password must be at least 6 characters.'}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == g.current_user['id']).first()
        if not user or not verify_password(current_pw, user.password_hash):
            return jsonify({'error': 'Current password is incorrect.'}), 400
        user.password_hash = hash_password(new_pw)
        _write_audit(db, 'PASSWORD_CHANGED', 'user', user.id, f'Password updated by {user.role}.')
        db.commit()
        return jsonify({'ok': True, 'message': 'Password updated successfully.'})
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Admin Bootstrap, Dashboard, Settings & Notifications
# ---------------------------------------------------------------------------

def _doctor_with_portal_account(db, doc: Doctor) -> dict:
    d_dict = doc.to_dict()
    u = db.query(User).filter(User.role == 'doctor', User.doctor_id == doc.id).first()
    d_dict['portalAccount'] = (
        {
            'hasAccount': True,
            'userId': u.id,
            'email': u.email,
            'isActive': bool(u.is_active),
            'createdAt': u.created_at,
        }
        if u
        else {'hasAccount': False}
    )
    return d_dict


@app.get('/api/bootstrap')
@require_auth('admin')
def get_bootstrap():
    db = SessionLocal()
    try:
        patients = [p.to_dict() for p in db.query(Patient).all()]
        doc_users = {
            u.doctor_id: u
            for u in db.query(User).filter(User.role == 'doctor', User.doctor_id.isnot(None)).all()
        }
        doctors = []
        for d in db.query(Doctor).all():
            d_dict = d.to_dict()
            u = doc_users.get(d.id)
            d_dict['portalAccount'] = (
                {
                    'hasAccount': True,
                    'userId': u.id,
                    'email': u.email,
                    'isActive': bool(u.is_active),
                    'createdAt': u.created_at,
                }
                if u
                else {'hasAccount': False}
            )
            doctors.append(d_dict)
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        notifications = [
            n.to_dict()
            for n in db.query(Notification)
            .filter(Notification.target_role.in_(['admin', 'all']))
            .order_by(Notification.created_at.desc())
            .all()
        ]
        csv_logs = [c.to_dict() for c in db.query(CsvIngestionLog).all()]
        settings = db.query(ClinicSettings).first()
        departments = [d.to_dict() for d in db.query(Department).all()]
        return jsonify({
            'clinicToday': get_ist_today(),
            'istTime': get_ist_time_hhmm(),
            'patients': patients,
            'doctors': doctors,
            'appointments': appointments,
            'notifications': notifications,
            'csvLogs': list(reversed(csv_logs)),
            'kpis': _compute_kpis(db),
            'settings': settings.to_dict() if settings else {},
            'departments': departments,
            'governance': Config.GOVERNANCE_STATEMENT,
        })
    finally:
        db.close()


@app.get('/api/dashboard/stats')
@require_auth('admin')
def dashboard_stats():
    db = SessionLocal()
    try:
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        depts = [d.name for d in db.query(Department).filter(Department.is_active.is_(True)).all()]
        dept_stats = []
        for dept in depts:
            d_apts = [a for a in appointments if a['department'] == dept]
            dept_stats.append({
                'department': dept,
                'completed': sum(1 for a in d_apts if a['status'] == 'Completed'),
                'upcoming': sum(1 for a in d_apts if a['status'] in ('Booked', 'Confirmed', 'Pending')),
                'cancelled': sum(1 for a in d_apts if a['status'] in ('Cancelled', 'Missed')),
                'total': len(d_apts),
            })
        return jsonify({
            'clinicToday': get_ist_today(),
            'kpis': _compute_kpis(db),
            'departmentStats': dept_stats,
        })
    finally:
        db.close()


@app.post('/api/notifications/mark-read')
@require_auth('admin')
def mark_admin_notifications_read():
    db = SessionLocal()
    try:
        db.query(Notification).filter(Notification.target_role.in_(['admin', 'all'])).update({Notification.unread: False})
        db.commit()
        return jsonify({'ok': True})
    finally:
        db.close()


@app.get('/api/settings')
@require_auth('admin')
def get_admin_settings():
    db = SessionLocal()
    try:
        settings = db.query(ClinicSettings).first()
        departments = [d.to_dict() for d in db.query(Department).all()]
        audit_logs = [
            a.to_dict()
            for a in db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(25).all()
        ]
        return jsonify({
            'settings': settings.to_dict() if settings else {},
            'departments': departments,
            'auditLogs': audit_logs,
        })
    finally:
        db.close()


@app.patch('/api/settings')
@require_auth('admin')
def update_admin_settings():
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        settings = db.query(ClinicSettings).first()
        if not settings:
            settings = ClinicSettings(id='default')
            db.add(settings)

        for field, attr in [
            ('clinicName', 'clinic_name'),
            ('phone', 'phone'),
            ('email', 'email'),
            ('address', 'address'),
            ('weekdayHours', 'weekday_hours'),
            ('saturdayHours', 'saturday_hours'),
        ]:
            if field in payload:
                setattr(settings, attr, str(payload[field]).strip())

        if 'defaultSlotDuration' in payload:
            settings.default_slot_duration = int(payload['defaultSlotDuration'])
        if 'inAppRemindersEnabled' in payload:
            settings.in_app_reminders_enabled = bool(payload['inAppRemindersEnabled'])
        if 'cancellationWindowHours' in payload:
            settings.cancellation_window_hours = int(payload['cancellationWindowHours'])

        _write_audit(db, 'SETTINGS_UPDATED', 'clinic_settings', 'default', 'Admin updated clinic operational settings.')
        db.commit()
        db.refresh(settings)
        return jsonify({'settings': settings.to_dict()})
    finally:
        db.close()


@app.post('/api/departments')
@require_auth('admin')
def create_department():
    payload = request.get_json(silent=True) or {}
    name = (payload.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Department name is required.'}), 400
    db = SessionLocal()
    try:
        if db.query(Department).filter(Department.name.ilike(name)).first():
            return jsonify({'error': 'Department already exists.'}), 409
        dept = Department(
            id=f"DEPT-{int(datetime.now().timestamp() * 1000)}",
            name=name,
            description=(payload.get('description') or 'Outpatient administrative scheduling desk').strip(),
            suite_range=(payload.get('suiteRange') or 'Ground Floor').strip(),
            is_active=True,
        )
        db.add(dept)
        _write_audit(db, 'DEPARTMENT_CREATED', 'department', dept.id, f'Added department {dept.name}.')
        db.commit()
        db.refresh(dept)
        return jsonify({'department': dept.to_dict()}), 201
    finally:
        db.close()


@app.patch('/api/departments/<dept_id>')
@require_auth('admin')
def toggle_department(dept_id):
    db = SessionLocal()
    try:
        dept = db.query(Department).filter(Department.id == dept_id).first()
        if not dept:
            return jsonify({'error': 'Department not found.'}), 404
        dept.is_active = not dept.is_active
        _write_audit(db, 'DEPARTMENT_TOGGLED', 'department', dept.id, f"{dept.name} active={dept.is_active}")
        db.commit()
        db.refresh(dept)
        return jsonify({'department': dept.to_dict()})
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Admin Patients Management
# ---------------------------------------------------------------------------

@app.get('/api/patients')
@require_auth('admin')
def list_patients():
    db = SessionLocal()
    try:
        search = (request.args.get('search') or '').strip().lower()
        department = request.args.get('department') or 'All'
        patients = [p.to_dict() for p in db.query(Patient).all()]
        if department != 'All':
            patients = [p for p in patients if p['preferredDepartment'] == department]
        if search:
            patients = [
                p for p in patients
                if search in p['fullName'].lower()
                or search in p['code'].lower()
                or search in p['phone'].lower()
                or search in p['email'].lower()
            ]
        return jsonify({'patients': patients})
    finally:
        db.close()


@app.post('/api/patients')
@require_auth('admin')
def create_patient():
    payload = request.get_json(silent=True) or {}
    full_name = (payload.get('fullName') or '').strip()
    phone = (payload.get('phone') or '').strip()
    email = (payload.get('email') or '').strip().lower()
    dob = (payload.get('dob') or '').strip()

    if len(full_name) < 2 or not phone or not email or not dob:
        return jsonify({'error': 'Full name, DOB, phone, and email are required.'}), 400

    db = SessionLocal()
    try:
        count = db.query(Patient).count()
        next_num = 2041 + count
        pat_id = f"PAT-{int(datetime.now().timestamp() * 1000)}"
        code = f"PT-{next_num}"
        while db.query(Patient).filter(Patient.code == code).first():
            next_num += 1
            code = f"PT-{next_num}"

        ec_name = (payload.get('emergencyContactName') or '').strip()
        ec_phone = (payload.get('emergencyContactPhone') or '').strip()
        emergency_contact = (
            f'{ec_name} • {ec_phone}'.strip(' •')
            if ec_name or ec_phone
            else (payload.get('emergencyContact') or 'On File').strip()
        )

        pat = Patient(
            id=pat_id,
            code=code,
            full_name=full_name,
            dob=dob,
            age=int(payload.get('age') or _compute_age_ist(dob)),
            gender=(payload.get('gender') or 'Prefer not to say').strip(),
            phone=phone,
            email=email,
            address=(payload.get('address') or 'Bengaluru, Karnataka').strip(),
            emergency_contact_name=ec_name or 'Emergency Contact',
            emergency_contact_phone=ec_phone,
            emergency_contact=emergency_contact,
            preferred_department=(payload.get('preferredDepartment') or 'General Medicine').strip(),
            admin_notes=(payload.get('adminNotes') or 'Registered via admin intake.').strip(),
            avatar=payload.get('avatar') or '',
            registered_at=get_ist_today(),
            is_active=True,
            is_demo=False,
        )
        db.add(pat)
        _push_notification(
            db,
            'New Patient Registered',
            f'{pat.full_name} ({pat.code}) added to {pat.preferred_department} directory.',
            'success',
            target_role='admin',
            patient_id=pat.id,
        )
        _write_audit(db, 'ADMIN_PATIENT_CREATED', 'patient', pat.id, f'Admin registered {pat.full_name}')
        db.commit()
        db.refresh(pat)
        return jsonify({'patient': pat.to_dict()}), 201
    finally:
        db.close()


@app.get('/api/patients/<patient_id>')
@require_auth('admin')
def get_patient_detail(patient_id):
    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == patient_id).first()
        if not pat:
            return jsonify({'error': 'Patient not found'}), 404
        apts = [
            a.to_dict()
            for a in db.query(Appointment).filter(Appointment.patient_id == patient_id).all()
        ]
        return jsonify({'patient': pat.to_dict(), 'appointments': apts})
    finally:
        db.close()


@app.patch('/api/patients/<patient_id>')
@require_auth('admin')
def update_patient(patient_id):
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == patient_id).first()
        if not pat:
            return jsonify({'error': 'Patient not found'}), 404
        if 'adminNotes' in payload:
            pat.admin_notes = (payload.get('adminNotes') or '').strip()
        if 'phone' in payload:
            pat.phone = (payload.get('phone') or pat.phone).strip()
        if 'email' in payload:
            pat.email = (payload.get('email') or pat.email).strip().lower()
        if 'address' in payload:
            pat.address = (payload.get('address') or pat.address).strip()
        if 'preferredDepartment' in payload:
            pat.preferred_department = (payload.get('preferredDepartment') or pat.preferred_department).strip()
        if 'isActive' in payload:
            pat.is_active = bool(payload['isActive'])
            linked_user = db.query(User).filter(User.patient_id == patient_id).first()
            if linked_user:
                linked_user.is_active = bool(payload['isActive'])
        _write_audit(db, 'ADMIN_PATIENT_UPDATED', 'patient', pat.id, f'Updated patient {pat.code}')
        db.commit()
        db.refresh(pat)
        return jsonify({'patient': pat.to_dict()})
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Admin Doctors Management
# ---------------------------------------------------------------------------

@app.get('/api/doctors')
@require_auth('admin')
def list_doctors():
    db = SessionLocal()
    try:
        doc_users = {
            u.doctor_id: u
            for u in db.query(User).filter(User.role == 'doctor', User.doctor_id.isnot(None)).all()
        }
        docs = []
        for d in db.query(Doctor).all():
            d_dict = d.to_dict()
            u = doc_users.get(d.id)
            d_dict['portalAccount'] = (
                {
                    'hasAccount': True,
                    'userId': u.id,
                    'email': u.email,
                    'isActive': bool(u.is_active),
                    'createdAt': u.created_at,
                }
                if u
                else {'hasAccount': False}
            )
            docs.append(d_dict)
        return jsonify({'doctors': docs})
    finally:
        db.close()


@app.post('/api/admin/doctors/<doctor_id>/account')
@require_auth('admin')
def admin_create_doctor_account(doctor_id):
    payload = request.get_json(silent=True) or {}
    email = (payload.get('email') or '').strip().lower()
    password = payload.get('password') or ''
    if not is_valid_email(email):
        return jsonify({'error': 'A valid doctor login email address is required.'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters long.'}), 400

    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor record not found.'}), 404

        existing_linked = db.query(User).filter(User.role == 'doctor', User.doctor_id == doctor_id).first()
        if existing_linked:
            return jsonify({'error': 'This doctor already has a linked portal login account.'}), 409

        if db.query(User).filter(User.email == email).first():
            return jsonify({'error': 'That email address is already associated with another user account.'}), 409

        doc.email = email
        user = User(
            id=f"USR-DOC-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:4]}",
            email=email,
            password_hash=hash_password(password),
            role='doctor',
            full_name=doc.name,
            patient_id=None,
            doctor_id=doc.id,
            is_active=True,
        )
        db.add(user)
        _push_notification(
            db,
            'Doctor Portal Account Activated',
            f'Welcome to the MediFlow AI Doctor Portal, {doc.name}. Your account is linked to {doc.department} ({doc.room}).',
            'success',
            target_role='doctor',
            doctor_id=doc.id,
        )
        _push_notification(
            db,
            'Doctor Account Provisioned',
            f'Portal login enabled for {doc.name} ({email}).',
            'success',
            target_role='admin',
            doctor_id=doc.id,
        )
        _write_audit(db, 'ADMIN_DOCTOR_ACCOUNT_CREATED', 'doctor', doc.id, f'Created portal login for {doc.name} ({email})')
        db.commit()
        db.refresh(doc)
        db.refresh(user)
        d_dict = doc.to_dict()
        d_dict['portalAccount'] = {
            'hasAccount': True,
            'userId': user.id,
            'email': user.email,
            'isActive': bool(user.is_active),
            'createdAt': user.created_at,
        }
        return jsonify({'doctor': d_dict, 'account': d_dict['portalAccount']}), 201
    finally:
        db.close()


@app.patch('/api/admin/doctors/<doctor_id>/account/status')
@require_auth('admin')
def admin_toggle_doctor_account_status(doctor_id):
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor record not found.'}), 404
        user = db.query(User).filter(User.role == 'doctor', User.doctor_id == doctor_id).first()
        if not user:
            return jsonify({'error': 'This doctor does not have a portal login account yet.'}), 404
        if 'isActive' in payload:
            user.is_active = bool(payload['isActive'])
        else:
            user.is_active = not bool(user.is_active)
        if 'newPassword' in payload and (payload.get('newPassword') or '').strip():
            new_pw = payload['newPassword'].strip()
            if len(new_pw) < 6:
                return jsonify({'error': 'New password must be at least 6 characters.'}), 400
            user.password_hash = hash_password(new_pw)
        _write_audit(
            db,
            'ADMIN_DOCTOR_ACCOUNT_STATUS',
            'doctor',
            doc.id,
            f"Doctor portal login for {doc.name} set active={user.is_active}",
        )
        db.commit()
        db.refresh(user)
        d_dict = doc.to_dict()
        d_dict['portalAccount'] = {
            'hasAccount': True,
            'userId': user.id,
            'email': user.email,
            'isActive': bool(user.is_active),
            'createdAt': user.created_at,
        }
        return jsonify({'doctor': d_dict, 'account': d_dict['portalAccount']})
    finally:
        db.close()


@app.get('/api/admin/schedule-requests')
@require_auth('admin')
def admin_list_schedule_requests():
    status_filter = (request.args.get('status') or '').strip()
    db = SessionLocal()
    try:
        q = db.query(ScheduleChangeRequest).order_by(ScheduleChangeRequest.created_at.desc())
        if status_filter and status_filter != 'All':
            q = q.filter(ScheduleChangeRequest.status == status_filter)
        rows = q.all()
        docs = {d.id: d.to_dict() for d in db.query(Doctor).all()}
        active_apts = db.query(Appointment).filter(
            Appointment.status.in_(['Booked', 'Confirmed', 'Pending'])
        ).all()

        enriched = []
        for req in rows:
            rd = req.to_dict()
            doc = docs.get(req.doctor_id, {})
            conflicts = 0
            if req.requested_date:
                conflicts = sum(
                    1 for a in active_apts
                    if a.doctor_id == req.doctor_id and a.date == req.requested_date
                )
            enriched.append({
                **rd,
                'doctorName': doc.get('name', req.doctor_id),
                'department': doc.get('department', ''),
                'specialization': doc.get('specialization', ''),
                'doctorPhoto': doc.get('photo', ''),
                'conflictingAppointmentsCount': conflicts,
            })
        return jsonify({'requests': enriched})
    finally:
        db.close()


@app.post('/api/admin/schedule-requests/<req_id>/decision')
@require_auth('admin')
def admin_decide_schedule_request(req_id):
    payload = request.get_json(silent=True) or {}
    decision = (payload.get('decision') or '').strip()
    admin_note = (payload.get('adminNote') or '').strip()
    if decision not in ('Approved', 'Rejected'):
        return jsonify({'error': 'Decision must be Approved or Rejected.'}), 400

    db = SessionLocal()
    try:
        req = db.query(ScheduleChangeRequest).filter(ScheduleChangeRequest.id == req_id).first()
        if not req:
            return jsonify({'error': 'Schedule change request not found.'}), 404
        if req.status != 'Pending':
            return jsonify({'error': f'This request has already been {req.status.lower()}.'}), 400

        doc = db.query(Doctor).filter(Doctor.id == req.doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor record not found.'}), 404

        now_iso = get_ist_now().isoformat(timespec='seconds')
        req.status = decision
        req.reviewed_by = (g.current_user or {}).get('email', 'admin')
        req.reviewed_at = now_iso

        conflicts_on_date = 0
        if req.requested_date:
            conflicts_on_date = db.query(Appointment).filter(
                Appointment.doctor_id == doc.id,
                Appointment.date == req.requested_date,
                Appointment.status.in_(['Booked', 'Confirmed', 'Pending']),
            ).count()

        if decision == 'Approved':
            # Apply approved schedule change WITHOUT auto-cancelling existing booked appointments
            if req.request_type == 'AVAILABILITY_TOGGLE' and req.requested_available is not None:
                doc.available = bool(req.requested_available)
            elif req.request_type == 'SHIFT_CHANGE':
                if req.requested_shift_start:
                    doc.shift_start = req.requested_shift_start
                if req.requested_shift_end:
                    doc.shift_end = req.requested_shift_end
            elif req.request_type == 'WORKING_DAYS_CHANGE' and req.requested_working_days_json:
                doc.working_days_json = req.requested_working_days_json
            elif req.request_type == 'UNAVAILABLE_DAY':
                # Record day-off approval without cancelling pre-existing bookings
                pass

            if conflicts_on_date > 0 and not admin_note:
                admin_note = f'Approved. Note: {conflicts_on_date} existing active booking(s) remain untouched and require manual coordination if needed.'

        req.admin_note = admin_note or f'{decision} by Clinic Administration.'

        _push_notification(
            db,
            f'Schedule Request {decision}',
            f"Your {req.request_type.replace('_', ' ').title()} request"
            + (f" for {req.requested_date}" if req.requested_date else '')
            + f" has been {decision.lower()}. {req.admin_note}",
            'success' if decision == 'Approved' else 'warning',
            target_role='doctor',
            doctor_id=doc.id,
        )
        _write_audit(
            db,
            f'ADMIN_SCHEDULE_REQUEST_{decision.upper()}',
            'schedule_request',
            req.id,
            f'{doc.name}: {req.request_type} -> {decision} ({req.admin_note})',
        )
        clinic_ctx = _build_clinic_ctx(db)
        doc_d = doc.to_dict()
        req_d = req.to_dict()
        db.commit()

        if doc_d.get('email') and is_valid_email(doc_d['email']):
            email_service.queue_email(
                email_type='DOCTOR_SCHEDULE_DECISION',
                recipient_email=doc_d['email'],
                payload={
                    'doctorName': doc_d['name'],
                    'decision': decision,
                    'requestType': req_d['requestType'].replace('_', ' ').title(),
                    'date': req_d.get('requestedDate') or get_ist_today(),
                    'shiftRange': (
                        f"{req_d.get('requestedShiftStart')}-{req_d.get('requestedShiftEnd')}"
                        if req_d.get('requestedShiftStart')
                        else ''
                    ),
                    'adminNote': req_d['adminNote'],
                    **clinic_ctx,
                },
                dedup_key=f"{req_d['id']}|DECISION|{decision}",
                dispatch_async=True,
            )

        return jsonify({'request': req_d, 'doctor': doc_d})
    finally:
        db.close()


@app.post('/api/doctors')
@require_auth('admin')
def create_doctor():
    payload = request.get_json(silent=True) or {}
    name = (payload.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Doctor name is required.'}), 400
    db = SessionLocal()
    try:
        doc_id = f"DOC-{int(datetime.now().timestamp() * 1000)}"
        slug = '.'.join(name.lower().replace('dr.', '').split()) or 'doctor'
        doc = Doctor(
            id=doc_id,
            name=name,
            department=(payload.get('department') or 'General Medicine').strip(),
            specialization=(payload.get('specialization') or 'Outpatient Desk').strip(),
            room=(payload.get('room') or 'Suite 110').strip(),
            phone=(payload.get('phone') or '+91 80 4123 8999').strip(),
            email=(payload.get('email') or f'{slug}@mediflowai.in').strip(),
            working_days_json=json.dumps(payload.get('workingDays') or ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']),
            shift_start=payload.get('shiftStart') or '09:00',
            shift_end=payload.get('shiftEnd') or '17:00',
            slot_duration_minutes=int(payload.get('slotDurationMinutes') or 30),
            available=bool(payload.get('available', True)),
            experience_years=int(payload.get('experienceYears') or 5),
            photo=payload.get('photo') or 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=320&q=80',
            daily_capacity=int(payload.get('dailyCapacity') or 12),
            is_demo=False,
        )
        db.add(doc)
        _push_notification(
            db,
            'Doctor Added to Directory',
            f'{doc.name} ({doc.department}) added to active clinic roster.',
            'success',
            target_role='admin',
        )
        _write_audit(db, 'DOCTOR_CREATED', 'doctor', doc.id, f'Added {doc.name}')
        db.commit()
        db.refresh(doc)
        return jsonify({'doctor': doc.to_dict()}), 201
    finally:
        db.close()


@app.patch('/api/doctors/<doctor_id>')
@require_auth('admin')
def update_doctor(doctor_id):
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor not found'}), 404
        if 'name' in payload and payload['name'].strip():
            doc.name = payload['name'].strip()
        if 'department' in payload:
            doc.department = payload['department']
        if 'specialization' in payload:
            doc.specialization = payload['specialization']
        if 'room' in payload:
            doc.room = payload['room']
        if 'phone' in payload:
            doc.phone = payload['phone']
        if 'email' in payload:
            doc.email = payload['email']
        if 'shiftStart' in payload:
            doc.shift_start = payload['shiftStart']
        if 'shiftEnd' in payload:
            doc.shift_end = payload['shiftEnd']
        if 'slotDurationMinutes' in payload:
            doc.slot_duration_minutes = int(payload['slotDurationMinutes'])
        if 'workingDays' in payload:
            doc.working_days_json = json.dumps(payload['workingDays'])
        if 'available' in payload:
            doc.available = bool(payload['available'])
        _push_notification(
            db,
            'Schedule Profile Updated',
            f"Admin updated your shift schedule ({doc.shift_start}–{doc.shift_end} IST, {doc.room}).",
            'info',
            target_role='doctor',
            doctor_id=doc.id,
        )
        _write_audit(db, 'DOCTOR_UPDATED', 'doctor', doc.id, f'Updated {doc.name}')
        db.commit()
        db.refresh(doc)
        return jsonify({'doctor': _doctor_with_portal_account(db, doc)})
    finally:
        db.close()


@app.patch('/api/doctors/<doctor_id>/availability')
@require_auth('admin')
def toggle_doctor_availability(doctor_id):
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor not found'}), 404
        doc.available = bool(payload['available']) if 'available' in payload else (not doc.available)
        _push_notification(
            db,
            'Doctor Availability Updated',
            f"{doc.name} marked {'Available' if doc.available else 'Unavailable'}.",
            'info',
            target_role='admin',
            doctor_id=doc.id,
        )
        _push_notification(
            db,
            'Availability Status Changed',
            f"Clinic Admin marked your scheduling status as {'Available' if doc.available else 'Unavailable'}.",
            'info' if doc.available else 'warning',
            target_role='doctor',
            doctor_id=doc.id,
        )
        _write_audit(db, 'DOCTOR_AVAILABILITY_CHANGED', 'doctor', doc.id, f'{doc.name} available={doc.available}')
        db.commit()
        db.refresh(doc)
        return jsonify({'doctor': _doctor_with_portal_account(db, doc)})
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Admin Appointments Management
# ---------------------------------------------------------------------------

@app.get('/api/appointments')
@require_auth('admin')
def list_appointments():
    db = SessionLocal()
    try:
        q = db.query(Appointment)
        if request.args.get('date'):
            q = q.filter(Appointment.date == request.args.get('date'))
        if request.args.get('doctor_id'):
            q = q.filter(Appointment.doctor_id == request.args.get('doctor_id'))
        if request.args.get('department') and request.args.get('department') != 'All':
            q = q.filter(Appointment.department == request.args.get('department'))
        if request.args.get('status') and request.args.get('status') != 'All':
            q = q.filter(Appointment.status == request.args.get('status'))
        apts = [a.to_dict() for a in q.all()]
        return jsonify({'appointments': apts})
    finally:
        db.close()


@app.post('/api/appointments')
@require_auth('admin')
def create_appointment():
    payload = request.get_json(silent=True) or {}
    patient_id = payload.get('patientId')
    doctor_id = payload.get('doctorId')
    date_str = payload.get('date')
    time_str = payload.get('time')

    if not patient_id or not doctor_id or not date_str or not time_str:
        return jsonify({'error': 'patientId, doctorId, date, and time are required.'}), 400
    if is_past_slot_ist(date_str, time_str):
        return jsonify({'error': 'Cannot book an appointment in the past (IST).'}), 400

    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == patient_id).first()
        if not pat or not pat.is_active:
            return jsonify({'error': 'Active patient record not found.'}), 404
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor record not found.'}), 404
        if not doc.available:
            return jsonify({'error': f'{doc.name} is currently unavailable for booking.'}), 400
        if _has_conflict(db, doctor_id, date_str, time_str):
            return jsonify({'error': 'Slot conflict: this doctor already has an active booking at that time.'}), 409

        lead = _lead_days(date_str)
        apt = Appointment(
            id=f"APT-{int(datetime.now().timestamp() * 1000) % 1000000}",
            patient_id=patient_id,
            doctor_id=doctor_id,
            department=payload.get('department') or doc.department,
            date=date_str,
            time=time_str,
            status='Booked',
            visit_reason=payload.get('visitReason') or 'Routine Scheduled Follow-Up',
            lead_time_days=lead,
            reminder_sent=lead <= 1,
            reminder_preference=payload.get('reminderPreference') or 'In-App Notification',
            notes=(payload.get('notes') or 'Scheduled via Admin Desk.').strip(),
        )
        db.add(apt)
        _push_notification(
            db,
            'Appointment Booked',
            f'{pat.full_name} • {doc.name} ({date_str} {time_str} IST)',
            'success',
            target_role='admin',
            patient_id=pat.id,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Appointment Confirmed by Clinic Desk',
            f'Your appointment with {doc.name} ({doc.department}, {doc.room}) is booked for {date_str} at {time_str} IST.',
            'success',
            target_role='patient',
            patient_id=pat.id,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'New Appointment Assigned',
            f'{pat.full_name} ({pat.code}) scheduled for {date_str} at {time_str} IST ({apt.visit_reason}).',
            'info',
            target_role='doctor',
            patient_id=pat.id,
            doctor_id=doc.id,
            appointment_id=apt.id,
        )
        _write_audit(db, 'ADMIN_APPOINTMENT_BOOKED', 'appointment', apt.id, f'{pat.full_name} -> {doc.name} ({date_str} {time_str})')
        clinic_ctx = _build_clinic_ctx(db)
        pat_d, doc_d = pat.to_dict(), doc.to_dict()
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        _dispatch_appointment_email(
            clinic_ctx,
            email_type='APPOINTMENT_CONFIRMATION',
            apt_dict=apt_d,
            pat_dict=pat_d,
            doc_dict=doc_d,
            dedup_key=f"{apt.id}|APPOINTMENT_CONFIRMATION|{apt.date}|{apt.time}",
        )
        return jsonify({'appointment': apt_d}), 201
    finally:
        db.close()


@app.patch('/api/appointments/<apt_id>')
@require_auth('admin')
def update_appointment(apt_id):
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found'}), 404

        new_doc_id = payload.get('doctorId', apt.doctor_id)
        new_date = payload.get('date', apt.date)
        new_time = payload.get('time', apt.time)
        old_doc_id = apt.doctor_id
        old_date, old_time = apt.date, apt.time
        is_reschedule = (
            new_doc_id != apt.doctor_id or new_date != apt.date or new_time != apt.time
        )

        reschedule_doc = None
        if is_reschedule:
            if is_past_slot_ist(new_date, new_time):
                return jsonify({'error': 'Cannot reschedule to a past date or IST time slot.'}), 400
            doc = db.query(Doctor).filter(Doctor.id == new_doc_id).first()
            if not doc or not doc.available:
                return jsonify({'error': 'Selected doctor is unavailable for rescheduling.'}), 400
            if _has_conflict(db, new_doc_id, new_date, new_time, exclude_id=apt.id):
                return jsonify({'error': 'Cannot reschedule: selected time slot is already occupied.'}), 409
            apt.doctor_id = new_doc_id
            apt.department = doc.department
            apt.date = new_date
            apt.time = new_time
            apt.status = 'Confirmed'
            apt.lead_time_days = _lead_days(new_date)
            apt.notes = f'Rescheduled to {new_date} {new_time} IST.'
            reschedule_doc = doc
            pat = db.query(Patient).filter(Patient.id == apt.patient_id).first()
            _push_notification(
                db,
                'Appointment Rescheduled',
                f"{pat.full_name if pat else apt.patient_id} moved to {new_date} at {new_time} IST.",
                'info',
                target_role='admin',
                patient_id=apt.patient_id,
                appointment_id=apt.id,
            )
            _push_notification(
                db,
                'Appointment Rescheduled',
                f'Your appointment with {doc.name} ({doc.room}) has been updated to {new_date} at {new_time} IST.',
                'info',
                target_role='patient',
                patient_id=apt.patient_id,
                appointment_id=apt.id,
            )
            _push_notification(
                db,
                'Appointment Rescheduled',
                f"{pat.full_name if pat else apt.patient_id} slot moved to {new_date} at {new_time} IST.",
                'info',
                target_role='doctor',
                patient_id=apt.patient_id,
                doctor_id=doc.id,
                appointment_id=apt.id,
            )
            if old_doc_id != doc.id:
                _push_notification(
                    db,
                    'Appointment Reassigned',
                    f"{pat.full_name if pat else apt.patient_id} ({old_date} {old_time} IST) was reassigned from your schedule.",
                    'warning',
                    target_role='doctor',
                    patient_id=apt.patient_id,
                    doctor_id=old_doc_id,
                    appointment_id=apt.id,
                )
            _write_audit(db, 'ADMIN_APPOINTMENT_RESCHEDULED', 'appointment', apt.id, f'Moved to {new_date} {new_time}')

        if 'status' in payload and not is_reschedule:
            apt.status = payload['status']
            _write_audit(db, 'ADMIN_APPOINTMENT_STATUS', 'appointment', apt.id, f"Status -> {apt.status}")
        if 'reminderSent' in payload:
            apt.reminder_sent = bool(payload['reminderSent'])
        if 'notes' in payload and not is_reschedule:
            apt.notes = payload['notes']

        clinic_ctx = _build_clinic_ctx(db)
        pat_obj = db.query(Patient).filter(Patient.id == apt.patient_id).first()
        pat_d = pat_obj.to_dict() if pat_obj else None
        doc_d = reschedule_doc.to_dict() if reschedule_doc else None
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        if is_reschedule and pat_d:
            _dispatch_appointment_email(
                clinic_ctx,
                email_type='APPOINTMENT_RESCHEDULED',
                apt_dict=apt_d,
                pat_dict=pat_d,
                doc_dict=doc_d,
                old_date=old_date,
                old_time=old_time,
                dedup_key=f"{apt.id}|APPOINTMENT_RESCHEDULED|{old_date}|{old_time}->{apt.date}|{apt.time}",
            )
        return jsonify({'appointment': apt_d})
    finally:
        db.close()


@app.post('/api/appointments/<apt_id>/cancel')
@require_auth('admin')
def cancel_appointment(apt_id):
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found'}), 404
        apt.status = 'Cancelled'
        apt.notes = payload.get('reason') or 'Cancelled at administrative desk.'
        pat = db.query(Patient).filter(Patient.id == apt.patient_id).first()
        _push_notification(
            db,
            'Appointment Cancelled',
            f"{pat.full_name if pat else apt.patient_id} ({apt.date} {apt.time} IST) marked Cancelled.",
            'danger',
            target_role='admin',
            patient_id=apt.patient_id,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Appointment Cancelled',
            f'Your appointment scheduled for {apt.date} at {apt.time} IST has been cancelled.',
            'warning',
            target_role='patient',
            patient_id=apt.patient_id,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Appointment Cancelled',
            f"{pat.full_name if pat else apt.patient_id} ({apt.date} {apt.time} IST) was cancelled.",
            'warning',
            target_role='doctor',
            patient_id=apt.patient_id,
            doctor_id=apt.doctor_id,
            appointment_id=apt.id,
        )
        _write_audit(db, 'ADMIN_APPOINTMENT_CANCELLED', 'appointment', apt.id, apt.notes)
        clinic_ctx = _build_clinic_ctx(db)
        doc = db.query(Doctor).filter(Doctor.id == apt.doctor_id).first()
        pat_d = pat.to_dict() if pat else None
        doc_d = doc.to_dict() if doc else None
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        if pat_d:
            _dispatch_appointment_email(
                clinic_ctx,
                email_type='APPOINTMENT_CANCELLED',
                apt_dict=apt_d,
                pat_dict=pat_d,
                doc_dict=doc_d,
                dedup_key=f"{apt.id}|APPOINTMENT_CANCELLED|{apt.date}|{apt.time}",
            )
        return jsonify({'appointment': apt_d})
    finally:
        db.close()


@app.post('/api/appointments/<apt_id>/reminder')
@require_auth('admin')
def send_appointment_reminder(apt_id):
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found'}), 404
        if apt.status not in ('Booked', 'Confirmed', 'Pending'):
            return jsonify({'error': f'Reminders can only be sent for active appointments (current status: {apt.status}).'}), 400

        now_ist = get_ist_now()
        last_ts = apt.last_reminder_sent_at
        if not last_ts:
            recent_audit = (
                db.query(AuditLog)
                .filter(
                    AuditLog.action == 'ADMIN_REMINDER_SENT',
                    AuditLog.target_id == apt.id,
                )
                .order_by(AuditLog.created_at.desc())
                .first()
            )
            if recent_audit:
                last_ts = recent_audit.created_at

        if last_ts:
            try:
                last_dt = datetime.fromisoformat(last_ts.replace('Z', '+00:00'))
                if last_dt.tzinfo is not None:
                    last_dt = last_dt.astimezone(now_ist.tzinfo)
                else:
                    last_dt = last_dt.replace(tzinfo=now_ist.tzinfo)
                hours_elapsed = (now_ist - last_dt).total_seconds() / 3600.0
                if hours_elapsed < 12.0:
                    return jsonify({
                        'error': (
                            f'Duplicate reminder prevented: an in-app reminder was already sent at '
                            f'{last_ts[:16].replace("T", " ")} IST (12-hour cooldown).'
                        ),
                        'duplicate': True,
                        'lastReminderSentAt': last_ts,
                    }), 409
            except Exception:
                pass

        now_iso = now_ist.isoformat(timespec='seconds')
        apt.reminder_sent = True
        apt.last_reminder_sent_at = now_iso
        if apt.status == 'Pending':
            apt.status = 'Confirmed'
        pat = db.query(Patient).filter(Patient.id == apt.patient_id).first()
        doc = db.query(Doctor).filter(Doctor.id == apt.doctor_id).first()
        _push_notification(
            db,
            'In-App Reminder Dispatched',
            f"In-app reminder sent to {pat.full_name if pat else apt.patient_id} for {apt.date} {apt.time} IST.",
            'success',
            target_role='admin',
            patient_id=apt.patient_id,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Appointment Reminder',
            f"Reminder: You have an upcoming appointment with {doc.name if doc else 'Doctor'} ({apt.department}) on {apt.date} at {apt.time} IST.",
            'info',
            target_role='patient',
            patient_id=apt.patient_id,
            appointment_id=apt.id,
        )
        _write_audit(
            db,
            'ADMIN_REMINDER_SENT',
            'appointment',
            apt.id,
            f"Dispatched reminder to {pat.full_name if pat else apt.patient_id} for {apt.date} {apt.time} IST.",
        )
        clinic_ctx = _build_clinic_ctx(db)
        pat_d = pat.to_dict() if pat else None
        doc_d = doc.to_dict() if doc else None
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        email_res = None
        if pat_d:
            email_res = _dispatch_appointment_email(
                clinic_ctx,
                email_type='MANUAL_REMINDER',
                apt_dict=apt_d,
                pat_dict=pat_d,
                doc_dict=doc_d,
                dedup_key=f"{apt.id}|MANUAL_REMINDER|{now_iso[:16]}",
                dispatch_async=False,
            )
        email_status = ((email_res or {}).get('emailLog') or {}).get('deliveryStatus', 'NOT_SENT_DEV_MODE')
        msg = (
            f"In-app reminder & email delivered to {pat.full_name if pat else 'patient'}."
            if email_status == 'SENT'
            else f"In-app reminder created for {pat.full_name if pat else 'patient'} (Email status: {email_status})."
        )
        return jsonify({
            'appointment': apt_d,
            'reminderLoggedAt': now_iso,
            'emailStatus': email_status,
            'message': msg,
        })
    finally:
        db.close()


@app.delete('/api/appointments/<apt_id>')
@require_auth('admin')
def delete_appointment(apt_id):
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found'}), 404
        db.delete(apt)
        _write_audit(db, 'ADMIN_APPOINTMENT_DELETED', 'appointment', apt_id, 'Deleted appointment record.')
        db.commit()
        return jsonify({'ok': True})
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Patient Portal Scoped APIs (Strict Self-Only RBAC)
# ---------------------------------------------------------------------------

@app.get('/api/patient/dashboard')
@require_auth('patient')
def patient_dashboard():
    pid = g.current_user.get('patientId')
    if not pid:
        return jsonify({'error': 'No patient profile linked to this account.'}), 404

    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == pid).first()
        if not pat:
            return jsonify({'error': 'Patient profile not found.'}), 404

        today = get_ist_today()
        apts = [
            a.to_dict()
            for a in db.query(Appointment).filter(Appointment.patient_id == pid).all()
        ]
        docs = {d.id: d.to_dict() for d in db.query(Doctor).all()}
        enriched = []
        for a in apts:
            doc = docs.get(a['doctorId'], {})
            enriched.append({
                **a,
                'doctorName': doc.get('name', a['doctorId']),
                'doctorRoom': doc.get('room', ''),
                'doctorPhoto': doc.get('photo', ''),
            })

        upcoming = sorted(
            [a for a in enriched if a['date'] >= today and a['status'] in ('Booked', 'Confirmed', 'Pending')],
            key=lambda x: (x['date'], x['time']),
        )
        past = sorted(
            [a for a in enriched if a['date'] < today or a['status'] in ('Completed', 'Cancelled', 'Missed')],
            key=lambda x: (x['date'], x['time']),
            reverse=True,
        )

        notifs = [
            n.to_dict()
            for n in db.query(Notification)
            .filter(
                (Notification.target_role == 'all')
                | ((Notification.target_role == 'patient') & (Notification.patient_id == pid))
            )
            .order_by(Notification.created_at.desc())
            .all()
        ]

        patient_emails = [
            e.to_dict()
            for e in db.query(EmailLog)
            .filter(EmailLog.patient_id == pid)
            .order_by(EmailLog.attempt_time.desc())
            .limit(10)
            .all()
        ]
        smtp_cfg = Config.smtp_status()

        return jsonify({
            'clinicToday': today,
            'istTime': get_ist_time_hhmm(),
            'patient': pat.to_dict(),
            'nextAppointment': upcoming[0] if upcoming else None,
            'upcomingCount': len(upcoming),
            'appointments': sorted(enriched, key=lambda x: (x['date'], x['time']), reverse=True),
            'recentHistory': past[:5],
            'notifications': notifs,
            'emailNotificationInfo': {
                'registeredEmail': pat.email or '',
                'emailValid': is_valid_email(pat.email),
                'smtpConfigured': smtp_cfg['configured'],
                'smtpMode': smtp_cfg['mode'],
                'recentEmails': patient_emails,
            },
            'governance': Config.GOVERNANCE_STATEMENT,
        })
    finally:
        db.close()


@app.get('/api/patient/appointments')
@require_auth('patient')
def patient_list_appointments():
    pid = g.current_user.get('patientId')
    db = SessionLocal()
    try:
        docs = {d.id: d.to_dict() for d in db.query(Doctor).all()}
        apts = [
            a.to_dict()
            for a in db.query(Appointment).filter(Appointment.patient_id == pid).all()
        ]
        enriched = [
            {
                **a,
                'doctorName': docs.get(a['doctorId'], {}).get('name', a['doctorId']),
                'doctorRoom': docs.get(a['doctorId'], {}).get('room', ''),
            }
            for a in apts
        ]
        enriched.sort(key=lambda x: (x['date'], x['time']), reverse=True)
        return jsonify({'appointments': enriched})
    finally:
        db.close()


@app.get('/api/patient/appointments/<apt_id>')
@require_auth('patient')
def patient_get_single_appointment(apt_id):
    pid = g.current_user.get('patientId')
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found.'}), 404
        if apt.patient_id != pid:
            return jsonify({'error': 'Forbidden: you can only view your own appointments.'}), 403
        return jsonify({'appointment': apt.to_dict()})
    finally:
        db.close()


@app.post('/api/patient/appointments')
@require_auth('patient')
def patient_book_appointment():
    pid = g.current_user.get('patientId')
    payload = request.get_json(silent=True) or {}
    doctor_id = payload.get('doctorId')
    date_str = payload.get('date')
    time_str = payload.get('time')

    if not doctor_id or not date_str or not time_str:
        return jsonify({'error': 'Doctor, date, and time slot are required.'}), 400
    if is_past_slot_ist(date_str, time_str):
        return jsonify({'error': 'Appointments cannot be booked in the past (IST).'}), 400

    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == pid).first()
        if not pat or not pat.is_active:
            return jsonify({'error': 'Patient account is inactive.'}), 403
        doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        if not doc:
            return jsonify({'error': 'Doctor not found.'}), 404
        if not doc.available:
            return jsonify({'error': f'{doc.name} is currently unavailable for online booking.'}), 400
        if _has_conflict(db, doctor_id, date_str, time_str):
            return jsonify({'error': 'This time slot was just booked. Please choose another available slot.'}), 409

        lead = _lead_days(date_str)
        apt = Appointment(
            id=f"APT-{int(datetime.now().timestamp() * 1000) % 1000000}",
            patient_id=pid,
            doctor_id=doctor_id,
            department=doc.department,
            date=date_str,
            time=time_str,
            status='Booked',
            visit_reason=payload.get('visitReason') or 'Routine Scheduled Follow-Up',
            lead_time_days=lead,
            reminder_sent=True,
            reminder_preference='In-App Notification',
            notes=(payload.get('notes') or 'Booked via Patient Portal.').strip(),
        )
        db.add(apt)
        _push_notification(
            db,
            'Booking Confirmed',
            f'Appointment confirmed with {doc.name} ({doc.department}, {doc.room}) on {date_str} at {time_str} IST.',
            'success',
            target_role='patient',
            patient_id=pid,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'New Patient Portal Booking',
            f'{pat.full_name} booked {doc.name} on {date_str} at {time_str} IST.',
            'info',
            target_role='admin',
            patient_id=pid,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'New Appointment Assigned',
            f'{pat.full_name} ({pat.code}) booked your {date_str} {time_str} IST slot ({apt.visit_reason}).',
            'success',
            target_role='doctor',
            patient_id=pid,
            doctor_id=doc.id,
            appointment_id=apt.id,
        )
        _write_audit(db, 'PATIENT_APPOINTMENT_BOOKED', 'appointment', apt.id, f'{pat.full_name} booked {doc.name} ({date_str} {time_str})')
        clinic_ctx = _build_clinic_ctx(db)
        pat_d, doc_d = pat.to_dict(), doc.to_dict()
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        _dispatch_appointment_email(
            clinic_ctx,
            email_type='APPOINTMENT_CONFIRMATION',
            apt_dict=apt_d,
            pat_dict=pat_d,
            doc_dict=doc_d,
            dedup_key=f"{apt.id}|APPOINTMENT_CONFIRMATION|{apt.date}|{apt.time}",
        )
        return jsonify({
            'appointment': {
                **apt_d,
                'doctorName': doc.name,
                'doctorRoom': doc.room,
            }
        }), 201
    finally:
        db.close()


@app.post('/api/patient/appointments/<apt_id>/cancel')
@require_auth('patient')
def patient_cancel_appointment(apt_id):
    pid = g.current_user.get('patientId')
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found.'}), 404
        if apt.patient_id != pid:
            return jsonify({'error': 'Forbidden: cannot cancel another patient’s appointment.'}), 403
        if apt.status not in ('Booked', 'Confirmed', 'Pending'):
            return jsonify({'error': f'Cannot cancel an appointment in {apt.status} status.'}), 400

        apt.status = 'Cancelled'
        apt.notes = payload.get('reason') or 'Cancelled by patient via Patient Portal.'
        pat = db.query(Patient).filter(Patient.id == pid).first()
        _push_notification(
            db,
            'Appointment Cancelled',
            f'Your appointment on {apt.date} at {apt.time} IST has been cancelled.',
            'warning',
            target_role='patient',
            patient_id=pid,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Patient Cancelled Appointment',
            f"{pat.full_name if pat else pid} cancelled {apt.date} {apt.time} IST slot.",
            'danger',
            target_role='admin',
            patient_id=pid,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Appointment Cancelled by Patient',
            f"{pat.full_name if pat else pid} cancelled your {apt.date} at {apt.time} IST appointment.",
            'warning',
            target_role='doctor',
            patient_id=pid,
            doctor_id=apt.doctor_id,
            appointment_id=apt.id,
        )
        _write_audit(db, 'PATIENT_APPOINTMENT_CANCELLED', 'appointment', apt.id, apt.notes)
        clinic_ctx = _build_clinic_ctx(db)
        doc = db.query(Doctor).filter(Doctor.id == apt.doctor_id).first()
        pat_d = pat.to_dict() if pat else None
        doc_d = doc.to_dict() if doc else None
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        if pat_d:
            _dispatch_appointment_email(
                clinic_ctx,
                email_type='APPOINTMENT_CANCELLED',
                apt_dict=apt_d,
                pat_dict=pat_d,
                doc_dict=doc_d,
                dedup_key=f"{apt.id}|APPOINTMENT_CANCELLED|{apt.date}|{apt.time}",
            )
        return jsonify({'appointment': apt_d})
    finally:
        db.close()


@app.post('/api/patient/appointments/<apt_id>/reschedule')
@require_auth('patient')
def patient_reschedule_appointment(apt_id):
    pid = g.current_user.get('patientId')
    payload = request.get_json(silent=True) or {}
    new_date = payload.get('date')
    new_time = payload.get('time')
    if not new_date or not new_time:
        return jsonify({'error': 'New date and time slot are required.'}), 400
    if is_past_slot_ist(new_date, new_time):
        return jsonify({'error': 'Cannot reschedule to a past date or IST time slot.'}), 400

    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found.'}), 404
        if apt.patient_id != pid:
            return jsonify({'error': 'Forbidden: cannot modify another patient’s appointment.'}), 403

        doc = db.query(Doctor).filter(Doctor.id == apt.doctor_id).first()
        if not doc or not doc.available:
            return jsonify({'error': 'Assigned doctor is currently unavailable.'}), 400
        if _has_conflict(db, apt.doctor_id, new_date, new_time, exclude_id=apt.id):
            return jsonify({'error': 'Selected time slot is already occupied.'}), 409

        old_date, old_time = apt.date, apt.time
        apt.date = new_date
        apt.time = new_time
        apt.status = 'Confirmed'
        apt.lead_time_days = _lead_days(new_date)
        apt.notes = f'Rescheduled by patient to {new_date} {new_time} IST.'
        pat = db.query(Patient).filter(Patient.id == pid).first()

        _push_notification(
            db,
            'Appointment Rescheduled',
            f'Your appointment with {doc.name} ({doc.room}) has been moved to {new_date} at {new_time} IST.',
            'info',
            target_role='patient',
            patient_id=pid,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Patient Rescheduled Slot',
            f"{pat.full_name if pat else pid} moved {doc.name} slot to {new_date} at {new_time} IST.",
            'info',
            target_role='admin',
            patient_id=pid,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            'Appointment Rescheduled by Patient',
            f"{pat.full_name if pat else pid} moved slot from {old_date} {old_time} to {new_date} {new_time} IST.",
            'info',
            target_role='doctor',
            patient_id=pid,
            doctor_id=doc.id,
            appointment_id=apt.id,
        )
        _write_audit(db, 'PATIENT_APPOINTMENT_RESCHEDULED', 'appointment', apt.id, f'Moved to {new_date} {new_time}')
        clinic_ctx = _build_clinic_ctx(db)
        pat_d = pat.to_dict() if pat else None
        doc_d = doc.to_dict()
        db.commit()
        db.refresh(apt)
        apt_d = apt.to_dict()
        if pat_d:
            _dispatch_appointment_email(
                clinic_ctx,
                email_type='APPOINTMENT_RESCHEDULED',
                apt_dict=apt_d,
                pat_dict=pat_d,
                doc_dict=doc_d,
                old_date=old_date,
                old_time=old_time,
                dedup_key=f"{apt.id}|APPOINTMENT_RESCHEDULED|{old_date}|{old_time}->{apt.date}|{apt.time}",
            )
        return jsonify({'appointment': apt_d})
    finally:
        db.close()


@app.get('/api/patient/profile')
@require_auth('patient')
def patient_get_profile():
    pid = g.current_user.get('patientId')
    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == pid).first()
        if not pat:
            return jsonify({'error': 'Patient profile not found.'}), 404
        return jsonify({'patient': pat.to_dict(), 'user': g.current_user})
    finally:
        db.close()


@app.patch('/api/patient/profile')
@require_auth('patient')
def patient_update_profile():
    pid = g.current_user.get('patientId')
    payload = request.get_json(silent=True) or {}
    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == pid).first()
        if not pat:
            return jsonify({'error': 'Patient profile not found.'}), 404
        user_obj = db.query(User).filter(User.patient_id == pid).first()
        if 'email' in payload:
            new_email = (payload.get('email') or '').strip().lower()
            if not is_valid_email(new_email):
                return jsonify({'error': 'Please enter a valid email address.'}), 400
            dup_user = db.query(User).filter(User.email == new_email, User.patient_id != pid).first()
            dup_pat = db.query(Patient).filter(Patient.email == new_email, Patient.id != pid).first()
            if dup_user or dup_pat:
                return jsonify({'error': 'That email address is already registered to another account.'}), 409
            pat.email = new_email
            if user_obj:
                user_obj.email = new_email
        if 'phone' in payload and payload['phone'].strip():
            pat.phone = payload['phone'].strip()
        if 'address' in payload and payload['address'].strip():
            pat.address = payload['address'].strip()
        if 'emergencyContactName' in payload or 'emergencyContactPhone' in payload:
            ec_n = (payload.get('emergencyContactName') or pat.emergency_contact_name).strip()
            ec_p = (payload.get('emergencyContactPhone') or pat.emergency_contact_phone).strip()
            pat.emergency_contact_name = ec_n
            pat.emergency_contact_phone = ec_p
            pat.emergency_contact = f'{ec_n} • {ec_p}'.strip(' •')
        if 'preferredDepartment' in payload:
            pat.preferred_department = payload['preferredDepartment']
        _write_audit(db, 'PATIENT_PROFILE_UPDATED', 'patient', pat.id, 'Patient updated contact information.')
        db.commit()
        db.refresh(pat)
        if user_obj:
            db.refresh(user_obj)
        return jsonify({
            'patient': pat.to_dict(),
            'user': user_obj.to_dict() if user_obj else g.current_user,
        })
    finally:
        db.close()


@app.post('/api/patient/notifications/mark-read')
@require_auth('patient')
def patient_mark_notifications_read():
    pid = g.current_user.get('patientId')
    db = SessionLocal()
    try:
        db.query(Notification).filter(
            Notification.target_role == 'patient',
            Notification.patient_id == pid,
        ).update({Notification.unread: False})
        db.commit()
        return jsonify({'ok': True})
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Doctor Portal Scoped APIs (Strict Doctor Ownership & Non-Clinical RBAC)
# ---------------------------------------------------------------------------

def _doctor_enrich_apt(apt: Appointment, pat: Patient | None, include_contact: bool = True) -> dict:
    base = apt.to_dict()
    booking_date = (apt.created_at or '')[:10] or apt.date
    enriched = {
        **base,
        'bookingDate': booking_date,
        'patientName': pat.full_name if pat else apt.patient_id,
        'patientCode': pat.code if pat else '',
        'patientGender': pat.gender if pat else '',
        'patientAge': pat.age if pat else None,
        'patientAvatar': pat.avatar if pat else '',
    }
    if include_contact:
        enriched['patientPhone'] = pat.phone if pat else ''
        enriched['patientEmail'] = pat.email if pat else ''
    return enriched


@app.get('/api/doctor/dashboard')
@require_auth('doctor')
def doctor_dashboard():
    doc_id = g.current_user.get('doctorId')
    if not doc_id:
        return jsonify({'error': 'No doctor profile linked to this account.'}), 404

    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doc_id).first()
        if not doc:
            return jsonify({'error': 'Doctor profile not found.'}), 404

        today = get_ist_today()
        apts = db.query(Appointment).filter(Appointment.doctor_id == doc_id).all()
        patients_map = {p.id: p for p in db.query(Patient).all()}
        enriched = [_doctor_enrich_apt(a, patients_map.get(a.patient_id)) for a in apts]

        todays_apts = sorted(
            [a for a in enriched if a['date'] == today],
            key=lambda x: x['time'],
        )
        upcoming = sorted(
            [a for a in enriched if a['date'] >= today and a['status'] in ('Booked', 'Confirmed', 'Pending')],
            key=lambda x: (x['date'], x['time']),
        )
        completed_count = sum(1 for a in enriched if a['status'] == 'Completed')
        cancelled_count = sum(1 for a in enriched if a['status'] == 'Cancelled')
        missed_count = sum(1 for a in enriched if a['status'] == 'Missed')

        # 7-day window starting from -2 days to +4 days around today in IST for meaningful weekly overview
        weekly_series = []
        for offset in range(-3, 4):
            d_str = add_days_ist(offset, today)
            day_apts = [a for a in enriched if a['date'] == d_str]
            dt_obj = datetime.strptime(d_str, '%Y-%m-%d')
            weekly_series.append({
                'date': d_str,
                'label': dt_obj.strftime('%a %d'),
                'scheduled': sum(1 for a in day_apts if a['status'] in ('Booked', 'Confirmed', 'Pending')),
                'completed': sum(1 for a in day_apts if a['status'] == 'Completed'),
                'cancelledOrMissed': sum(1 for a in day_apts if a['status'] in ('Cancelled', 'Missed')),
                'total': len(day_apts),
            })

        status_breakdown = [
            {'name': 'Upcoming / Active', 'value': len(upcoming), 'color': '#0D9488'},
            {'name': 'Completed', 'value': completed_count, 'color': '#10B981'},
            {'name': 'Cancelled', 'value': cancelled_count, 'color': '#F43F5E'},
            {'name': 'No-Show', 'value': missed_count, 'color': '#F59E0B'},
        ]

        unread_notifs = db.query(Notification).filter(
            Notification.unread.is_(True),
            (Notification.target_role == 'all')
            | ((Notification.target_role == 'doctor') & (Notification.doctor_id == doc_id)),
        ).count()
        pending_reqs = db.query(ScheduleChangeRequest).filter(
            ScheduleChangeRequest.doctor_id == doc_id,
            ScheduleChangeRequest.status == 'Pending',
        ).count()

        return jsonify({
            'clinicToday': today,
            'istTime': get_ist_time_hhmm(),
            'doctor': {**doc.to_dict(), 'accountActive': bool(g.current_user.get('isActive', True))},
            'kpis': {
                'todayCount': len(todays_apts),
                'upcomingCount': len(upcoming),
                'completedCount': completed_count,
                'cancelledCount': cancelled_count,
                'missedCount': missed_count,
                'totalCount': len(enriched),
            },
            'nextAppointment': upcoming[0] if upcoming else None,
            'todayQueue': todays_apts,
            'weeklyOverview': weekly_series,
            'statusBreakdown': status_breakdown,
            'unreadNotifications': unread_notifs,
            'pendingScheduleRequests': pending_reqs,
            'governance': Config.GOVERNANCE_STATEMENT,
        })
    finally:
        db.close()


@app.get('/api/doctor/appointments')
@require_auth('doctor')
def doctor_list_appointments():
    doc_id = g.current_user.get('doctorId')
    scope = (request.args.get('scope') or 'all').strip().lower()
    date_filter = (request.args.get('date') or '').strip()
    status_filter = (request.args.get('status') or 'All').strip()
    query_str = (request.args.get('q') or '').strip().lower()

    db = SessionLocal()
    try:
        today = get_ist_today()
        apts = db.query(Appointment).filter(Appointment.doctor_id == doc_id).all()
        patients_map = {p.id: p for p in db.query(Patient).all()}
        enriched = [_doctor_enrich_apt(a, patients_map.get(a.patient_id)) for a in apts]

        if scope == 'today':
            enriched = [a for a in enriched if a['date'] == today]
        elif scope == 'upcoming':
            enriched = [a for a in enriched if a['date'] >= today and a['status'] in ('Booked', 'Confirmed', 'Pending')]
        elif scope == 'previous':
            enriched = [a for a in enriched if a['date'] < today or a['status'] in ('Completed', 'Cancelled', 'Missed')]

        if date_filter:
            enriched = [a for a in enriched if a['date'] == date_filter]
        if status_filter and status_filter != 'All':
            enriched = [a for a in enriched if a['status'] == status_filter]
        if query_str:
            enriched = [
                a for a in enriched
                if query_str in (a['id'] or '').lower()
                or query_str in (a['patientName'] or '').lower()
                or query_str in (a['patientCode'] or '').lower()
                or query_str in (a['visitReason'] or '').lower()
            ]

        enriched.sort(
            key=lambda x: (x['date'], x['time']),
            reverse=(scope in ('previous', 'all')),
        )
        return jsonify({
            'clinicToday': today,
            'appointments': enriched,
        })
    finally:
        db.close()


@app.get('/api/doctor/appointments/<apt_id>')
@require_auth('doctor')
def doctor_get_single_appointment(apt_id):
    doc_id = g.current_user.get('doctorId')
    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found.'}), 404
        if apt.doctor_id != doc_id:
            return jsonify({'error': 'Forbidden: you can only inspect appointments assigned to your schedule.'}), 403
        pat = db.query(Patient).filter(Patient.id == apt.patient_id).first()
        return jsonify({'appointment': _doctor_enrich_apt(apt, pat, include_contact=True)})
    finally:
        db.close()


@app.patch('/api/doctor/appointments/<apt_id>/status')
@require_auth('doctor')
def doctor_update_appointment_status(apt_id):
    doc_id = g.current_user.get('doctorId')
    payload = request.get_json(silent=True) or {}
    new_status = (payload.get('status') or '').strip()
    admin_note = (payload.get('note') or '').strip()

    if new_status not in ('Completed', 'Missed'):
        return jsonify({'error': 'Doctors can only update appointment status to Completed or Missed (No-Show).'}), 400

    db = SessionLocal()
    try:
        apt = db.query(Appointment).filter(Appointment.id == apt_id).first()
        if not apt:
            return jsonify({'error': 'Appointment not found.'}), 404
        if apt.doctor_id != doc_id:
            return jsonify({'error': 'Forbidden: you cannot update another doctor’s appointment.'}), 403
        if apt.status == 'Cancelled':
            return jsonify({'error': 'Cancelled appointments cannot be marked Completed or No-Show.'}), 400
        if apt.status not in ('Booked', 'Confirmed', 'Pending'):
            return jsonify({'error': f'Appointment is already in final status ({apt.status}).'}), 400

        doc = db.query(Doctor).filter(Doctor.id == doc_id).first()
        pat = db.query(Patient).filter(Patient.id == apt.patient_id).first()
        now_ist = get_ist_now().strftime('%Y-%m-%d %H:%M IST')
        prev_status = apt.status
        apt.status = new_status

        audit_suffix = f"[{now_ist}] {doc.name if doc else doc_id} marked {new_status}" + (f": {admin_note}" if admin_note else '.')
        apt.notes = f"{apt.notes}\n{audit_suffix}".strip() if apt.notes else audit_suffix

        _push_notification(
            db,
            f'Appointment Marked {new_status}',
            f"{doc.name if doc else doc_id} updated {pat.full_name if pat else apt.patient_id} ({apt.date} {apt.time} IST) from {prev_status} to {new_status}.",
            'success' if new_status == 'Completed' else 'warning',
            target_role='admin',
            patient_id=apt.patient_id,
            doctor_id=doc_id,
            appointment_id=apt.id,
        )
        _push_notification(
            db,
            f'Appointment Status: {new_status}',
            f"Your appointment with {doc.name if doc else 'Doctor'} on {apt.date} at {apt.time} IST was updated to {new_status}.",
            'info',
            target_role='patient',
            patient_id=apt.patient_id,
            appointment_id=apt.id,
        )
        _write_audit(
            db,
            'DOCTOR_APPOINTMENT_STATUS',
            'appointment',
            apt.id,
            f'{doc.name if doc else doc_id} updated {apt.id} ({prev_status} -> {new_status})',
        )
        db.commit()
        db.refresh(apt)
        return jsonify({'appointment': _doctor_enrich_apt(apt, pat)})
    finally:
        db.close()


@app.get('/api/doctor/schedule')
@require_auth('doctor')
def doctor_get_schedule():
    doc_id = g.current_user.get('doctorId')
    base_date = (request.args.get('start_date') or '').strip() or get_ist_today()
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doc_id).first()
        if not doc:
            return jsonify({'error': 'Doctor profile not found.'}), 404

        doc_dict = doc.to_dict()
        working_days = set(doc_dict.get('workingDays') or [])
        patients_map = {p.id: p for p in db.query(Patient).all()}
        dates = [add_days_ist(i, base_date) for i in range(7)]
        apts = db.query(Appointment).filter(
            Appointment.doctor_id == doc_id,
            Appointment.date.in_(dates),
        ).all()

        apt_lookup = {}
        for a in apts:
            if a.status != 'Cancelled':
                apt_lookup[(a.date, a.time)] = a

        days_grid = []
        for d_str in dates:
            dt_obj = datetime.strptime(d_str, '%Y-%m-%d')
            day_short = dt_obj.strftime('%a')
            is_working_day = day_short in working_days
            slots = []
            for slot in STANDARD_TIME_SLOTS:
                in_shift = (doc.shift_start <= slot <= doc.shift_end)
                apt = apt_lookup.get((d_str, slot))
                pat = patients_map.get(apt.patient_id) if apt else None
                slots.append({
                    'time': slot,
                    'inShift': in_shift and is_working_day,
                    'booked': bool(apt),
                    'available': bool(doc.available) and is_working_day and in_shift and (not apt) and (not is_past_slot_ist(d_str, slot)),
                    'appointment': _doctor_enrich_apt(apt, pat) if apt else None,
                })
            days_grid.append({
                'date': d_str,
                'dayShort': day_short,
                'isWorkingDay': is_working_day,
                'slots': slots,
            })

        reqs = [
            r.to_dict()
            for r in db.query(ScheduleChangeRequest)
            .filter(ScheduleChangeRequest.doctor_id == doc_id)
            .order_by(ScheduleChangeRequest.created_at.desc())
            .all()
        ]
        return jsonify({
            'doctor': doc_dict,
            'clinicToday': get_ist_today(),
            'daysGrid': days_grid,
            'scheduleRequests': reqs,
        })
    finally:
        db.close()


@app.post('/api/doctor/schedule-requests')
@require_auth('doctor')
def doctor_submit_schedule_request():
    doc_id = g.current_user.get('doctorId')
    payload = request.get_json(silent=True) or {}
    req_type = (payload.get('requestType') or '').strip()
    requested_date = (payload.get('requestedDate') or '').strip()
    reason = (payload.get('reason') or '').strip()

    if req_type not in ('UNAVAILABLE_DAY', 'AVAILABILITY_TOGGLE', 'SHIFT_CHANGE', 'WORKING_DAYS_CHANGE'):
        return jsonify({'error': 'Invalid schedule request type.'}), 400
    if len(reason) < 4:
        return jsonify({'error': 'Please provide a brief administrative reason for this request.'}), 400
    if req_type == 'UNAVAILABLE_DAY':
        if not requested_date:
            return jsonify({'error': 'Please select the requested date.'}), 400
        if requested_date < get_ist_today():
            return jsonify({'error': 'Cannot request an unavailable day in the past.'}), 400

    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doc_id).first()
        if not doc:
            return jsonify({'error': 'Doctor profile not found.'}), 404

        conflicts_count = 0
        if requested_date:
            conflicts_count = db.query(Appointment).filter(
                Appointment.doctor_id == doc_id,
                Appointment.date == requested_date,
                Appointment.status.in_(['Booked', 'Confirmed', 'Pending']),
            ).count()

        req = ScheduleChangeRequest(
            id=f"REQ-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:4]}",
            doctor_id=doc_id,
            request_type=req_type,
            requested_date=requested_date,
            requested_working_days_json=(
                json.dumps(payload['requestedWorkingDays'])
                if isinstance(payload.get('requestedWorkingDays'), list)
                else None
            ),
            requested_shift_start=(payload.get('requestedShiftStart') or '').strip() or None,
            requested_shift_end=(payload.get('requestedShiftEnd') or '').strip() or None,
            requested_available=payload.get('requestedAvailable') if 'requestedAvailable' in payload else None,
            reason=reason,
            status='Pending',
            admin_note=(
                f'Heads-up: {conflicts_count} active booking(s) currently exist on {requested_date}.'
                if conflicts_count > 0
                else ''
            ),
        )
        db.add(req)
        _push_notification(
            db,
            'Doctor Schedule Change Request',
            f"{doc.name} submitted {req_type.replace('_', ' ').title()}"
            + (f" for {requested_date}" if requested_date else '')
            + (f" ({conflicts_count} existing booking(s))" if conflicts_count else ''),
            'warning' if conflicts_count else 'info',
            target_role='admin',
            doctor_id=doc.id,
        )
        _write_audit(db, 'DOCTOR_SCHEDULE_REQUESTED', 'schedule_request', req.id, f'{doc.name}: {req_type}')
        db.commit()
        db.refresh(req)
        return jsonify({
            'request': req.to_dict(),
            'conflictingAppointmentsCount': conflicts_count,
        }), 201
    finally:
        db.close()


@app.get('/api/doctor/notifications')
@require_auth('doctor')
def doctor_get_notifications():
    doc_id = g.current_user.get('doctorId')
    db = SessionLocal()
    try:
        notifs = [
            n.to_dict()
            for n in db.query(Notification)
            .filter(
                (Notification.target_role == 'all')
                | ((Notification.target_role == 'doctor') & (Notification.doctor_id == doc_id))
            )
            .order_by(Notification.created_at.desc())
            .all()
        ]
        return jsonify({'notifications': notifs})
    finally:
        db.close()


@app.post('/api/doctor/notifications/mark-read')
@require_auth('doctor')
def doctor_mark_notifications_read():
    doc_id = g.current_user.get('doctorId')
    db = SessionLocal()
    try:
        db.query(Notification).filter(
            Notification.target_role == 'doctor',
            Notification.doctor_id == doc_id,
        ).update({Notification.unread: False})
        db.commit()
        return jsonify({'ok': True})
    finally:
        db.close()


@app.get('/api/doctor/profile')
@require_auth('doctor')
def doctor_get_profile():
    doc_id = g.current_user.get('doctorId')
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doc_id).first()
        if not doc:
            return jsonify({'error': 'Doctor profile not found.'}), 404
        return jsonify({
            'doctor': {**doc.to_dict(), 'accountActive': bool(g.current_user.get('isActive', True))},
            'user': g.current_user,
        })
    finally:
        db.close()


@app.patch('/api/doctor/profile')
@require_auth('doctor')
def doctor_update_profile():
    doc_id = g.current_user.get('doctorId')
    payload = request.get_json(silent=True) or {}

    # Strict RBAC: doctors cannot self-modify specialization, department, room, or name
    restricted_attempted = [
        k for k in ('specialization', 'department', 'name', 'room')
        if k in payload
    ]
    if restricted_attempted:
        return jsonify({
            'error': 'Admin authorization is required to modify specialization, department, name, or room assignment.',
        }), 403

    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.id == doc_id).first()
        if not doc:
            return jsonify({'error': 'Doctor profile not found.'}), 404
        user_obj = db.query(User).filter(User.doctor_id == doc_id, User.role == 'doctor').first()

        if 'email' in payload:
            new_email = (payload.get('email') or '').strip().lower()
            if not is_valid_email(new_email):
                return jsonify({'error': 'Please enter a valid email address.'}), 400
            dup_user = db.query(User).filter(User.email == new_email, User.id != (user_obj.id if user_obj else '')).first()
            if dup_user:
                return jsonify({'error': 'That email address is already used by another account.'}), 409
            doc.email = new_email
            if user_obj:
                user_obj.email = new_email

        if 'phone' in payload:
            phone = (payload.get('phone') or '').strip()
            if len(''.join(c for c in phone if c.isdigit())) < 10:
                return jsonify({'error': 'Please enter a valid contact phone number (at least 10 digits).'}), 400
            doc.phone = phone

        if 'photo' in payload and payload['photo'] is not None:
            doc.photo = str(payload['photo']).strip()

        _write_audit(db, 'DOCTOR_PROFILE_UPDATED', 'doctor', doc.id, f'{doc.name} updated permitted contact fields.')
        db.commit()
        db.refresh(doc)
        if user_obj:
            db.refresh(user_obj)
        return jsonify({
            'doctor': {**doc.to_dict(), 'accountActive': bool(user_obj.is_active if user_obj else True)},
            'user': user_obj.to_dict() if user_obj else g.current_user,
        })
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Machine Learning (Admin Only)
# ---------------------------------------------------------------------------

@app.get('/api/ml/no-show')
@require_auth('admin')
def ml_no_show():
    db = SessionLocal()
    try:
        patients = {p.id: p.to_dict() for p in db.query(Patient).all()}
        doctors = {d.id: d.to_dict() for d in db.query(Doctor).all()}
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        payload = ml_engine.score_upcoming(appointments, patients, doctors)
        reminder_logs = [
            log.to_dict()
            for log in db.query(AuditLog)
            .filter(AuditLog.action == 'ADMIN_REMINDER_SENT')
            .order_by(AuditLog.created_at.desc())
            .limit(10)
            .all()
        ]
        payload['recentReminderLogs'] = reminder_logs
        return jsonify(payload)
    finally:
        db.close()


@app.get('/api/ml/no-show/analytics')
@require_auth('admin')
def ml_no_show_analytics():
    db = SessionLocal()
    try:
        patients = {p.id: p.to_dict() for p in db.query(Patient).all()}
        doctors = {d.id: d.to_dict() for d in db.query(Doctor).all()}
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        scored_payload = ml_engine.score_upcoming(appointments, patients, doctors)
        return jsonify(scored_payload['analytics'])
    finally:
        db.close()


@app.post('/api/ml/retrain')
@require_auth('admin')
def ml_retrain():
    db = SessionLocal()
    try:
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        result = ml_engine.train_and_evaluate(appointments)
        _write_audit(db, 'ML_MODELS_RETRAINED', 'ml_engine', 'random_forest', f"Trained on {result['dbRowsUsed']} DB + {result['syntheticRowsUsed']} synthetic rows")
        db.commit()
        return jsonify(result)
    finally:
        db.close()


@app.get('/api/ml/forecast')
@require_auth('admin')
def ml_forecast():
    days_back = int(request.args.get('days_back') or 6)
    db = SessionLocal()
    try:
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        return jsonify(ml_engine.forecast_demand(appointments, days_back=days_back))
    finally:
        db.close()


@app.get('/api/ml/clusters')
@require_auth('admin')
def ml_clusters():
    db = SessionLocal()
    try:
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        return jsonify(ml_engine.compute_clusters(appointments))
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Generative AI Assistant (Role-Scoped) & Operational Reports (Admin)
# ---------------------------------------------------------------------------

@app.post('/api/ai/chat')
@require_auth(['admin', 'patient'])
def ai_chat():
    payload = request.get_json(silent=True) or {}
    query = (payload.get('query') or '').strip()
    if not query:
        return jsonify({'error': 'Query text is required.'}), 400

    db = SessionLocal()
    try:
        user = g.current_user
        patients = [p.to_dict() for p in db.query(Patient).all()] if user['role'] == 'admin' else []
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        if user['role'] == 'patient':
            appointments = [
                a.to_dict()
                for a in db.query(Appointment).filter(
                    (Appointment.patient_id == user['patientId'])
                    | (Appointment.status.in_(['Booked', 'Confirmed', 'Pending']))
                ).all()
            ]
        else:
            appointments = [a.to_dict() for a in db.query(Appointment).all()]

        settings = db.query(ClinicSettings).first()
        reply = answer_assistant_query(
            query,
            patients,
            doctors,
            appointments,
            current_user=user,
            clinic_settings=settings.to_dict() if settings else None,
        )
        return jsonify(reply)
    finally:
        db.close()


@app.get('/api/reports/generate')
@require_auth('admin')
def generate_report():
    report_type = request.args.get('type') or 'daily'
    from_date = request.args.get('from_date') or ''
    to_date = request.args.get('to_date') or ''
    filter_entity = request.args.get('entity') or 'All'
    save_history = (request.args.get('save') or 'true').lower() != 'false'

    db = SessionLocal()
    try:
        patients = [p.to_dict() for p in db.query(Patient).all()]
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        settings = db.query(ClinicSettings).first()
        report = build_operational_report(
            report_type,
            from_date,
            to_date,
            filter_entity,
            patients,
            doctors,
            appointments,
            clinic_settings=settings.to_dict() if settings else None,
        )
        if save_history:
            rep_id = f"REP-{int(datetime.now().timestamp() * 1000)}"
            user = getattr(g, 'current_user', None) or {}
            saved = GeneratedReport(
                id=rep_id,
                report_type=report['reportType'],
                title=report['title'],
                reporting_period=report['reportingPeriod'],
                filter_entity=report['filterEntity'],
                generated_at=report['generatedAt'],
                ai_mode=report['aiMode'],
                generated_by=user.get('email') or 'admin',
                summary_json=json.dumps(report['summary']),
                report_json=json.dumps(report),
            )
            db.add(saved)
            _write_audit(db, 'REPORT_GENERATED', 'report', rep_id, f"Generated {report['title']} ({report['aiMode']})")
            db.commit()
            report['reportId'] = rep_id
        return jsonify(report)
    finally:
        db.close()


@app.get('/api/reports/history')
@require_auth('admin')
def list_report_history():
    db = SessionLocal()
    try:
        rows = (
            db.query(GeneratedReport)
            .order_by(GeneratedReport.generated_at.desc())
            .limit(25)
            .all()
        )
        return jsonify({'reports': [r.to_dict(include_full=False) for r in rows]})
    finally:
        db.close()


@app.get('/api/reports/history/<report_id>')
@require_auth('admin')
def get_report_history_item(report_id):
    db = SessionLocal()
    try:
        row = db.query(GeneratedReport).filter(GeneratedReport.id == report_id).first()
        if not row:
            return jsonify({'error': 'Saved report not found'}), 404
        return jsonify(row.to_dict(include_full=True))
    finally:
        db.close()


@app.get('/api/reports/export')
@require_auth('admin')
def export_report_csv():
    report_type = request.args.get('type') or 'daily'
    from_date = request.args.get('from_date') or ''
    to_date = request.args.get('to_date') or ''
    filter_entity = request.args.get('entity') or 'All'

    db = SessionLocal()
    try:
        patients = [p.to_dict() for p in db.query(Patient).all()]
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        settings = db.query(ClinicSettings).first()
        report = build_operational_report(
            report_type,
            from_date,
            to_date,
            filter_entity,
            patients,
            doctors,
            appointments,
            clinic_settings=settings.to_dict() if settings else None,
        )
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(['Report Title', report['title']])
        writer.writerow(['Generated At', report['generatedAt']])
        writer.writerow(['Reporting Period', report['reportingPeriod']])
        writer.writerow(['Summary Mode', report['aiModeLabel']])
        writer.writerow(['Executive Summary', report['executiveSummary']])
        writer.writerow(['Governance', report['governance']])
        writer.writerow([])
        writer.writerow(report['headers'])
        writer.writerows(report['rows'])
        return Response(
            buf.getvalue(),
            mimetype='text/csv',
            headers={'Content-Disposition': f"attachment; filename={report['filename']}"},
        )
    finally:
        db.close()


@app.get('/api/reports/export-pdf')
@require_auth('admin')
def export_report_pdf():
    report_type = request.args.get('type') or 'daily'
    from_date = request.args.get('from_date') or ''
    to_date = request.args.get('to_date') or ''
    filter_entity = request.args.get('entity') or 'All'

    db = SessionLocal()
    try:
        patients = [p.to_dict() for p in db.query(Patient).all()]
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        settings = db.query(ClinicSettings).first()
        report = build_operational_report(
            report_type,
            from_date,
            to_date,
            filter_entity,
            patients,
            doctors,
            appointments,
            clinic_settings=settings.to_dict() if settings else None,
        )
        pdf_bytes = generate_operational_pdf_bytes(report)
        pdf_name = report['filename'].replace('.csv', '.pdf')
        return Response(
            pdf_bytes,
            mimetype='application/pdf',
            headers={'Content-Disposition': f'attachment; filename={pdf_name}'},
        )
    finally:
        db.close()


# ---------------------------------------------------------------------------
# CSV Data Engineering Pipeline (Admin Only)
# ---------------------------------------------------------------------------

@app.get('/api/pipeline/aggregates')
@require_auth('admin')
def pipeline_aggregates():
    db = SessionLocal()
    try:
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        depts = [d.name for d in db.query(Department).filter(Department.is_active.is_(True)).all()]
        aggs = compute_sqlite_aggregates(appointments, doctors, depts)
        logs = [c.to_dict() for c in db.query(CsvIngestionLog).all()]
        return jsonify({
            **aggs,
            'logs': list(reversed(logs)),
            'totalAppointments': len(appointments),
        })
    finally:
        db.close()


@app.post('/api/pipeline/preview')
@require_auth('admin')
def pipeline_preview():
    csv_text = ''
    allow_new_patients = False
    if 'file' in request.files:
        csv_text = request.files['file'].read().decode('utf-8', errors='replace')
        allow_new_patients = str(request.form.get('allowNewPatients', '')).lower() in ('1', 'true', 'yes')
    else:
        payload = request.get_json(silent=True) or {}
        csv_text = payload.get('csvText') or ''
        allow_new_patients = bool(payload.get('allowNewPatients'))

    db = SessionLocal()
    try:
        patients = [p.to_dict() for p in db.query(Patient).all()]
        doctors = [d.to_dict() for d in db.query(Doctor).all()]
        appointments = [a.to_dict() for a in db.query(Appointment).all()]
        valid_depts = [d.name for d in db.query(Department).filter(Department.is_active.is_(True)).all()]
        result = run_csv_pipeline(
            csv_text,
            appointments,
            doctors,
            patients,
            valid_departments=valid_depts,
            allow_new_patients=allow_new_patients,
        )
        if result.get('error'):
            return jsonify(result), 400
        return jsonify(result)
    finally:
        db.close()


@app.post('/api/pipeline/commit')
@require_auth('admin')
def pipeline_commit():
    payload = request.get_json(silent=True) or {}
    file_name = payload.get('fileName') or 'imported_schedule.csv'
    preview = payload.get('preview') or {}
    valid_rows = preview.get('validRows') or []
    allow_new_patients = bool(payload.get('allowNewPatients'))

    db = SessionLocal()
    try:
        existing_count = db.query(Patient).count()
        created_patients = {}
        new_appointments_count = 0
        runtime_duplicates = []
        skipped_unmatched = []
        today = get_ist_today()
        imported_at = get_ist_now().strftime('%Y-%m-%d %H:%M IST')

        for idx, row in enumerate(valid_rows):
            pid = row.get('matchedPatientId')
            pname = (row.get('patientName') or '').strip()
            if pid:
                if not db.query(Patient).filter(Patient.id == pid).first():
                    skipped_unmatched.append(row)
                    continue
            else:
                if not allow_new_patients:
                    skipped_unmatched.append(row)
                    continue
                if not pname:
                    skipped_unmatched.append(row)
                    continue
                key = pname.lower()
                if key in created_patients:
                    pid = created_patients[key].id
                else:
                    existing_pat = db.query(Patient).filter(Patient.full_name.ilike(pname)).first()
                    if existing_pat:
                        pid = existing_pat.id
                    else:
                        next_num = 2041 + existing_count + len(created_patients)
                        new_pat = Patient(
                            id=f"PAT-CSV-{int(datetime.now().timestamp() * 1000)}-{idx}",
                            code=f"PT-{next_num}",
                            full_name=pname,
                            dob='1992-01-15',
                            age=34,
                            gender='Prefer not to say',
                            phone='+91 98000 00000',
                            email=f"{pname.lower().replace(' ', '.')}@example.in",
                            address='Bengaluru, Karnataka',
                            emergency_contact_name='On File',
                            emergency_contact_phone='',
                            emergency_contact='On File',
                            preferred_department=row.get('department') or 'General Medicine',
                            admin_notes=f'Admin-approved CSV import ({file_name})',
                            avatar='',
                            registered_at=today,
                            is_active=True,
                            is_demo=False,
                        )
                        db.add(new_pat)
                        created_patients[key] = new_pat
                        pid = new_pat.id
                        _write_audit(db, 'ADMIN_APPROVED_CSV_PATIENT_CREATION', 'patient', pid, f'Created via {file_name}')

            if _has_conflict(db, row['doctorId'], row['date'], row['time']):
                runtime_duplicates.append(row)
                continue

            apt = Appointment(
                id=f"APT-CSV-{int(datetime.now().timestamp() * 1000)}-{idx}",
                patient_id=pid,
                doctor_id=row['doctorId'],
                department=row.get('department') or 'General Medicine',
                date=row['date'],
                time=row['time'],
                status=row.get('status') or 'Booked',
                visit_reason=row.get('visitReason') or 'Routine Scheduled Follow-Up',
                lead_time_days=_lead_days(row['date']),
                reminder_sent=True,
                reminder_preference='In-App Notification',
                notes=f'Imported from {file_name}',
            )
            db.add(apt)
            new_appointments_count += 1

        dup_count = len(preview.get('duplicateRows') or []) + len(runtime_duplicates)
        inv_count = len(preview.get('invalidRows') or []) + len(skipped_unmatched)
        log = CsvIngestionLog(
            id=f"csv-{int(datetime.now().timestamp() * 1000)}",
            file_name=file_name,
            timestamp=imported_at,
            total_rows=int(preview.get('totalRows') or len(valid_rows)),
            validated_rows=new_appointments_count,
            duplicates_removed=dup_count,
            invalid_rows=inv_count,
            normalized_fields=int(preview.get('normalizedCount') or 0),
            status='Aggregated & Synced',
        )
        db.add(log)
        _push_notification(
            db,
            'CSV Data Imported',
            f'{file_name}: {new_appointments_count} records synced to operations ({dup_count} duplicates, {inv_count} invalid rejected).',
            'success',
            target_role='admin',
        )
        _write_audit(db, 'CSV_PIPELINE_COMMITTED', 'csv_ingestion', log.id, f'{file_name}: {new_appointments_count} imported, {dup_count} duplicates, {inv_count} invalid')
        db.commit()
        return jsonify({
            'log': log.to_dict(),
            'summary': {
                'fileName': file_name,
                'importedAt': imported_at,
                'uploadedRows': log.total_rows,
                'importedRows': new_appointments_count,
                'duplicateRows': dup_count,
                'invalidRows': inv_count,
                'rejectedRows': dup_count + inv_count,
                'newPatients': len(created_patients),
                'importSummaryCsv': preview.get('importSummaryCsv') or '',
            },
            'newAppointments': new_appointments_count,
            'newPatients': len(created_patients),
        })
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Email Notification & Scheduler Monitoring APIs (Admin Only)
# ---------------------------------------------------------------------------

@app.get('/api/admin/emails')
@require_auth('admin')
def admin_list_email_logs():
    status_filter = (request.args.get('status') or '').strip()
    try:
        limit = max(1, min(200, int(request.args.get('limit') or 100)))
    except ValueError:
        limit = 100

    db = SessionLocal()
    try:
        all_rows = db.query(EmailLog).order_by(EmailLog.attempt_time.desc()).all()
        summary = {
            'total': len(all_rows),
            'sent': sum(1 for r in all_rows if r.delivery_status == 'SENT'),
            'pending': sum(1 for r in all_rows if r.delivery_status == 'PENDING'),
            'failed': sum(1 for r in all_rows if r.delivery_status == 'FAILED'),
            'devMode': sum(1 for r in all_rows if r.delivery_status == 'NOT_SENT_DEV_MODE'),
        }
        filtered = (
            [r for r in all_rows if r.delivery_status == status_filter]
            if status_filter and status_filter != 'All'
            else all_rows
        )[:limit]
        return jsonify({
            'smtpStatus': Config.smtp_status(),
            'schedulerRunning': reminder_scheduler.is_running(),
            'pollSeconds': Config.EMAIL_REMINDER_POLL_SECONDS,
            'maxRetries': Config.EMAIL_MAX_RETRIES,
            'summary': summary,
            'emails': [r.to_dict() for r in filtered],
        })
    finally:
        db.close()


@app.post('/api/admin/emails/test')
@require_auth('admin')
def admin_send_test_email():
    payload = request.get_json(silent=True) or {}
    recipient = (payload.get('recipientEmail') or '').strip()
    if not is_valid_email(recipient):
        return jsonify({'error': 'Please provide a valid recipient email address.'}), 400

    db = SessionLocal()
    try:
        clinic_ctx = _build_clinic_ctx(db)
        _write_audit(db, 'ADMIN_TEST_EMAIL', 'email', recipient, f'Triggered SMTP test email to {recipient}')
        db.commit()
    finally:
        db.close()

    res = email_service.queue_email(
        email_type='SMTP_TEST',
        recipient_email=recipient,
        payload={
            'patientName': 'Clinic Administrator',
            'date': get_ist_today(),
            'time': get_ist_time_hhmm(),
            **clinic_ctx,
        },
        dispatch_async=False,
    )
    log = res.get('emailLog') or {}
    return jsonify({
        'ok': log.get('deliveryStatus') == 'SENT',
        'emailLog': log,
        'smtpStatus': Config.smtp_status(),
    })


@app.post('/api/admin/emails/<email_id>/retry')
@require_auth('admin')
def admin_retry_email(email_id):
    actor_email = (g.current_user or {}).get('email', 'admin')
    res = email_service.retry_email(email_id, actor_email=actor_email)
    if 'error' in res:
        return jsonify({'error': res['error']}), res.get('status', 400)
    db = SessionLocal()
    try:
        _write_audit(db, 'ADMIN_EMAIL_RETRY', 'email_log', email_id, f'Retried email delivery ({actor_email})')
        db.commit()
    finally:
        db.close()
    return jsonify({'emailLog': res['emailLog']})


@app.post('/api/admin/emails/run-reminders')
@require_auth('admin')
def admin_run_reminder_cycle():
    summary = reminder_scheduler.run_reminder_cycle(dispatch_async=False)
    db = SessionLocal()
    try:
        _write_audit(
            db,
            'ADMIN_SCHEDULER_TRIGGERED',
            'scheduler',
            'reminder_cycle',
            f"24h={summary['reminders24hTriggered']}, 2h={summary['reminders2hTriggered']}, retries={summary['retriesAttempted']}",
        )
        db.commit()
    finally:
        db.close()
    return jsonify(summary)


if __name__ == '__main__':
    if os.environ.get('MEDIFLOW_DISABLE_SCHEDULER') != '1':
        reminder_scheduler.start()
    app.run(
        host='127.0.0.1',
        port=Config.PORT,
        debug=(Config.FLASK_ENV == 'development'),
        use_reloader=False,
    )
