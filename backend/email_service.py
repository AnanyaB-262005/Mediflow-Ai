import html
import json
import re
import smtplib
import ssl
import threading
import uuid
from datetime import datetime
from email.message import EmailMessage

from sqlalchemy.exc import IntegrityError

from config import Config
from database import SessionLocal
from models import AuditLog, ClinicSettings, EmailLog
from utils_date import get_ist_now

EMAIL_REGEX = re.compile(r'^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$')

VALID_EMAIL_TYPES = {
    'APPOINTMENT_CONFIRMATION',
    'APPOINTMENT_RESCHEDULED',
    'APPOINTMENT_CANCELLED',
    'REMINDER_24_HOURS',
    'REMINDER_2_HOURS',
    'MANUAL_REMINDER',
    'SMTP_TEST',
    'DOCTOR_SCHEDULE_DECISION',
    'DOCTOR_APPOINTMENT_NOTICE',
}


def is_valid_email(addr: str) -> bool:
    s = str(addr or '').strip()
    if not s or len(s) > 160 or '\r' in s or '\n' in s or '\0' in s:
        return False
    return bool(EMAIL_REGEX.match(s))


def _sanitize_header(val: str) -> str:
    return re.sub(r'[\r\n\0]+', ' ', str(val or '')).strip()


def _format_12h(time24: str) -> str:
    try:
        hh, mm = map(int, (time24 or '09:00').split(':'))
        suffix = 'PM' if hh >= 12 else 'AM'
        h12 = 12 if hh % 12 == 0 else hh % 12
        return f'{h12}:{mm:02d} {suffix} IST'
    except Exception:
        return str(time24 or '')


