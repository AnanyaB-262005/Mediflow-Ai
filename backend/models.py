import json
from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from database import Base


class User(Base):
    __tablename__ = 'users'

    id = Column(String(64), primary_key=True)
    email = Column(String(160), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False)  # 'admin' | 'patient'
    full_name = Column(String(160), nullable=False)
    patient_id = Column(String(64), ForeignKey('patients.id'), nullable=True)
    doctor_id = Column(String(64), ForeignKey('doctors.id'), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(String(40), nullable=False, default=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self):
        return {
            'id': self.id,
            'email': self.email,
            'role': self.role,
            'fullName': self.full_name,
            'patientId': self.patient_id,
            'doctorId': self.doctor_id,
            'isActive': bool(self.is_active),
            'createdAt': self.created_at,
        }


class Department(Base):
    __tablename__ = 'departments'

    id = Column(String(64), primary_key=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(String(255), nullable=False, default='')
    suite_range = Column(String(64), nullable=False, default='Ground Floor')
    is_active = Column(Boolean, nullable=False, default=True)

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'description': self.description,
            'suiteRange': self.suite_range,
            'isActive': bool(self.is_active),
        }


class ClinicSettings(Base):
    __tablename__ = 'clinic_settings'

    id = Column(String(32), primary_key=True, default='default')
    clinic_name = Column(String(160), nullable=False, default='MediFlow AI Outpatient Center')
    phone = Column(String(64), nullable=False, default='+91 80 4123 8900')
    email = Column(String(160), nullable=False, default='care@mediflowai.in')
    address = Column(String(255), nullable=False, default='100 Feet Road, Indiranagar, Bengaluru 560038')
    weekday_hours = Column(String(64), nullable=False, default='09:00 AM – 05:30 PM IST')
    saturday_hours = Column(String(64), nullable=False, default='09:00 AM – 02:00 PM IST')
    default_slot_duration = Column(Integer, nullable=False, default=30)
    in_app_reminders_enabled = Column(Boolean, nullable=False, default=True)
    cancellation_window_hours = Column(Integer, nullable=False, default=12)

    def to_dict(self):
        return {
            'id': self.id,
            'clinicName': self.clinic_name,
            'phone': self.phone,
            'email': self.email,
            'address': self.address,
            'weekdayHours': self.weekday_hours,
            'saturdayHours': self.saturday_hours,
            'defaultSlotDuration': self.default_slot_duration,
            'inAppRemindersEnabled': bool(self.in_app_reminders_enabled),
            'cancellationWindowHours': self.cancellation_window_hours,
        }


class Patient(Base):
    __tablename__ = 'patients'

    id = Column(String(64), primary_key=True)
    code = Column(String(32), unique=True, nullable=False)
    full_name = Column(String(160), nullable=False)
    dob = Column(String(20), nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String(32), nullable=False, default='Prefer not to say')
    phone = Column(String(64), nullable=False)
    email = Column(String(160), nullable=False)
    address = Column(String(255), nullable=False, default='Bengaluru, Karnataka')
    emergency_contact_name = Column(String(160), nullable=False, default='On File')
    emergency_contact_phone = Column(String(64), nullable=False, default='')
    emergency_contact = Column(String(220), nullable=False, default='On File')
    preferred_department = Column(String(100), nullable=False, default='General Medicine')
    admin_notes = Column(Text, nullable=False, default='')
    avatar = Column(Text, nullable=False, default='')
    registered_at = Column(String(20), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    is_demo = Column(Boolean, nullable=False, default=False)

    appointments = relationship('Appointment', back_populates='patient', cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'code': self.code,
            'fullName': self.full_name,
            'dob': self.dob,
            'age': self.age,
            'gender': self.gender,
            'phone': self.phone,
            'email': self.email,
            'address': self.address,
            'emergencyContactName': self.emergency_contact_name,
            'emergencyContactPhone': self.emergency_contact_phone,
            'emergencyContact': self.emergency_contact,
            'preferredDepartment': self.preferred_department,
            'adminNotes': self.admin_notes,
            'avatar': self.avatar,
            'registeredAt': self.registered_at,
            'isActive': bool(self.is_active),
            'isDemo': bool(self.is_demo),
        }


class Doctor(Base):
    __tablename__ = 'doctors'

    id = Column(String(64), primary_key=True)
    name = Column(String(160), nullable=False)
    department = Column(String(100), nullable=False)
    specialization = Column(String(160), nullable=False, default='')
    room = Column(String(64), nullable=False, default='Suite 101')
    phone = Column(String(64), nullable=False, default='+91 80 4123 8910')
    email = Column(String(160), nullable=False, default='desk@mediflowai.in')
    working_days_json = Column(Text, nullable=False, default='["Mon","Tue","Wed","Thu","Fri"]')
    shift_start = Column(String(10), nullable=False, default='09:00')
    shift_end = Column(String(10), nullable=False, default='17:00')
    slot_duration_minutes = Column(Integer, nullable=False, default=30)
    available = Column(Boolean, nullable=False, default=True)
    experience_years = Column(Integer, nullable=False, default=5)
    photo = Column(Text, nullable=False, default='')
    daily_capacity = Column(Integer, nullable=False, default=12)
    is_demo = Column(Boolean, nullable=False, default=False)

    appointments = relationship('Appointment', back_populates='doctor', cascade='all, delete-orphan')

    def to_dict(self):
        try:
            days = json.loads(self.working_days_json or '[]')
        except Exception:
            days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
        return {
            'id': self.id,
            'name': self.name,
            'department': self.department,
            'specialization': self.specialization,
            'room': self.room,
            'phone': self.phone,
            'email': self.email,
            'workingDays': days,
            'shiftStart': self.shift_start,
            'shiftEnd': self.shift_end,
            'slotDurationMinutes': self.slot_duration_minutes,
            'available': bool(self.available),
            'experienceYears': self.experience_years,
            'photo': self.photo,
            'dailyCapacity': self.daily_capacity,
            'isDemo': bool(self.is_demo),
        }


class Appointment(Base):
    __tablename__ = 'appointments'

    id = Column(String(64), primary_key=True)
    patient_id = Column(String(64), ForeignKey('patients.id'), nullable=False)
    doctor_id = Column(String(64), ForeignKey('doctors.id'), nullable=False)
    department = Column(String(100), nullable=False)
    date = Column(String(20), nullable=False)
    time = Column(String(10), nullable=False)
    status = Column(String(32), nullable=False, default='Booked')
    visit_reason = Column(String(160), nullable=False, default='Routine Scheduled Follow-Up')
    lead_time_days = Column(Integer, nullable=False, default=1)
    reminder_sent = Column(Boolean, nullable=False, default=False)
    last_reminder_sent_at = Column(String(40), nullable=True)
    reminder_preference = Column(String(64), nullable=False, default='In-App Notification')
    notes = Column(Text, nullable=False, default='')
    created_at = Column(String(40), nullable=False, default=lambda: datetime.now(timezone.utc).isoformat())

    patient = relationship('Patient', back_populates='appointments')
    doctor = relationship('Doctor', back_populates='appointments')

    def to_dict(self):
        return {
            'id': self.id,
            'patientId': self.patient_id,
            'doctorId': self.doctor_id,
            'department': self.department,
            'date': self.date,
            'time': self.time,
            'status': self.status,
            'visitReason': self.visit_reason,
            'leadTimeDays': self.lead_time_days,
            'reminderSent': bool(self.reminder_sent),
            'lastReminderSentAt': self.last_reminder_sent_at,
            'reminderPreference': self.reminder_preference,
            'notes': self.notes,
        }


class CsvIngestionLog(Base):
    __tablename__ = 'csv_ingestion_logs'

    id = Column(String(64), primary_key=True)
    file_name = Column(String(255), nullable=False)
    timestamp = Column(String(40), nullable=False)
    total_rows = Column(Integer, nullable=False, default=0)
    validated_rows = Column(Integer, nullable=False, default=0)
    duplicates_removed = Column(Integer, nullable=False, default=0)
    invalid_rows = Column(Integer, nullable=False, default=0)
    normalized_fields = Column(Integer, nullable=False, default=0)
    status = Column(String(64), nullable=False, default='Aggregated & Synced')

    def to_dict(self):
        return {
            'id': self.id,
            'fileName': self.file_name,
            'timestamp': self.timestamp,
            'totalRows': self.total_rows,
            'validatedRows': self.validated_rows,
            'duplicatesRemoved': self.duplicates_removed,
            'invalidRows': self.invalid_rows,
            'normalizedFields': self.normalized_fields,
            'status': self.status,
        }


class Notification(Base):
    __tablename__ = 'notifications'

    id = Column(String(64), primary_key=True)
    title = Column(String(160), nullable=False)
    detail = Column(Text, nullable=False)
    time_label = Column(String(40), nullable=False, default='Just now')
    unread = Column(Boolean, nullable=False, default=True)
    type = Column(String(32), nullable=False, default='info')
    target_role = Column(String(32), nullable=False, default='admin')  # 'admin' | 'patient' | 'doctor' | 'all'
    patient_id = Column(String(64), nullable=True)
    doctor_id = Column(String(64), nullable=True)
    appointment_id = Column(String(64), nullable=True)
    created_at = Column(String(40), nullable=False, default=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self):
        return {
            'id': self.id,
            'title': self.title,
            'detail': self.detail,
            'time': self.time_label,
            'unread': bool(self.unread),
            'type': self.type,
            'targetRole': self.target_role,
            'patientId': self.patient_id,
            'doctorId': self.doctor_id,
            'appointmentId': self.appointment_id,
            'createdAt': self.created_at,
        }


class AuditLog(Base):
    __tablename__ = 'audit_logs'

    id = Column(String(64), primary_key=True)
    actor_user_id = Column(String(64), nullable=True)
    actor_role = Column(String(32), nullable=False, default='system')
    action = Column(String(120), nullable=False)
    target_type = Column(String(64), nullable=False, default='system')
    target_id = Column(String(64), nullable=True)
    details = Column(Text, nullable=False, default='')
    created_at = Column(String(40), nullable=False, default=lambda: datetime.now(timezone.utc).isoformat())

    def to_dict(self):
        return {
            'id': self.id,
            'actorUserId': self.actor_user_id,
            'actorRole': self.actor_role,
            'action': self.action,
            'targetType': self.target_type,
            'targetId': self.target_id,
            'details': self.details,
            'createdAt': self.created_at,
        }


class GeneratedReport(Base):
    __tablename__ = 'generated_reports'

    id = Column(String(64), primary_key=True)
    report_type = Column(String(32), nullable=False)
    title = Column(String(200), nullable=False)
    reporting_period = Column(String(120), nullable=False)
    filter_entity = Column(String(100), nullable=False, default='All')
    generated_at = Column(String(40), nullable=False)
    ai_mode = Column(String(40), nullable=False, default='rule_based_fallback')
    generated_by = Column(String(120), nullable=False, default='admin')
    summary_json = Column(Text, nullable=False, default='{}')
    report_json = Column(Text, nullable=False, default='{}')

    def to_dict(self, include_full=False):
        try:
            summary = json.loads(self.summary_json or '{}')
        except Exception:
            summary = {}
        data = {
            'id': self.id,
            'reportType': self.report_type,
            'title': self.title,
            'reportingPeriod': self.reporting_period,
            'filterEntity': self.filter_entity,
            'generatedAt': self.generated_at,
            'aiMode': self.ai_mode,
            'generatedBy': self.generated_by,
            'summary': summary,
        }
        if include_full:
            try:
                data['report'] = json.loads(self.report_json or '{}')
            except Exception:
                data['report'] = {}
        return data


class EmailLog(Base):
    __tablename__ = 'email_logs'

    id = Column(String(64), primary_key=True)
    appointment_id = Column(String(64), nullable=True)
    patient_id = Column(String(64), nullable=True)
    recipient_email = Column(String(160), nullable=False)
    email_type = Column(String(64), nullable=False)
    subject = Column(String(240), nullable=False)
    scheduled_for = Column(String(64), nullable=False, default='')
    attempt_time = Column(String(40), nullable=False)
    delivery_status = Column(String(32), nullable=False, default='PENDING')  # PENDING | SENT | FAILED | NOT_SENT_DEV_MODE
    failure_reason = Column(Text, nullable=True)
    retry_count = Column(Integer, nullable=False, default=0)
    is_permanent_failure = Column(Boolean, nullable=False, default=False)
    dedup_key = Column(String(200), nullable=False, unique=True)
    payload_json = Column(Text, nullable=False, default='{}')

    def to_dict(self):
        try:
            meta = json.loads(self.payload_json or '{}')
        except Exception:
            meta = {}
        return {
            'id': self.id,
            'appointmentId': self.appointment_id,
            'patientId': self.patient_id,
            'patientName': meta.get('patientName', ''),
            'recipientEmail': self.recipient_email,
            'emailType': self.email_type,
            'subject': self.subject,
            'scheduledFor': self.scheduled_for,
            'attemptTime': self.attempt_time,
            'deliveryStatus': self.delivery_status,
            'failureReason': self.failure_reason or '',
            'retryCount': self.retry_count,
            'isPermanentFailure': bool(self.is_permanent_failure),
            'dedupKey': self.dedup_key,
        }


class ScheduleChangeRequest(Base):
    __tablename__ = 'schedule_requests'

    id = Column(String(64), primary_key=True)
    doctor_id = Column(String(64), ForeignKey('doctors.id'), nullable=False)
    request_type = Column(String(48), nullable=False)  # UNAVAILABLE_DAY | AVAILABILITY_TOGGLE | SHIFT_CHANGE | WORKING_DAYS_CHANGE
    requested_date = Column(String(20), nullable=False, default='')
    requested_working_days_json = Column(Text, nullable=True)
    requested_shift_start = Column(String(10), nullable=True)
    requested_shift_end = Column(String(10), nullable=True)
    requested_available = Column(Boolean, nullable=True)
    reason = Column(Text, nullable=False, default='')
    status = Column(String(24), nullable=False, default='Pending')  # Pending | Approved | Rejected
    admin_note = Column(Text, nullable=False, default='')
    reviewed_by = Column(String(120), nullable=True)
    created_at = Column(String(40), nullable=False, default=lambda: datetime.now(timezone.utc).isoformat())
    reviewed_at = Column(String(40), nullable=True)

    def to_dict(self):
        try:
            days = json.loads(self.requested_working_days_json) if self.requested_working_days_json else None
        except Exception:
            days = None
        return {
            'id': self.id,
            'doctorId': self.doctor_id,
            'requestType': self.request_type,
            'requestedDate': self.requested_date or '',
            'requestedWorkingDays': days,
            'requestedShiftStart': self.requested_shift_start or '',
            'requestedShiftEnd': self.requested_shift_end or '',
            'requestedAvailable': self.requested_available,
            'reason': self.reason,
            'status': self.status,
            'adminNote': self.admin_note or '',
            'reviewedBy': self.reviewed_by or '',
            'createdAt': self.created_at,
            'reviewedAt': self.reviewed_at or '',
        }
