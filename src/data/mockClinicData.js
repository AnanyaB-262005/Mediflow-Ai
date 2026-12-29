import { addDaysToDate, getClinicTodayIST } from '../utils/clinicHelpers';

export const CLINIC_BANNER_IMAGE =
  'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1400&q=80';

export const DEPARTMENTS = [
  'General Medicine',
  'Outpatient Cardiology',
  'Orthopedics',
  'Pediatrics',
  'Dermatology',
  'ENT & Audiology',
  'Ophthalmology',
];

export const VISIT_REASONS = [
  'New Patient Intake & Consultation',
  'Routine Scheduled Follow-Up',
  'Annual Wellness Check-In',
  'Referral Coordination Visit',
  'Administrative Documentation Review',
  'Walk-In Urgent Scheduling Slot',
];

export const STANDARD_TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
];

export const PATIENT_AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80',
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'notif-1',
    title: 'High No-Show Risk Flagged',
    detail: 'Upcoming late-afternoon slots tomorrow have no in-app reminder dispatched yet.',
    time: '10m ago',
    unread: true,
    type: 'warning',
  },
  {
    id: 'notif-2',
    title: 'Morning Check-Ins On Schedule',
    detail: 'General Medicine and Outpatient Cardiology morning slots in Bengaluru are running on time.',
    time: '45m ago',
    unread: true,
    type: 'success',
  },
];

export const INITIAL_DOCTORS = [
  {
    id: 'DOC-101',
    name: 'Dr. Ananya Rao',
    department: 'General Medicine',
    specialization: 'Primary Care & Intake Operations',
    room: 'Suite 102',
    phone: '+91 80 4123 8901',
    email: 'ananya.rao@mediflowai.in',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    shiftStart: '09:00',
    shiftEnd: '17:00',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 12,
    photo: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 14,
    isDemo: true,
  },
  {
    id: 'DOC-102',
    name: 'Dr. Vikram Reddy',
    department: 'Outpatient Cardiology',
    specialization: 'Outpatient Heart & Vascular Desk',
    room: 'Suite 204',
    phone: '+91 80 4123 8902',
    email: 'vikram.reddy@mediflowai.in',
    workingDays: ['Mon', 'Tue', 'Thu', 'Fri'],
    shiftStart: '09:00',
    shiftEnd: '16:30',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 15,
    photo: 'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 12,
    isDemo: true,
  },
  {
    id: 'DOC-103',
    name: 'Dr. Meera Nair',
    department: 'Pediatrics',
    specialization: 'Pediatric Scheduling Lead',
    room: 'Suite 108',
    phone: '+91 80 4123 8903',
    email: 'meera.nair@mediflowai.in',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    shiftStart: '09:00',
    shiftEnd: '17:00',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 9,
    photo: 'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 14,
    isDemo: true,
  },
  {
    id: 'DOC-104',
    name: 'Dr. Karthik Shetty',
    department: 'Orthopedics',
    specialization: 'Musculoskeletal Outpatient Desk',
    room: 'Suite 301',
    phone: '+91 80 4123 8904',
    email: 'karthik.shetty@mediflowai.in',
    workingDays: ['Mon', 'Wed', 'Thu', 'Fri'],
    shiftStart: '09:30',
    shiftEnd: '17:00',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 11,
    photo: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 12,
    isDemo: true,
  },
  {
    id: 'DOC-105',
    name: 'Dr. Priyanka Sharma',
    department: 'Dermatology',
    specialization: 'Outpatient Skin Clinic',
    room: 'Suite 210',
    phone: '+91 80 4123 8905',
    email: 'priyanka.sharma@mediflowai.in',
    workingDays: ['Tue', 'Wed', 'Thu', 'Fri'],
    shiftStart: '09:00',
    shiftEnd: '16:00',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 8,
    photo: 'https://images.unsplash.com/photo-1651008376811-b90baee60c1f?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 11,
    isDemo: true,
  },
  {
    id: 'DOC-106',
    name: 'Dr. Arjun Kulkarni',
    department: 'ENT & Audiology',
    specialization: 'ENT Outpatient Operations',
    room: 'Suite 215',
    phone: '+91 80 4123 8906',
    email: 'arjun.kulkarni@mediflowai.in',
    workingDays: ['Mon', 'Tue', 'Wed', 'Fri'],
    shiftStart: '10:00',
    shiftEnd: '17:00',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 14,
    photo: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 12,
    isDemo: true,
  },
  {
    id: 'DOC-107',
    name: 'Dr. Nandini Iyer',
    department: 'Ophthalmology',
    specialization: 'Vision & Eye Care Scheduling',
    room: 'Suite 305',
    phone: '+91 80 4123 8907',
    email: 'nandini.iyer@mediflowai.in',
    workingDays: ['Mon', 'Tue', 'Thu', 'Sat'],
    shiftStart: '09:00',
    shiftEnd: '16:30',
    slotDurationMinutes: 30,
    available: false,
    experienceYears: 10,
    photo: 'https://images.unsplash.com/photo-1527613426441-4da17471b66d?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 12,
    isDemo: true,
  },
  {
    id: 'DOC-108',
    name: 'Dr. Siddharth Menon',
    department: 'General Medicine',
    specialization: 'Same-Day & Walk-In Operations',
    room: 'Suite 104',
    phone: '+91 80 4123 8908',
    email: 'siddharth.menon@mediflowai.in',
    workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    shiftStart: '09:00',
    shiftEnd: '17:00',
    slotDurationMinutes: 30,
    available: true,
    experienceYears: 7,
    photo: 'https://images.unsplash.com/photo-1582750433449-648ed127bb54?auto=format&fit=crop&w=300&q=80',
    dailyCapacity: 14,
    isDemo: true,
  },
];