def _render_html_shell(title: str, subtitle: str, body_html: str, clinic_name: str, clinic_address: str, clinic_phone: str, clinic_email: str) -> str:
    safe_title = html.escape(title)
    safe_sub = html.escape(subtitle)
    safe_cname = html.escape(clinic_name or 'MediFlow AI Outpatient Center')
    safe_addr = html.escape(clinic_address or 'Indiranagar, Bengaluru, Karnataka 560038')
    safe_phone = html.escape(clinic_phone or '+91 80 4123 8800')
    safe_email = html.escape(clinic_email or 'desk@mediflowai.in')

    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:'Inter',Arial,Helvetica,sans-serif;color:#172B3A;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:#0D9488;padding:22px 26px;color:#FFFFFF;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">MediFlow AI • Bengaluru Outpatient Operations</div>
              <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;font-weight:700;">{safe_title}</h1>
              <p style="margin:4px 0 0;font-size:13px;opacity:0.92;">{safe_sub}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px;font-size:14px;line-height:1.6;color:#172B3A;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 26px;background:#F7FAFA;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;line-height:1.5;">
              <strong style="color:#172B3A;">{safe_cname}</strong><br>
              {safe_addr}<br>
              Administrative Desk: {safe_phone} • {safe_email}<br><br>
              <span style="font-size:11px;color:#0F766E;">Operational &amp; Administrative Support Only – Non-Clinical System. Please do not reply with medical records.</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def render_email_template(email_type: str, payload: dict) -> tuple[str, str, str]:
    """Returns (subject, plain_text, html_body) with escaped dynamic values and strictly non-clinical details."""
    patient_name = str(payload.get('patientName') or 'Patient')
    apt_id = str(payload.get('appointmentId') or '')
    doctor_name = str(payload.get('doctorName') or 'Doctor')
    specialization = str(payload.get('specialization') or 'Outpatient Consultation Desk')
    department = str(payload.get('department') or 'General Medicine')
    apt_date = str(payload.get('date') or '')
    apt_time = _format_12h(payload.get('time') or '')
    old_date = str(payload.get('oldDate') or '')
    old_time = _format_12h(payload.get('oldTime') or '')
    room = str(payload.get('room') or '')
    status = str(payload.get('status') or 'Booked')
    clinic_name = str(payload.get('clinicName') or 'MediFlow AI Outpatient Center (Bengaluru)')
    clinic_address = str(payload.get('clinicAddress') or '100 Feet Road, Indiranagar, Bengaluru 560038')
    clinic_phone = str(payload.get('clinicPhone') or '+91 80 4123 8800')
    clinic_email = str(payload.get('clinicEmail') or 'desk@mediflowai.in')

    ep = html.escape(patient_name)
    ea = html.escape(apt_id)
    edoc = html.escape(doctor_name)
    espec = html.escape(specialization)
    edept = html.escape(department)
    edate = html.escape(apt_date)
    etime = html.escape(apt_time)
    eroom = html.escape(room)
    estatus = html.escape(status)

    def details_table(rows_list):
        trs = ''.join(
            f'<tr><td style="padding:8px 12px;border-bottom:1px solid #E2E8F0;color:#64748B;width:38%;font-size:13px;">{html.escape(k)}</td>'
            f'<td style="padding:8px 12px;border-bottom:1px solid #E2E8F0;color:#172B3A;font-weight:600;font-size:13px;">{html.escape(v)}</td></tr>'
            for k, v in rows_list
        )
        return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border:1px solid #E2E8F0;border-radius:10px;background:#F8FAFC;">{trs}</table>'

    if email_type == 'APPOINTMENT_CONFIRMATION':
        subject = 'Appointment Confirmation – MediFlow AI'
        text = (
            f"Hello {patient_name},\n\n"
            f"Your outpatient appointment is confirmed.\n"
            f"Appointment ID: {apt_id}\nDoctor: {doctor_name} ({specialization})\n"
            f"Department: {department}\nDate & Time: {apt_date} at {apt_time}\n"
            f"Location: {clinic_name}, {clinic_address} ({room})\nStatus: {status}\n\n"
            f"Manage or reschedule your appointment anytime from the MediFlow AI Patient Portal.\n"
            f"For administrative queries, contact {clinic_phone} or {clinic_email}."
        )
        body = (
            f"<p>Hello <strong>{ep}</strong>,</p>"
            f"<p>Your outpatient appointment has been scheduled with <strong>{html.escape(clinic_name)}</strong>. Please keep your Appointment ID handy at check-in.</p>"
            + details_table([
                ('Appointment ID', apt_id),
                ('Doctor', f'{doctor_name} ({specialization})'),
                ('Department', f'{department} • {room}' if room else department),
                ('Date & Time', f'{apt_date} at {apt_time}'),
                ('Status', status),
                ('Clinic Address', clinic_address),
            ])
            + "<p style='font-size:13px;color:#475569;'>To view details, reschedule, or cancel up to 12 hours before your slot, sign in to the <strong>MediFlow AI Patient Portal</strong> → <em>My Appointments</em>.</p>"
        )
        return subject, text, _render_html_shell('Appointment Confirmed', f'Booking Reference: {apt_id}', body, clinic_name, clinic_address, clinic_phone, clinic_email)

    if email_type == 'APPOINTMENT_RESCHEDULED':
        subject = 'Your Appointment Has Been Rescheduled – MediFlow AI'
        text = (
            f"Hello {patient_name},\n\n"
            f"Your appointment {apt_id} has been rescheduled.\n"
            f"Previous Schedule: {old_date} at {old_time}\n"
            f"New Schedule: {apt_date} at {apt_time}\n"
            f"Doctor: {doctor_name} ({department})\nUpdated Status: {status}\n\n"
            f"Sign in to the MediFlow AI Patient Portal to review your updated schedule."
        )
        body = (
            f"<p>Hello <strong>{ep}</strong>,</p>"
            f"<p>Your outpatient appointment schedule has been updated. Automated reminders will apply to your new IST time slot.</p>"
            + details_table([
                ('Appointment ID', apt_id),
                ('Previous Date & Time', f'{old_date} at {old_time}'),
                ('New Date & Time', f'{apt_date} at {apt_time}'),
                ('Doctor & Department', f'{doctor_name} • {department}'),
                ('Updated Status', status),
            ])
            + "<p style='font-size:13px;color:#475569;'>Please arrive 10 minutes before your updated slot. If you need another slot, manage this booking in the Patient Portal.</p>"
        )
        return subject, text, _render_html_shell('Appointment Rescheduled', f'Updated Schedule for {apt_id}', body, clinic_name, clinic_address, clinic_phone, clinic_email)

    if email_type == 'APPOINTMENT_CANCELLED':
        subject = 'Appointment Cancellation Confirmation – MediFlow AI'
        text = (
            f"Hello {patient_name},\n\n"
            f"This confirms that appointment {apt_id} with {doctor_name} on {apt_date} at {apt_time} has been cancelled.\n\n"
            f"To book a new slot anytime, open Book Appointment in the MediFlow AI Patient Portal."
        )
        body = (
            f"<p>Hello <strong>{ep}</strong>,</p>"
            f"<p>This email confirms that your scheduled appointment below has been <strong>cancelled</strong> and the consultation slot has been released.</p>"
            + details_table([
                ('Appointment ID', apt_id),
                ('Doctor & Department', f'{doctor_name} • {department}'),
                ('Cancelled Date & Time', f'{apt_date} at {apt_time}'),
                ('Status', 'Cancelled'),
            ])
            + "<p style='font-size:13px;color:#475569;'>Need another visit? Sign in to the <strong>MediFlow AI Patient Portal</strong> and select <strong>Book Appointment</strong> to choose an open IST slot.</p>"
        )
        return subject, text, _render_html_shell('Cancellation Confirmation', f'Reference: {apt_id}', body, clinic_name, clinic_address, clinic_phone, clinic_email)

    if email_type in ('REMINDER_24_HOURS', 'REMINDER_2_HOURS', 'MANUAL_REMINDER'):
        if email_type == 'REMINDER_24_HOURS':
            subject = 'Appointment Reminder – Tomorrow | MediFlow AI'
            banner_title = 'Appointment Reminder — Tomorrow'
            lead = 'This is an automated 24-hour scheduling reminder for your upcoming outpatient appointment.'
        elif email_type == 'REMINDER_2_HOURS':
            subject = 'Appointment Reminder – In 2 Hours | MediFlow AI'
            banner_title = 'Appointment Reminder — Starting Soon'
            lead = 'Your scheduled outpatient visit begins in approximately 2 hours. Please arrive 10 minutes early for check-in.'
        else:
            subject = 'Appointment Reminder | MediFlow AI'
            banner_title = 'Clinic Appointment Reminder'
            lead = 'Here is an administrative scheduling reminder sent by the clinic desk for your upcoming visit.'

        text = (
            f"Hello {patient_name},\n\n{lead}\n"
            f"Appointment ID: {apt_id}\nDoctor: {doctor_name} ({department})\n"
            f"Date & Time: {apt_date} at {apt_time}\nAddress: {clinic_address}\n\n"
            f"To reschedule or cancel, sign in to the MediFlow AI Patient Portal → My Appointments."
        )
        body = (
            f"<p>Hello <strong>{ep}</strong>,</p><p>{html.escape(lead)}</p>"
            + details_table([
                ('Appointment ID', apt_id),
                ('Doctor', doctor_name),
                ('Department', f'{department} • {room}' if room else department),
                ('Date & Time', f'{apt_date} at {apt_time}'),
                ('Clinic Address', clinic_address),
            ])
            + "<p style='font-size:13px;color:#475569;'>If you are unable to attend, please reschedule or cancel in advance via the <strong>MediFlow AI Patient Portal</strong> so the slot can assist another patient.</p>"
        )
        return subject, text, _render_html_shell(banner_title, f'Appointment {apt_id}', body, clinic_name, clinic_address, clinic_phone, clinic_email)

    if email_type == 'DOCTOR_SCHEDULE_DECISION':
        decision = str(payload.get('decision') or 'Updated')
        req_type = str(payload.get('requestType') or 'Schedule Request')
        admin_note = str(payload.get('adminNote') or '')
        subject = f'Schedule Request {decision} – MediFlow AI'
        text = (
            f"Hello {doctor_name},\n\n"
            f"Your administrative schedule request ({req_type}) has been marked: {decision}.\n"
            + (f"Scheduled/Affected Date: {apt_date}\n" if apt_date else '')
            + (f"Admin Note: {admin_note}\n" if admin_note else '')
            + "\nSign in to the MediFlow AI Doctor Portal → My Schedule to review your updated shift roster."
        )
        body = (
            f"<p>Hello <strong>{edoc}</strong>,</p>"
            f"<p>Clinic Administration has reviewed your schedule change request.</p>"
            + details_table([
                ('Request Type', req_type),
                ('Decision', decision),
                ('Date / Shift', f"{apt_date} {payload.get('shiftRange', '')}".strip() or 'Profile Roster'),
                ('Admin Note', admin_note or 'Reviewed by Operations Desk'),
            ])
        )
        return subject, text, _render_html_shell(
            f'Schedule Request {decision}',
            'Doctor Portal Operational Update',
            body,
            clinic_name,
            clinic_address,
            clinic_phone,
            clinic_email,
        )

    if email_type == 'DOCTOR_APPOINTMENT_NOTICE':
        event_label = str(payload.get('eventLabel') or 'Appointment Schedule Update')
        subject = f'{event_label} ({apt_id}) – MediFlow AI'
        text = (
            f"Hello {doctor_name},\n\n"
            f"{event_label} for your outpatient schedule:\n"
            f"Appointment ID: {apt_id}\nPatient: {patient_name}\n"
            f"Date & Time: {apt_date} at {apt_time}\nDepartment: {department} ({room})\nStatus: {status}"
        )
        body = (
            f"<p>Hello <strong>{edoc}</strong>,</p>"
            f"<p>{html.escape(event_label)} on your outpatient schedule:</p>"
            + details_table([
                ('Appointment ID', apt_id),
                ('Patient', patient_name),
                ('Department', f'{department} • {room}' if room else department),
                ('Date & Time', f'{apt_date} at {apt_time}'),
                ('Status', status),
            ])
        )
        return subject, text, _render_html_shell(
            event_label,
            f'Appointment {apt_id}',
            body,
            clinic_name,
            clinic_address,
            clinic_phone,
            clinic_email,
        )

    # SMTP_TEST
    subject = 'MediFlow AI – SMTP Configuration Test'
    text = (
        f"Hello {patient_name},\n\n"
        f"This is a verification email confirming that MediFlow AI SMTP notification transport is configured and operational.\n"
        f"Clinic: {clinic_name} ({clinic_address})\nGenerated At (IST): {apt_date} {apt_time}"
    )
    body = (
        f"<p>Hello <strong>{ep}</strong>,</p>"
        "<p>This test message confirms your MediFlow AI backend SMTP connection and TLS authentication succeeded.</p>"
        + details_table([
            ('Service', 'MediFlow AI Email Notification Engine'),
            ('Clinic', clinic_name),
            ('Timestamp (IST)', f'{apt_date} {apt_time}'.strip() or get_ist_now().strftime('%Y-%m-%d %H:%M IST')),
        ])
    )
    return subject, text, _render_html_shell('SMTP Connectivity Test', 'Administrative Verification Message', body, clinic_name, clinic_address, clinic_phone, clinic_email)


