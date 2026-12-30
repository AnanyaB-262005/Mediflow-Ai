import json
from sqlalchemy import inspect, text
from werkzeug.security import generate_password_hash

from config import Config
from database import Base, SessionLocal, engine
from models import (
    Appointment,
    AuditLog,
    ClinicSettings,
    CsvIngestionLog,
    Department,
    Doctor,
    Notification,
    Patient,
    User,
)
from utils_date import add_days_ist, get_ist_today

DEPARTMENTS = [
    'General Medicine',
    'Outpatient Cardiology',
    'Orthopedics',
    'Pediatrics',
    'Dermatology',
    'ENT & Audiology',
    'Ophthalmology',
]

SEED_DEPARTMENTS = [
    ('DEPT-1', 'General Medicine', 'Primary outpatient consultations, wellness check-ins, and walk-in scheduling', 'Suites 102–104'),
    ('DEPT-2', 'Outpatient Cardiology', 'Non-invasive outpatient heart & vascular administrative desk', 'Suite 204'),
    ('DEPT-3', 'Orthopedics', 'Musculoskeletal consultation and mobility follow-up desk', 'Suite 301'),
    ('DEPT-4', 'Pediatrics', 'Pediatric outpatient scheduling and immunization check-in desk', 'Suite 108'),
    ('DEPT-5', 'Dermatology', 'Outpatient skin clinic and procedural slot desk', 'Suite 210'),
    ('DEPT-6', 'ENT & Audiology', 'Ear, nose, throat, and audiology outpatient desk', 'Suite 215'),
    ('DEPT-7', 'Ophthalmology', 'Vision care and eye check-up scheduling desk', 'Suite 305'),
]

STANDARD_TIME_SLOTS = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00',
    '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
]

CLINIC_POLICY_FAQS = [
    {
        'id': 'faq-timings',
        'title': 'Clinic Operating Hours & Shift Windows (IST)',
        'category': 'Timings',
        'answer': (
            'MediFlow AI Outpatient Center (Indiranagar, Bengaluru) operates Monday through Friday from 09:00 AM to 05:30 PM IST, '
            'and Saturday from 09:00 AM to 02:00 PM IST. Front-desk check-in opens at 08:30 AM IST. Midday administrative buffer runs 12:30 PM – 02:00 PM IST.'
        ),
    },
    {
        'id': 'faq-booking',
        'title': 'Standard Appointment Booking Workflow',
        'category': 'Booking',
        'answer': (
            'Appointments are booked in 30-minute operational slots: '
            '(1) Select Department & Available Doctor, (2) Choose Date & Open Slot with live double-booking prevention, '
            '(3) Add administrative visit reason, and (4) Review & Confirm. Past dates and elapsed IST time slots cannot be booked.'
        ),
    },
    {
        'id': 'faq-cancellation',
        'title': 'Cancellation & Rescheduling Policy',
        'category': 'Policy',
        'answer': (
            'Patients may reschedule or cancel appointments up to 12 hours prior to the scheduled IST slot. '
            'Cancelled slots reopen immediately for other patients. Arrivals more than 20 minutes late without prior notice are marked Missed.'
        ),
    },
    {
        'id': 'faq-departments',
        'title': 'Available Outpatient Departments',
        'category': 'Departments',
        'answer': (
            'Active scheduling desks in Bengaluru include: General Medicine (Suites 102–104), Outpatient Cardiology (Suite 204), '
            'Pediatrics (Suite 108), Orthopedics (Suite 301), Dermatology (Suite 210), ENT & Audiology (Suite 215), '
            'and Ophthalmology (Suite 305).'
        ),
    },
    {
        'id': 'faq-noshow',
        'title': 'In-App Reminder & Attendance Intelligence SOP',
        'category': 'Operations',
        'answer': (
            'For appointments booked more than 7 days in advance or scheduled in late-afternoon slots (03:30 PM – 05:30 PM IST), '
            'clinic coordinators dispatch in-app reminders prior to the visit.'
        ),
    },
]