export const INITIAL_PATIENTS = [
  {
    id: 'PAT-2001',
    code: 'PT-2001',
    fullName: 'Ananya Sharma',
    dob: '1991-04-14',
    age: 35,
    gender: 'Female',
    phone: '+91 98450 11234',
    email: 'ananya.sharma@example.in',
    address: '412, 12th Main, Indiranagar, Bengaluru 560038',
    emergencyContactName: 'Raghav Sharma',
    emergencyContactPhone: '+91 98450 11235',
    emergencyContact: 'Raghav Sharma • +91 98450 11235',
    preferredDepartment: 'General Medicine',
    adminNotes: '[Demo Data] Prefers morning IST slots before 10:30 AM.',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80',
    registeredAt: '2026-08-12',
    isActive: true,
    isDemo: true,
  },
  {
    id: 'PAT-2002',
    code: 'PT-2002',
    fullName: 'Priya Reddy',
    dob: '1985-11-03',
    age: 41,
    gender: 'Female',
    phone: '+91 98801 22345',
    email: 'priya.reddy@example.in',
    address: '89, 4th Block, Koramangala, Bengaluru 560034',
    emergencyContactName: 'Suresh Reddy',
    emergencyContactPhone: '+91 98801 22346',
    emergencyContact: 'Suresh Reddy • +91 98801 22346',
    preferredDepartment: 'Outpatient Cardiology',
    adminNotes: '[Demo Data] Requires ground-floor or elevator-adjacent suite.',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
    registeredAt: '2026-05-20',
    isActive: true,
    isDemo: true,
  },
  {
    id: 'PAT-2003',
    code: 'PT-2003',
    fullName: 'Rahul Nair',
    dob: '1993-07-22',
    age: 33,
    gender: 'Male',
    phone: '+91 99002 33456',
    email: 'rahul.nair@example.in',
    address: '150, 3rd Block, Jayanagar, Bengaluru 560011',
    emergencyContactName: 'Lakshmi Nair',
    emergencyContactPhone: '+91 99002 33457',
    emergencyContact: 'Lakshmi Nair • +91 99002 33457',
    preferredDepartment: 'Dermatology',
    adminNotes: '[Demo Data] Usually books afternoon IST slots after 02:30 PM.',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
    registeredAt: '2026-10-04',
    isActive: true,
    isDemo: true,
  },
];

