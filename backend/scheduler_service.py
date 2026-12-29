import os
import threading
from datetime import datetime

from config import Config
from database import SessionLocal
from email_service import email_service
from models import Appointment, AuditLog, ClinicSettings, Doctor, EmailLog, Patient
from utils_date import IST_TZ, get_ist_now


class ReminderScheduler:
    """Singleton IST background scheduler checking 24-hour and 2-hour appointment reminders."""

    def __init__(self):
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread = None
        self._running = False
        self._last_run_ist = None

    def is_running(self):
        return bool(self._running and self._thread and self._thread.is_alive())

    def _clinic_context(self, db):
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

    def run_reminder_cycle(self, now_ist=None, dispatch_async: bool = False):
        """Evaluate all active upcoming appointments in SQLite for 24h & 2h email reminders."""
        now_dt = now_ist or get_ist_now()
        if now_dt.tzinfo is None:
            now_dt = now_dt.replace(tzinfo=IST_TZ)
        else:
            now_dt = now_dt.astimezone(IST_TZ)

        self._last_run_ist = now_dt.isoformat(timespec='seconds')
        processed_24h = 0
        processed_2h = 0
        retried_count = 0

        db = SessionLocal()
        try:
            clinic_ctx = self._clinic_context(db)
            active_apts = (
                db.query(Appointment)
                .filter(Appointment.status.in_(['Booked', 'Confirmed', 'Pending']))
                .all()
            )
            patients_map = {p.id: p for p in db.query(Patient).all()}
            doctors_map = {d.id: d for d in db.query(Doctor).all()}

            for apt in active_apts:
                try:
                    apt_dt = datetime.strptime(f"{apt.date} {apt.time}", '%Y-%m-%d %H:%M').replace(tzinfo=IST_TZ)
                except ValueError:
                    continue

                hours_until = (apt_dt - now_dt).total_seconds() / 3600.0
                if hours_until <= 0:
                    # Past appointments never receive reminders
                    continue

                reminder_type = None
                if 2.0 < hours_until <= 24.5:
                    reminder_type = 'REMINDER_24_HOURS'
                elif 0.0 < hours_until <= 2.25:
                    reminder_type = 'REMINDER_2_HOURS'

                if not reminder_type:
                    continue

                pat = patients_map.get(apt.patient_id)
                doc = doctors_map.get(apt.doctor_id)
                if not pat:
                    continue

                dedup_key = f"{apt.id}|{reminder_type}|{apt.date}|{apt.time}"
                if db.query(EmailLog).filter(EmailLog.dedup_key == dedup_key).first():
                    continue

                payload = {
                    'patientName': pat.full_name,
                    'appointmentId': apt.id,
                    'doctorName': doc.name if doc else apt.doctor_id,
                    'specialization': doc.specialization if doc else '',
                    'department': apt.department,
                    'date': apt.date,
                    'time': apt.time,
                    'room': doc.room if doc else '',
                    'status': apt.status,
                    **clinic_ctx,
                }
                res = email_service.queue_email(
                    email_type=reminder_type,
                    recipient_email=pat.email,
                    payload=payload,
                    appointment_id=apt.id,
                    patient_id=pat.id,
                    scheduled_for=f'{apt.date} {apt.time} IST',
                    dedup_key=dedup_key,
                    dispatch_async=dispatch_async,
                )
                if not res.get('skippedDuplicate'):
                    if reminder_type == 'REMINDER_24_HOURS':
                        processed_24h += 1
                    else:
                        processed_2h += 1
                    log_info = res.get('emailLog') or {}
                    if log_info.get('deliveryStatus') == 'SENT':
                        apt.reminder_sent = True
                        apt.last_reminder_sent_at = now_dt.isoformat(timespec='seconds')
                    db.add(AuditLog(
                        id=f"AUD-SCH-{int(datetime.now().timestamp() * 1000)}-{apt.id[-4:]}",
                        actor_user_id='scheduler',
                        actor_role='system',
                        action=f'SCHEDULER_{reminder_type}',
                        target_type='appointment',
                        target_id=apt.id,
                        details=f"{reminder_type} -> {log_info.get('deliveryStatus', 'QUEUED')} ({apt.date} {apt.time} IST)",
                    ))

            # Retry eligible transient failures (strictly limited by EMAIL_MAX_RETRIES)
            retry_candidates = (
                db.query(EmailLog)
                .filter(
                    EmailLog.delivery_status == 'FAILED',
                    EmailLog.is_permanent_failure.is_(False),
                    EmailLog.retry_count < Config.EMAIL_MAX_RETRIES,
                )
                .limit(10)
                .all()
            )
            retry_ids = [r.id for r in retry_candidates]
            db.commit()
        finally:
            db.close()

        for eid in retry_ids:
            out = email_service.retry_email(eid, actor_email='scheduler')
            if out.get('emailLog'):
                retried_count += 1

        return {
            'checkedAtIst': self._last_run_ist,
            'reminders24hTriggered': processed_24h,
            'reminders2hTriggered': processed_2h,
            'retriesAttempted': retried_count,
        }

    def start(self):
        with self._lock:
            # Guard against duplicate scheduler threads when Werkzeug debug reloader runs parent process
            if os.environ.get('FLASK_DEBUG') == '1' and os.environ.get('WERKZEUG_RUN_MAIN') == 'false':
                return False
            if self._running and self._thread and self._thread.is_alive():
                return False

            self._stop_event.clear()
            self._running = True

            def _loop():
                # Run an immediate catch-up pass shortly after startup to recover across restarts
                self._stop_event.wait(2.0)
                while not self._stop_event.is_set():
                    try:
                        self.run_reminder_cycle(dispatch_async=False)
                    except Exception:
                        pass
                    self._stop_event.wait(max(10, Config.EMAIL_REMINDER_POLL_SECONDS))

            self._thread = threading.Thread(target=_loop, name='MediFlowReminderScheduler', daemon=True)
            self._thread.start()
            return True

    def stop(self):
        with self._lock:
            self._running = False
            self._stop_event.set()


reminder_scheduler = ReminderScheduler()