SEED_DOCTORS = [
    {
        'id': 'DOC-101', 'name': 'Dr. Ananya Rao', 'department': 'General Medicine',
        'specialization': 'Primary Care & Intake Operations', 'room': 'Suite 102',
        'phone': '+91 80 4123 8901', 'email': 'ananya.rao@mediflowai.in',
        'working_days': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 'shift_start': '09:00', 'shift_end': '17:00',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 12,
        'photo': 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 14, 'is_demo': True,
    },
    {
        'id': 'DOC-102', 'name': 'Dr. Vikram Reddy', 'department': 'Outpatient Cardiology',
        'specialization': 'Outpatient Heart & Vascular Desk', 'room': 'Suite 204',
        'phone': '+91 80 4123 8902', 'email': 'vikram.reddy@mediflowai.in',
        'working_days': ['Mon', 'Tue', 'Thu', 'Fri'], 'shift_start': '09:00', 'shift_end': '16:30',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 15,
        'photo': 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 12, 'is_demo': True,
    },
    {
        'id': 'DOC-103', 'name': 'Dr. Meera Nair', 'department': 'Pediatrics',
        'specialization': 'Pediatric Scheduling Lead', 'room': 'Suite 108',
        'phone': '+91 80 4123 8903', 'email': 'meera.nair@mediflowai.in',
        'working_days': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], 'shift_start': '09:00', 'shift_end': '17:00',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 9,
        'photo': 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 14, 'is_demo': True,
    },
    {
        'id': 'DOC-104', 'name': 'Dr. Karthik Shetty', 'department': 'Orthopedics',
        'specialization': 'Musculoskeletal Outpatient Desk', 'room': 'Suite 301',
        'phone': '+91 80 4123 8904', 'email': 'karthik.shetty@mediflowai.in',
        'working_days': ['Mon', 'Wed', 'Thu', 'Fri'], 'shift_start': '09:30', 'shift_end': '17:00',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 11,
        'photo': 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 12, 'is_demo': True,
    },
    {
        'id': 'DOC-105', 'name': 'Dr. Priyanka Sharma', 'department': 'Dermatology',
        'specialization': 'Outpatient Skin Clinic', 'room': 'Suite 210',
        'phone': '+91 80 4123 8905', 'email': 'priyanka.sharma@mediflowai.in',
        'working_days': ['Tue', 'Wed', 'Thu', 'Fri'], 'shift_start': '09:00', 'shift_end': '16:00',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 8,
        'photo': 'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 11, 'is_demo': True,
    },
    {
        'id': 'DOC-106', 'name': 'Dr. Arjun Kulkarni', 'department': 'ENT & Audiology',
        'specialization': 'ENT Outpatient Operations', 'room': 'Suite 215',
        'phone': '+91 80 4123 8906', 'email': 'arjun.kulkarni@mediflowai.in',
        'working_days': ['Mon', 'Tue', 'Wed', 'Fri'], 'shift_start': '10:00', 'shift_end': '17:00',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 14,
        'photo': 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 12, 'is_demo': True,
    },
    {
        'id': 'DOC-107', 'name': 'Dr. Nandini Iyer', 'department': 'Ophthalmology',
        'specialization': 'Vision & Eye Care Scheduling', 'room': 'Suite 305',
        'phone': '+91 80 4123 8907', 'email': 'nandini.iyer@mediflowai.in',
        'working_days': ['Mon', 'Tue', 'Thu', 'Sat'], 'shift_start': '09:00', 'shift_end': '16:30',
        'slot_duration_minutes': 30, 'available': False, 'experience_years': 10,
        'photo': 'https://images.unsplash.com/photo-1527613426441-4da17471b66d?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 12, 'is_demo': True,
    },
    {
        'id': 'DOC-108', 'name': 'Dr. Siddharth Menon', 'department': 'General Medicine',
        'specialization': 'Same-Day & Walk-In Operations', 'room': 'Suite 104',
        'phone': '+91 80 4123 8908', 'email': 'siddharth.menon@mediflowai.in',
        'working_days': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], 'shift_start': '09:00', 'shift_end': '17:00',
        'slot_duration_minutes': 30, 'available': True, 'experience_years': 7,
        'photo': 'https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&w=300&q=80',
        'daily_capacity': 14, 'is_demo': True,
    },
]