class EmailService:
    def __init__(self, smtp_factory=None):
        self._smtp_factory = smtp_factory
        self._threads_lock = threading.Lock()
        self._active_threads = []

    def set_smtp_factory(self, smtp_factory):
        """Inject a mock SMTP class factory for automated offline tests."""
        self._smtp_factory = smtp_factory

    def wait_for_pending(self, timeout: float = 5.0):
        with self._threads_lock:
            threads = list(self._active_threads)
        for t in threads:
            if t.is_alive():
                t.join(timeout=timeout)

    def _get_smtp_settings(self):
        return {
            'host': Config.SMTP_HOST,
            'port': Config.SMTP_PORT,
            'username': Config.SMTP_USERNAME,
            'password': Config.SMTP_PASSWORD,
            'from_email': Config.SMTP_FROM_EMAIL,
            'from_name': Config.SMTP_FROM_NAME,
            'use_tls': Config.SMTP_USE_TLS,
            'max_retries': Config.EMAIL_MAX_RETRIES,
            **Config.smtp_status(),
        }

    def _open_smtp_connection(self, cfg):
        if self._smtp_factory is not None:
            return self._smtp_factory(cfg['host'], cfg['port'], timeout=10)
        if cfg['port'] == 465:
            context = ssl.create_default_context()
            return smtplib.SMTP_SSL(cfg['host'], cfg['port'], timeout=10, context=context)
        return smtplib.SMTP(cfg['host'], cfg['port'], timeout=10)

    def _execute_smtp_delivery(self, email_log_id: str, subject: str, plain_text: str, html_body: str, recipient: str):
        cfg = self._get_smtp_settings()
        db = SessionLocal()
        try:
            row = db.query(EmailLog).filter(EmailLog.id == email_log_id).first()
            if not row:
                return
            now_str = get_ist_now().isoformat(timespec='seconds')
            row.attempt_time = now_str

            if not is_valid_email(recipient):
                row.delivery_status = 'FAILED'
                row.is_permanent_failure = True
                row.failure_reason = 'Invalid recipient email address or unsafe header characters.'
                db.commit()
                return

            if not cfg['configured']:
                row.delivery_status = 'NOT_SENT_DEV_MODE'
                row.is_permanent_failure = False
                row.failure_reason = (
                    'Safe Dev Mode: SMTP credentials not configured in backend/.env '
                    f"(missing: {', '.join(cfg['missingFields'])})."
                )
                db.commit()
                return

            msg = EmailMessage()
            msg['Subject'] = _sanitize_header(subject)
            msg['From'] = f"{_sanitize_header(cfg['from_name'])} <{_sanitize_header(cfg['from_email'])}>"
            msg['To'] = _sanitize_header(recipient)
            msg.set_content(plain_text)
            msg.add_alternative(html_body, subtype='html')

            try:
                server = self._open_smtp_connection(cfg)
                try:
                    server.ehlo()
                    if cfg['use_tls'] and cfg['port'] != 465:
                        server.starttls(context=ssl.create_default_context())
                        server.ehlo()
                    server.login(cfg['username'], cfg['password'])
                    server.send_message(msg)
                finally:
                    try:
                        server.quit()
                    except Exception:
                        pass

                row.delivery_status = 'SENT'
                row.failure_reason = None
                row.is_permanent_failure = False
                db.commit()
            except smtplib.SMTPRecipientsRefused as exc:
                row.delivery_status = 'FAILED'
                row.retry_count += 1
                row.is_permanent_failure = True
                row.failure_reason = f'Permanent recipient rejection: {str(exc)[:220]}'
                db.commit()
            except smtplib.SMTPAuthenticationError:
                row.delivery_status = 'FAILED'
                row.retry_count += 1
                row.is_permanent_failure = False
                # Never expose SMTP password in error logs
                row.failure_reason = 'SMTP authentication failed. Verify SMTP_USERNAME and Gmail App Password.'
                db.commit()
            except smtplib.SMTPResponseException as exc:
                row.delivery_status = 'FAILED'
                row.retry_count += 1
                # 5xx errors other than auth/temporary are treated as permanent
                row.is_permanent_failure = 500 <= int(getattr(exc, 'smtp_code', 500)) < 600
                row.failure_reason = f"SMTP error ({getattr(exc, 'smtp_code', '')}): {str(exc.smtp_error)[:200]}"
                db.commit()
            except Exception as exc:
                row.delivery_status = 'FAILED'
                row.retry_count += 1
                row.is_permanent_failure = False
                row.failure_reason = f'Temporary SMTP transport error: {type(exc).__name__}: {str(exc)[:180]}'
                db.commit()
        finally:
            db.close()

    def queue_email(
        self,
        *,
        email_type: str,
        recipient_email: str,
        payload: dict,
        appointment_id: str | None = None,
        patient_id: str | None = None,
        scheduled_for: str = '',
        dedup_key: str | None = None,
        dispatch_async: bool = True,
    ) -> dict:
        if email_type not in VALID_EMAIL_TYPES:
            raise ValueError(f'Unsupported email type: {email_type}')

        recipient = str(recipient_email or '').strip()
        if not dedup_key:
            base_apt = appointment_id or 'GENERAL'
            dedup_key = f"{base_apt}|{email_type}|{scheduled_for or uuid.uuid4().hex[:10]}"

        subject, plain_text, html_body = render_email_template(email_type, payload)
        now_str = get_ist_now().isoformat(timespec='seconds')
        email_id = f"EML-{uuid.uuid4().hex[:10].upper()}"

        # Attach clinic settings fallback if caller didn't pass them
        safe_payload = {
            k: v for k, v in payload.items()
            if k not in ('smtpPassword', 'password', 'token')
        }

        db = SessionLocal()
        try:
            existing = db.query(EmailLog).filter(EmailLog.dedup_key == dedup_key).first()
            if existing:
                return {'skippedDuplicate': True, 'emailLog': existing.to_dict()}

            log_row = EmailLog(
                id=email_id,
                appointment_id=appointment_id,
                patient_id=patient_id,
                recipient_email=recipient[:160] if recipient else 'missing-email',
                email_type=email_type,
                subject=_sanitize_header(subject)[:240],
                scheduled_for=scheduled_for[:64],
                attempt_time=now_str,
                delivery_status='PENDING',
                failure_reason=None,
                retry_count=0,
                is_permanent_failure=not is_valid_email(recipient),
                dedup_key=dedup_key[:200],
                payload_json=json.dumps(safe_payload),
            )
            db.add(log_row)
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
                existing_after = db.query(EmailLog).filter(EmailLog.dedup_key == dedup_key).first()
                return {'skippedDuplicate': True, 'emailLog': existing_after.to_dict() if existing_after else None}
        finally:
            db.close()

        if dispatch_async:
            def _runner():
                self._execute_smtp_delivery(email_id, subject, plain_text, html_body, recipient)

            t = threading.Thread(target=_runner, daemon=True)
            with self._threads_lock:
                self._active_threads = [th for th in self._active_threads if th.is_alive()]
                self._active_threads.append(t)
            t.start()
        else:
            self._execute_smtp_delivery(email_id, subject, plain_text, html_body, recipient)

        db2 = SessionLocal()
        try:
            fresh = db2.query(EmailLog).filter(EmailLog.id == email_id).first()
            return {'skippedDuplicate': False, 'emailLog': fresh.to_dict() if fresh else None}
        finally:
            db2.close()

    def retry_email(self, email_log_id: str, actor_email: str = 'admin') -> dict:
        db = SessionLocal()
        try:
            row = db.query(EmailLog).filter(EmailLog.id == email_log_id).first()
            if not row:
                return {'error': 'Email log record not found.', 'status': 404}
            if row.delivery_status == 'SENT':
                return {'error': 'This email was already delivered successfully.', 'status': 400}
            if row.is_permanent_failure:
                return {'error': 'Permanent failure (invalid/refused recipient) cannot be retried.', 'status': 400}
            if row.retry_count >= Config.EMAIL_MAX_RETRIES:
                return {'error': f'Retry limit reached ({Config.EMAIL_MAX_RETRIES} attempts).', 'status': 400}

            payload = json.loads(row.payload_json or '{}')
            recipient = row.recipient_email
            email_type = row.email_type
            db.add(AuditLog(
                id=f"AUD-{int(datetime.now().timestamp() * 1000)}",
                actor_user_id=actor_email,
                actor_role='admin',
                action='EMAIL_RETRY_TRIGGERED',
                target_type='email_log',
                target_id=row.id,
                details=f"Retried {email_type} for {row.appointment_id or 'admin test'} (attempt {row.retry_count + 1})",
            ))
            db.commit()
        finally:
            db.close()

        subject, plain_text, html_body = render_email_template(email_type, payload)
        self._execute_smtp_delivery(email_log_id, subject, plain_text, html_body, recipient)

        db2 = SessionLocal()
        try:
            updated = db2.query(EmailLog).filter(EmailLog.id == email_log_id).first()
            return {'emailLog': updated.to_dict() if updated else None, 'status': 200}
        finally:
            db2.close()


email_service = EmailService()