export function buildInitialAppointmentsFallback() {
  const today = getClinicTodayIST();
  return [
    {
      id: 'APT-4016',
      patientId: 'PAT-2001',
      doctorId: 'DOC-101',
      department: 'General Medicine',
      date: today,
      time: '09:00',
      status: 'Completed',
      visitReason: 'Annual Wellness Check-In',
      leadTimeDays: 3,
      reminderSent: true,
      reminderPreference: 'In-App Notification',
      notes: 'Checked out at 09:28 IST.',
    },
    {
      id: 'APT-4027',
      patientId: 'PAT-2001',
      doctorId: 'DOC-101',
      department: 'General Medicine',
      date: addDaysToDate(today, 1),
      time: '09:30',
      status: 'Confirmed',
      visitReason: 'Routine Scheduled Follow-Up',
      leadTimeDays: 2,
      reminderSent: true,
      reminderPreference: 'In-App Notification',
      notes: 'Tomorrow morning follow-up.',
    },
  ];
}

export const INITIAL_APPOINTMENTS = buildInitialAppointmentsFallback();

export const ML_MODEL_METRICS = [
  {
    name: 'Random Forest',
    accuracy: 89.4,
    precision: 87.8,
    recall: 85.2,
    f1: 86.5,
    rocAuc: 0.92,
    recommended: true,
    notes: 'Illustrative sample benchmark — non-clinical scheduling features only.',
  },
  {
    name: 'Logistic Regression',
    accuracy: 84.1,
    precision: 82.0,
    recall: 79.4,
    f1: 80.7,
    rocAuc: 0.87,
    recommended: false,
    notes: 'Illustrative interpretable baseline for lead-time & reminder weightings.',
  },
  {
    name: 'Decision Tree',
    accuracy: 82.7,
    precision: 80.1,
    recall: 78.6,
    f1: 79.3,
    rocAuc: 0.84,
    recommended: false,
    notes: 'Illustrative rule-based segmentation on time-of-day and prior attendance.',
  },
  {
    name: 'K-Nearest Neighbors (KNN)',
    accuracy: 80.5,
    precision: 77.9,
    recall: 75.8,
    f1: 76.8,
    rocAuc: 0.81,
    recommended: false,
    notes: 'Illustrative cohort similarity baseline on operational slot logs.',
  },
];

export const CLUSTERING_DATA = [
  {
    id: 'cluster-morning',
    name: 'Peak Morning Rush',
    timeWindow: '09:00 AM – 11:30 AM IST',
    appointmentCount: 156,
    sharePct: 44,
    noShowRate: 5.2,
    avgLeadDays: 4.1,
    color: '#0D9488',
    description: 'High-punctuality morning consultation block with 94.8% fulfillment.',
    points: [
      { x: 9.0, y: 5, z: 32, cluster: 'Peak Morning Rush' },
      { x: 9.5, y: 4, z: 38, cluster: 'Peak Morning Rush' },
      { x: 10.0, y: 6, z: 35, cluster: 'Peak Morning Rush' },
      { x: 10.5, y: 5, z: 29, cluster: 'Peak Morning Rush' },
    ],
  },
  {
    id: 'cluster-afternoon',
    name: 'High-Cancellation Late Afternoon',
    timeWindow: '03:30 PM – 05:30 PM IST',
    appointmentCount: 110,
    sharePct: 31,
    noShowRate: 18.6,
    avgLeadDays: 14.8,
    color: '#EF4444',
    description: 'Longer lead times paired with late-afternoon Bengaluru traffic drive elevated cancellations.',
    points: [
      { x: 15.5, y: 16, z: 26, cluster: 'High-Cancellation Late Afternoon' },
      { x: 16.0, y: 19, z: 30, cluster: 'High-Cancellation Late Afternoon' },
      { x: 16.5, y: 21, z: 28, cluster: 'High-Cancellation Late Afternoon' },
    ],
  },
  {
    id: 'cluster-walkin',
    name: 'Short-Lead Walk-In Cluster',
    timeWindow: '12:00 PM – 03:00 PM IST',
    appointmentCount: 89,
    sharePct: 25,
    noShowRate: 3.4,
    avgLeadDays: 0.8,
    color: '#6366F1',
    description: 'Same-day & next-day bookings (0–1 day lead) exhibit the lowest missed-visit rate.',
    points: [
      { x: 12.0, y: 3, z: 18, cluster: 'Short-Lead Walk-In Cluster' },
      { x: 14.0, y: 4, z: 25, cluster: 'Short-Lead Walk-In Cluster' },
      { x: 14.5, y: 3, z: 21, cluster: 'Short-Lead Walk-In Cluster' },
    ],
  },
];