SEED_PATIENTS = [
    {
        'id': 'PAT-2001', 'code': 'PT-2001', 'full_name': 'Ananya Sharma', 'dob': '1991-04-14', 'age': 35,
        'gender': 'Female', 'phone': '+91 98450 11234', 'email': 'ananya.sharma@example.in',
        'address': '412, 12th Main, Indiranagar, Bengaluru 560038',
        'emergency_contact_name': 'Raghav Sharma', 'emergency_contact_phone': '+91 98450 11235',
        'emergency_contact': 'Raghav Sharma • +91 98450 11235',
        'preferred_department': 'General Medicine',
        'admin_notes': '[Demo Data] Prefers morning IST slots before 10:30 AM.',
        'avatar': 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-08-12', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2002', 'code': 'PT-2002', 'full_name': 'Priya Reddy', 'dob': '1985-11-03', 'age': 41,
        'gender': 'Female', 'phone': '+91 98801 22345', 'email': 'priya.reddy@example.in',
        'address': '89, 4th Block, Koramangala, Bengaluru 560034',
        'emergency_contact_name': 'Suresh Reddy', 'emergency_contact_phone': '+91 98801 22346',
        'emergency_contact': 'Suresh Reddy • +91 98801 22346',
        'preferred_department': 'Outpatient Cardiology',
        'admin_notes': '[Demo Data] Requires ground-floor or elevator-adjacent suite.',
        'avatar': 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-05-20', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2003', 'code': 'PT-2003', 'full_name': 'Rahul Nair', 'dob': '1993-07-22', 'age': 33,
        'gender': 'Male', 'phone': '+91 99002 33456', 'email': 'rahul.nair@example.in',
        'address': '150, 3rd Block, Jayanagar, Bengaluru 560011',
        'emergency_contact_name': 'Lakshmi Nair', 'emergency_contact_phone': '+91 99002 33457',
        'emergency_contact': 'Lakshmi Nair • +91 99002 33457',
        'preferred_department': 'Dermatology',
        'admin_notes': '[Demo Data] Usually books afternoon IST slots after 02:30 PM.',
        'avatar': 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-10-04', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2004', 'code': 'PT-2004', 'full_name': 'Sneha Kulkarni', 'dob': '1968-01-29', 'age': 58,
        'gender': 'Female', 'phone': '+91 97410 44567', 'email': 'sneha.kulkarni@example.in',
        'address': '724, 8th Cross, Malleshwaram, Bengaluru 560003',
        'emergency_contact_name': 'Prakash Kulkarni', 'emergency_contact_phone': '+91 97410 44568',
        'emergency_contact': 'Prakash Kulkarni • +91 97410 44568',
        'preferred_department': 'Orthopedics',
        'admin_notes': '[Demo Data] Requests advance confirmation reminder 24h prior.',
        'avatar': 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-02-18', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2005', 'code': 'PT-2005', 'full_name': 'Arjun Rao', 'dob': '2016-09-09', 'age': 10,
        'gender': 'Male', 'phone': '+91 96111 55678', 'email': 'rao.family@example.in',
        'address': '29, ITPL Main Road, Whitefield, Bengaluru 560066',
        'emergency_contact_name': 'Deepa Rao (Parent)', 'emergency_contact_phone': '+91 96111 55678',
        'emergency_contact': 'Deepa Rao (Parent) • +91 96111 55678',
        'preferred_department': 'Pediatrics',
        'admin_notes': '[Demo Data] Guardian prefers after-school IST slots (03:30 PM – 05:00 PM).',
        'avatar': 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-07-01', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2006', 'code': 'PT-2006', 'full_name': 'Kavya Shetty', 'dob': '1988-12-17', 'age': 38,
        'gender': 'Female', 'phone': '+91 98455 66789', 'email': 'kavya.shetty@example.in',
        'address': '518, Sector 2, HSR Layout, Bengaluru 560102',
        'emergency_contact_name': 'Nikhil Shetty', 'emergency_contact_phone': '+91 98455 66790',
        'emergency_contact': 'Nikhil Shetty • +91 98455 66790',
        'preferred_department': 'ENT & Audiology',
        'admin_notes': '[Demo Data] Frequent commuter; prefers Tuesday or Friday morning slots.',
        'avatar': 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-09-14', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2007', 'code': 'PT-2007', 'full_name': 'Rohan Mehta', 'dob': '1990-06-05', 'age': 36,
        'gender': 'Male', 'phone': '+91 99800 77890', 'email': 'rohan.mehta@example.in',
        'address': '63, Sankey Road, Sadashivanagar, Bengaluru 560080',
        'emergency_contact_name': 'Neha Mehta', 'emergency_contact_phone': '+91 99800 77891',
        'emergency_contact': 'Neha Mehta • +91 99800 77891',
        'preferred_department': 'General Medicine',
        'admin_notes': '[Demo Data] Always arrives 15 minutes early for check-in.',
        'avatar': 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-11-02', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2008', 'code': 'PT-2008', 'full_name': 'Divya Iyer', 'dob': '1981-03-11', 'age': 45,
        'gender': 'Female', 'phone': '+91 98860 88901', 'email': 'divya.iyer@example.in',
        'address': '309, 5th Phase, JP Nagar, Bengaluru 560078',
        'emergency_contact_name': 'Karthikeyan Iyer', 'emergency_contact_phone': '+91 98860 88902',
        'emergency_contact': 'Karthikeyan Iyer • +91 98860 88902',
        'preferred_department': 'Ophthalmology',
        'admin_notes': '[Demo Data] History of late-afternoon rescheduling; send in-app reminder 24h prior.',
        'avatar': 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-04-28', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2009', 'code': 'PT-2009', 'full_name': 'Siddharth Verma', 'dob': '1997-08-25', 'age': 29,
        'gender': 'Male', 'phone': '+91 97390 99012', 'email': 'siddharth.verma@example.in',
        'address': '174, Neeladri Road, Electronic City, Bengaluru 560100',
        'emergency_contact_name': 'Aarti Verma', 'emergency_contact_phone': '+91 97390 99013',
        'emergency_contact': 'Aarti Verma • +91 97390 99013',
        'preferred_department': 'Dermatology',
        'admin_notes': '[Demo Data] Prefers in-app schedule updates.',
        'avatar': 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-01-19', 'is_active': True, 'is_demo': True,
    },
    {
        'id': 'PAT-2010', 'code': 'PT-2010', 'full_name': 'Meenakshi Sundaram', 'dob': '1970-10-02', 'age': 56,
        'gender': 'Female', 'phone': '+91 96320 10123', 'email': 'meenakshi.s@example.in',
        'address': '910, DVG Road, Basavanagudi, Bengaluru 560004',
        'emergency_contact_name': 'Subramanian S', 'emergency_contact_phone': '+91 96320 10124',
        'emergency_contact': 'Subramanian S • +91 96320 10124',
        'preferred_department': 'Outpatient Cardiology',
        'admin_notes': '[Demo Data] Prefers Dr. Vikram Reddy morning queue.',
        'avatar': 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
        'registered_at': '2026-03-11', 'is_active': True, 'is_demo': True,
    },
]


def _build_dynamic_appointments():
    today = get_ist_today()
    return [
        # Past days relative to dynamic IST today
        ('APT-4001', 'PAT-2001', 'DOC-101', 'General Medicine', add_days_ist(-14, today), '09:00', 'Completed', 'Annual Wellness Check-In', 5, True, 'In-App Notification', 'Checked in on time at Bengaluru front desk.'),
        ('APT-4002', 'PAT-2002', 'DOC-102', 'Outpatient Cardiology', add_days_ist(-13, today), '10:00', 'Completed', 'Routine Scheduled Follow-Up', 7, True, 'In-App Notification', 'Follow-up scheduling verified.'),
        ('APT-4003', 'PAT-2003', 'DOC-105', 'Dermatology', add_days_ist(-12, today), '15:30', 'Cancelled', 'Routine Scheduled Follow-Up', 14, True, 'In-App Notification', 'Patient cancelled 18 hours prior due to work conflict.'),
        ('APT-4004', 'PAT-2004', 'DOC-104', 'Orthopedics', add_days_ist(-10, today), '11:00', 'Completed', 'Referral Coordination Visit', 4, True, 'In-App Notification', 'Wheelchair escort arranged at entrance.'),
        ('APT-4005', 'PAT-2008', 'DOC-107', 'Ophthalmology', add_days_ist(-9, today), '16:00', 'Missed', 'Routine Scheduled Follow-Up', 19, False, 'In-App Notification', 'No arrival logged within 20-minute grace window.'),
        ('APT-4006', 'PAT-2005', 'DOC-103', 'Pediatrics', add_days_ist(-8, today), '15:30', 'Completed', 'Annual Wellness Check-In', 3, True, 'In-App Notification', 'Guardian checked in 10 mins early.'),
        ('APT-4007', 'PAT-2006', 'DOC-106', 'ENT & Audiology', add_days_ist(-7, today), '10:30', 'Completed', 'New Patient Intake & Consultation', 6, True, 'In-App Notification', 'Intake forms verified.'),
        ('APT-4008', 'PAT-2009', 'DOC-105', 'Dermatology', add_days_ist(-6, today), '16:30', 'Missed', 'Routine Scheduled Follow-Up', 21, False, 'In-App Notification', 'Long booking lead time without reminder confirmation.'),
        ('APT-4009', 'PAT-2007', 'DOC-101', 'General Medicine', add_days_ist(-5, today), '09:30', 'Completed', 'Administrative Documentation Review', 2, True, 'In-App Notification', 'Forms processed smoothly.'),
        ('APT-4010', 'PAT-2010', 'DOC-102', 'Outpatient Cardiology', add_days_ist(-4, today), '09:00', 'Completed', 'Routine Scheduled Follow-Up', 8, True, 'In-App Notification', 'Parking pass issued at reception.'),
        ('APT-4011', 'PAT-2003', 'DOC-108', 'General Medicine', add_days_ist(-3, today), '14:00', 'Completed', 'Walk-In Urgent Scheduling Slot', 0, True, 'In-App Notification', 'Same-day walk-in allocation.'),
        ('APT-4012', 'PAT-2008', 'DOC-106', 'ENT & Audiology', add_days_ist(-2, today), '16:00', 'Cancelled', 'Referral Coordination Visit', 12, True, 'In-App Notification', 'Reschedule requested.'),
        ('APT-4013', 'PAT-2001', 'DOC-101', 'General Medicine', add_days_ist(-1, today), '09:30', 'Completed', 'Routine Scheduled Follow-Up', 4, True, 'In-App Notification', 'Completed on schedule.'),
        ('APT-4014', 'PAT-2004', 'DOC-104', 'Orthopedics', add_days_ist(-1, today), '11:30', 'Completed', 'Routine Scheduled Follow-Up', 5, True, 'In-App Notification', 'Follow-up scheduled.'),
        ('APT-4015', 'PAT-2009', 'DOC-105', 'Dermatology', add_days_ist(-1, today), '15:00', 'Cancelled', 'Routine Scheduled Follow-Up', 10, True, 'In-App Notification', 'Cancelled via patient portal.'),
        # Dynamic Today (IST)
        ('APT-4016', 'PAT-2001', 'DOC-101', 'General Medicine', today, '09:00', 'Completed', 'Annual Wellness Check-In', 3, True, 'In-App Notification', 'Checked out at 09:28 IST.'),
        ('APT-4017', 'PAT-2007', 'DOC-101', 'General Medicine', today, '10:00', 'Completed', 'Routine Scheduled Follow-Up', 2, True, 'In-App Notification', 'Checked in at Indiranagar desk.'),
        ('APT-4018', 'PAT-2002', 'DOC-102', 'Outpatient Cardiology', today, '10:30', 'Confirmed', 'Routine Scheduled Follow-Up', 6, True, 'In-App Notification', 'Confirmed via portal.'),
        ('APT-4019', 'PAT-2004', 'DOC-104', 'Orthopedics', today, '11:00', 'Booked', 'Referral Coordination Visit', 9, True, 'In-App Notification', 'Suite 301 reception notified.'),
        ('APT-4020', 'PAT-2005', 'DOC-103', 'Pediatrics', today, '14:00', 'Confirmed', 'Annual Wellness Check-In', 4, True, 'In-App Notification', 'Guardian check-in verified.'),
        ('APT-4021', 'PAT-2003', 'DOC-105', 'Dermatology', today, '15:00', 'Pending', 'Routine Scheduled Follow-Up', 16, False, 'In-App Notification', 'Awaiting arrival confirmation.'),
        ('APT-4022', 'PAT-2006', 'DOC-106', 'ENT & Audiology', today, '15:30', 'Booked', 'Administrative Documentation Review', 5, True, 'In-App Notification', 'Afternoon slot confirmed.'),
        ('APT-4023', 'PAT-2008', 'DOC-108', 'General Medicine', today, '16:00', 'Cancelled', 'Walk-In Urgent Scheduling Slot', 1, True, 'In-App Notification', 'Cancelled by patient.'),
        ('APT-4024', 'PAT-2010', 'DOC-102', 'Outpatient Cardiology', today, '16:30', 'Confirmed', 'Routine Scheduled Follow-Up', 3, True, 'In-App Notification', 'Afternoon queue verified.'),
        # Upcoming Days (IST)
        ('APT-4025', 'PAT-2008', 'DOC-106', 'ENT & Audiology', add_days_ist(1, today), '16:30', 'Booked', 'Referral Coordination Visit', 22, False, 'In-App Notification', 'Long lead time + late afternoon slot.'),
        ('APT-4026', 'PAT-2009', 'DOC-105', 'Dermatology', add_days_ist(1, today), '15:30', 'Pending', 'Routine Scheduled Follow-Up', 18, False, 'In-App Notification', 'Previous missed slot on record; reminder recommended.'),
        ('APT-4027', 'PAT-2001', 'DOC-101', 'General Medicine', add_days_ist(1, today), '09:30', 'Confirmed', 'Administrative Documentation Review', 2, True, 'In-App Notification', 'High attendance reliability.'),
        ('APT-4028', 'PAT-2003', 'DOC-105', 'Dermatology', add_days_ist(2, today), '16:00', 'Booked', 'New Patient Intake & Consultation', 15, False, 'In-App Notification', 'Pending 24h in-app reminder.'),
        ('APT-4029', 'PAT-2002', 'DOC-102', 'Outpatient Cardiology', add_days_ist(2, today), '10:00', 'Confirmed', 'Routine Scheduled Follow-Up', 4, True, 'In-App Notification', 'Morning slot confirmed.'),
        ('APT-4030', 'PAT-2005', 'DOC-103', 'Pediatrics', add_days_ist(3, today), '15:30', 'Confirmed', 'Annual Wellness Check-In', 5, True, 'In-App Notification', 'After-school slot.'),
        ('APT-4031', 'PAT-2004', 'DOC-104', 'Orthopedics', add_days_ist(3, today), '11:00', 'Booked', 'Routine Scheduled Follow-Up', 11, False, 'In-App Notification', 'Confirmation check scheduled.'),
        ('APT-4032', 'PAT-2007', 'DOC-108', 'General Medicine', add_days_ist(4, today), '09:00', 'Confirmed', 'Routine Scheduled Follow-Up', 3, True, 'In-App Notification', 'Confirmed early morning.'),
        ('APT-4033', 'PAT-2010', 'DOC-102', 'Outpatient Cardiology', add_days_ist(5, today), '09:30', 'Confirmed', 'Referral Coordination Visit', 6, True, 'In-App Notification', 'Suite 204 booking.'),
        ('APT-4034', 'PAT-2006', 'DOC-106', 'ENT & Audiology', add_days_ist(5, today), '11:30', 'Booked', 'Routine Scheduled Follow-Up', 9, True, 'In-App Notification', 'Standard morning slot.'),
        ('APT-4035', 'PAT-2001', 'DOC-103', 'Pediatrics', add_days_ist(6, today), '11:00', 'Confirmed', 'Routine Scheduled Follow-Up', 6, True, 'In-App Notification', 'Upcoming follow-up.'),
    ]