export const CLINIC_POLICY_FAQS = [
  {
    id: 'faq-timings',
    title: 'Clinic Operating Hours & Shift Windows (IST)',
    category: 'Timings',
    answer:
      'MediFlow AI Outpatient Center (Indiranagar, Bengaluru) operates Monday through Friday from 09:00 AM to 05:30 PM IST, and Saturday from 09:00 AM to 02:00 PM IST. Front-desk check-in opens at 08:30 AM IST.',
  },
  {
    id: 'faq-booking',
    title: 'Standard Appointment Booking Workflow',
    category: 'Booking',
    answer:
      'Appointments are booked in 30-minute operational slots: (1) Select Department & Available Doctor, (2) Choose a future date and open IST slot with live double-booking check, (3) Add administrative visit reason, and (4) Confirm booking.',
  },
  {
    id: 'faq-cancellation',
    title: 'Cancellation & Rescheduling Policy',
    category: 'Policy',
    answer:
      'Patients may reschedule or cancel appointments at no administrative penalty up to 12 hours prior to the scheduled IST slot. Cancelled slots reopen immediately.',
  },
  {
    id: 'faq-departments',
    title: 'Available Outpatient Departments',
    category: 'Departments',
    answer:
      'Active scheduling desks in Bengaluru include: General Medicine (Suites 102–104), Outpatient Cardiology (Suite 204), Pediatrics (Suite 108), Orthopedics (Suite 301), Dermatology (Suite 210), ENT & Audiology (Suite 215), and Ophthalmology (Suite 305).',
  },
];

export function getCleanCsvTemplateText() {
  const d1 = addDaysToDate(getClinicTodayIST(), 2);
  const d2 = addDaysToDate(getClinicTodayIST(), 3);
  return `patient_id,doctor_id,department,date,time,status,visit_reason
PAT-2001,DOC-101,General Medicine,${d1},11:00,Confirmed,Routine Scheduled Follow-Up
PAT-2002,DOC-102,Outpatient Cardiology,${d2},14:30,Booked,Annual Wellness Check-In`;
}

export function getSampleCsvText() {
  const d1 = addDaysToDate(getClinicTodayIST(), 1);
  const d2 = addDaysToDate(getClinicTodayIST(), 2);
  const d3 = addDaysToDate(getClinicTodayIST(), 3);
  const d4 = addDaysToDate(getClinicTodayIST(), 4);
  const [y3, m3, day3] = d3.split('-');
  const indianD3 = `${day3}/${m3}/${y3}`;
  return `patient_id,patient_name,doctor_id,doctor_name,department,date,time,status,visit_reason
PAT-2001,Ananya Sharma,DOC-101,Dr. Ananya Rao,General Medicine,${d1},12:00,Confirmed,Routine Scheduled Follow-Up
PAT-2002,Priya Reddy,DOC-102,Dr. Vikram Reddy,Outpatient Cardiology,${d2},14:30,Booked,Annual Wellness Check-In
,Nikhil Deshmukh,DOC-104,Dr. Karthik Shetty,Orthopedics,${indianD3},2:00 PM,Booked,New Patient Intake & Consultation
PAT-2001,Ananya Sharma,DOC-101,Dr. Ananya Rao,General Medicine,${d1},09:30,Confirmed,Duplicate Slot Check
PAT-9999,Invalid Patient,DOC-101,Dr. Ananya Rao,General Medicine,${d4},10:30,Booked,Invalid Patient ID Check
PAT-2003,Rahul Nair,DOC-101,Dr. Ananya Rao,General Medicine,,11:00,Booked,Missing Date Check`;
}