def _safe_migrate_schema():
    """Add new columns safely if upgrading an existing SQLite database without losing data."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    alter_statements = []

    if 'patients' in existing_tables:
        cols = {c['name'] for c in inspector.get_columns('patients')}
        if 'is_active' not in cols:
            alter_statements.append('ALTER TABLE patients ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1')
        if 'is_demo' not in cols:
            alter_statements.append('ALTER TABLE patients ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT 0')

    if 'doctors' in existing_tables:
        cols = {c['name'] for c in inspector.get_columns('doctors')}
        if 'slot_duration_minutes' not in cols:
            alter_statements.append('ALTER TABLE doctors ADD COLUMN slot_duration_minutes INTEGER NOT NULL DEFAULT 30')
        if 'is_demo' not in cols:
            alter_statements.append('ALTER TABLE doctors ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT 0')

    if 'notifications' in existing_tables:
        cols = {c['name'] for c in inspector.get_columns('notifications')}
        if 'target_role' not in cols:
            alter_statements.append("ALTER TABLE notifications ADD COLUMN target_role VARCHAR(32) NOT NULL DEFAULT 'admin'")
        if 'patient_id' not in cols:
            alter_statements.append('ALTER TABLE notifications ADD COLUMN patient_id VARCHAR(64)')
        if 'doctor_id' not in cols:
            alter_statements.append('ALTER TABLE notifications ADD COLUMN doctor_id VARCHAR(64)')
        if 'appointment_id' not in cols:
            alter_statements.append('ALTER TABLE notifications ADD COLUMN appointment_id VARCHAR(64)')

    if 'users' in existing_tables:
        cols = {c['name'] for c in inspector.get_columns('users')}
        if 'doctor_id' not in cols:
            alter_statements.append('ALTER TABLE users ADD COLUMN doctor_id VARCHAR(64)')

    if 'appointments' in existing_tables:
        cols = {c['name'] for c in inspector.get_columns('appointments')}
        if 'last_reminder_sent_at' not in cols:
            alter_statements.append('ALTER TABLE appointments ADD COLUMN last_reminder_sent_at VARCHAR(40)')

    if alter_statements:
        with engine.begin() as conn:
            for stmt in alter_statements:
                conn.execute(text(stmt))


def init_db(reset=False):
    if reset:
        Base.metadata.drop_all(bind=engine)
    else:
        _safe_migrate_schema()

    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        # Ensure clinic settings singleton exists
        if db.query(ClinicSettings).count() == 0:
            db.add(ClinicSettings(id='default'))

        # Ensure departments exist
        if db.query(Department).count() == 0:
            for did, name, desc, suite in SEED_DEPARTMENTS:
                db.add(Department(id=did, name=name, description=desc, suite_range=suite, is_active=True))

        # Seed demo patients, doctors, appointments ONLY when empty (never overwrite user records)
        if db.query(Patient).count() == 0:
            for p in SEED_PATIENTS:
                db.add(Patient(**p))

            for d in SEED_DOCTORS:
                doc_data = {k: v for k, v in d.items() if k != 'working_days'}
                doc_data['working_days_json'] = json.dumps(d['working_days'])
                db.add(Doctor(**doc_data))

            db.flush()

            for row in _build_dynamic_appointments():
                db.add(Appointment(
                    id=row[0], patient_id=row[1], doctor_id=row[2], department=row[3],
                    date=row[4], time=row[5], status=row[6], visit_reason=row[7],
                    lead_time_days=row[8], reminder_sent=row[9],
                    reminder_preference=row[10], notes=row[11],
                ))

            today = get_ist_today()
            db.add(CsvIngestionLog(
                id='csv-seed-1',
                file_name='bengaluru_outpatient_demo_sync.csv',
                timestamp=f'{add_days_ist(-1, today)} 18:10',
                total_rows=18,
                validated_rows=16,
                duplicates_removed=2,
                invalid_rows=0,
                normalized_fields=16,
                status='Aggregated & Synced',
            ))

            db.add_all([
                Notification(
                    id='notif-1',
                    title='High No-Show Risk Flagged',
                    detail='Upcoming late-afternoon slots tomorrow have no in-app reminder dispatched yet.',
                    time_label='10m ago', unread=True, type='warning', target_role='admin',
                ),
                Notification(
                    id='notif-2',
                    title='Morning Check-Ins On Schedule',
                    detail='General Medicine & Outpatient Cardiology morning slots in Bengaluru are running on time.',
                    time_label='45m ago', unread=True, type='success', target_role='admin',
                ),
                Notification(
                    id='notif-3',
                    title='Upcoming Appointment Confirmed',
                    detail='Your follow-up with Dr. Ananya Rao (General Medicine, Suite 102) is scheduled at 09:30 AM IST tomorrow.',
                    time_label='1h ago', unread=True, type='info', target_role='patient', patient_id='PAT-2001', appointment_id='APT-4027',
                ),
                Notification(
                    id='notif-4',
                    title='Clinic Operational Notice',
                    detail='MediFlow AI Bengaluru Center is open Mon–Fri 09:00 AM – 05:30 PM IST. Please arrive 10 minutes early.',
                    time_label='2h ago', unread=False, type='info', target_role='all',
                ),
            ])

        # Ensure demo admin account exists
        if not db.query(User).filter(User.email == Config.DEMO_ADMIN_EMAIL).first():
            db.add(User(
                id='USR-ADMIN-1',
                email=Config.DEMO_ADMIN_EMAIL,
                password_hash=generate_password_hash(Config.DEMO_ADMIN_PASSWORD),
                role='admin',
                full_name='Clinic Operations Admin',
                patient_id=None,
                is_active=True,
            ))

        # Ensure demo patient user account exists for Ananya Sharma (PAT-2001) & Priya Reddy (PAT-2002)
        demo_patient_accounts = [
            ('USR-PAT-2001', 'ananya.sharma@example.in', 'Ananya Sharma', 'PAT-2001'),
            ('USR-PAT-2002', 'priya.reddy@example.in', 'Priya Reddy', 'PAT-2002'),
        ]
        for uid, email, fname, pid in demo_patient_accounts:
            if db.query(Patient).filter(Patient.id == pid).first() and not db.query(User).filter(User.email == email).first():
                db.add(User(
                    id=uid,
                    email=email,
                    password_hash=generate_password_hash(Config.DEMO_PATIENT_PASSWORD),
                    role='patient',
                    full_name=fname,
                    patient_id=pid,
                    is_active=True,
                ))

        if db.query(AuditLog).count() == 0:
            db.add(AuditLog(
                id='AUD-INIT-1',
                actor_user_id='system',
                actor_role='system',
                action='SYSTEM_INITIALIZED',
                target_type='database',
                target_id='default',
                details='Initialized MediFlow AI SQLite database with Indian Bengaluru demonstration cohort.',
            ))

        db.commit()
    finally:
        db.close()
