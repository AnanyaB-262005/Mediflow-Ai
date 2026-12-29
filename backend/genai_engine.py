import io
from datetime import datetime
import requests
from config import Config
from seed_data import CLINIC_POLICY_FAQS, DEPARTMENTS, STANDARD_TIME_SLOTS
from utils_date import add_days_ist, get_ist_now, get_ist_today, is_past_slot_ist

CLINICAL_KEYWORDS = [
    'diagnos', 'prescrib', 'prescription', 'medication', 'dosage',
    'symptom', 'disease', 'treat', 'antibiotic', 'chest pain',
    'fever', 'blood test result', 'medicine', 'cure', 'therapy',
]


def _format_12h(t24):
    try:
        h_str, m_str = t24.split(':')
        h = int(h_str)
        suffix = 'PM' if h >= 12 else 'AM'
        h12 = 12 if h % 12 == 0 else h % 12
        return f'{h12}:{m_str} {suffix} IST'
    except Exception:
        return t24


def _day_short(date_str):
    try:
        return datetime.strptime(date_str, '%Y-%m-%d').strftime('%a')
    except Exception:
        return ''


def _anonymize_patient(pat_dict, fallback_id):
    """Avoid exposing sensitive PII in downloadable reports: returns 'PT-2001 (A.S.)'."""
    if not pat_dict:
        return fallback_id
    code = pat_dict.get('code') or fallback_id
    parts = [p for p in (pat_dict.get('fullName') or '').split() if p]
    initials = '.'.join(p[0].upper() for p in parts[:2])
    return f"{code} ({initials}.)" if initials else code


def _call_llm_optional(system_prompt, user_prompt):
    if not Config.LLM_API_KEY:
        return None
    try:
        resp = requests.post(
            'https://api.openai.com/v1/chat/completions',
            headers={
                'Authorization': f'Bearer {Config.LLM_API_KEY}',
                'Content-Type': 'application/json',
            },
            json={
                'model': Config.LLM_MODEL,
                'messages': [
                    {'role': 'system', 'content': system_prompt},
                    {'role': 'user', 'content': user_prompt},
                ],
                'temperature': 0.2,
                'max_tokens': 300,
            },
            timeout=10,
        )
        if resp.ok:
            return resp.json()['choices'][0]['message']['content'].strip()
    except Exception:
        return None
    return None


def _build_grounded_rule_reply(query, patients, doctors, appointments, current_user=None, clinic_settings=None):
    q = (query or '').lower()
    today = get_ist_today()
    role = (current_user or {}).get('role', 'admin')
    scoped_patient_id = (current_user or {}).get('patientId') if role == 'patient' else None
    settings = clinic_settings or {}
    weekday_hrs = settings.get('weekdayHours') or '09:00 AM – 05:30 PM IST'
    saturday_hrs = settings.get('saturdayHours') or '09:00 AM – 02:00 PM IST'
    cancel_window = settings.get('cancellationWindowHours') or 12

    if any(kw in q for kw in CLINICAL_KEYWORDS):
        return {
            'title': 'Governance Boundary Notice',
            'sourceType': 'Approved Policy Guardrail',
            'mode': 'rule_based_fallback',
            'text': (
                'MediFlow AI is strictly an operational and administrative scheduling system '
                '(Operational & Administrative Support Only – Non-Clinical System). '
                'I cannot provide medical diagnoses, disease predictions, treatment recommendations, '
                'or prescription guidance. Please consult licensed medical personnel for clinical questions.'
            ),
            'slots': [],
        }

    # 1. Clinic working timings
    if any(k in q for k in ('timing', 'working time', 'working hour', 'hours', 'open')):
        return {
            'title': 'Clinic Operating Hours (IST)',
            'sourceType': 'Approved Clinic Settings & Policy',
            'mode': 'rule_based_fallback',
            'text': (
                f"{settings.get('clinicName', 'MediFlow AI Outpatient Center')} ({settings.get('address', 'Indiranagar, Bengaluru')}) "
                f"operates Monday–Friday {weekday_hrs} and Saturday {saturday_hrs}. "
                'Front-desk check-in opens 30 minutes prior; all scheduling timestamps use Asia/Kolkata (IST).'
            ),
            'slots': [],
        }

    # 2. Cancellation counts (this week / today / my cancelled) vs policy
    if 'cancel' in q:
        if any(p in q for p in ('policy', 'rule', 'fee', 'how do i cancel', 'how can i cancel', 'how to cancel', 'explain cancellation')):
            return {
                'title': 'Cancellation & Rescheduling Policy',
                'sourceType': 'Approved Clinic Settings & Policy',
                'mode': 'rule_based_fallback',
                'text': (
                    f'Patients may cancel or reschedule active appointments up to {cancel_window} hours prior to the scheduled IST slot '
                    'via the Patient Portal or reception desk. Cancelled slots reopen immediately for other patients.'
                ),
                'actionRoute': '/patient/appointments' if role == 'patient' else '/admin/history',
                'actionLabel': 'Manage My Appointments' if role == 'patient' else 'Open Appointment Ledger',
                'slots': [],
            }

        week_end = add_days_ist(6, today)
        week_start = add_days_ist(-datetime.strptime(today, '%Y-%m-%d').weekday(), today)

        if role == 'patient':
            if 'week' in q:
                my_canc = [
                    a for a in appointments
                    if a['patientId'] == scoped_patient_id
                    and a['status'] == 'Cancelled'
                    and week_start <= a['date'] <= week_end
                ]
                msg = f'You have {len(my_canc)} cancelled appointment(s) recorded this week ({week_start} to {week_end}).'
            else:
                my_canc = [
                    a for a in appointments
                    if a['patientId'] == scoped_patient_id and a['status'] == 'Cancelled'
                ]
                msg = f'You have {len(my_canc)} cancelled appointment(s) on your account.'
            return {
                'title': f'Your Cancelled Appointments ({len(my_canc)})',
                'sourceType': 'Live SQLite Query (Your Account)',
                'mode': 'rule_based_fallback',
                'text': msg,
                'actionRoute': '/patient/appointments',
                'actionLabel': 'View My Appointments',
                'slots': [],
            }

        if 'week' in q:
            canc_week = [
                a for a in appointments
                if a['status'] == 'Cancelled' and week_start <= a['date'] <= week_end
            ]
            return {
                'title': f'Cancelled Appointments This Week ({len(canc_week)})',
                'sourceType': 'Live SQLite Query',
                'mode': 'rule_based_fallback',
                'text': (
                    f'There are {len(canc_week)} cancelled appointment(s) across the current IST week '
                    f'({week_start} to {week_end}).'
                ),
                'actionRoute': '/admin/history?status=Cancelled',
                'actionLabel': 'View Cancelled Ledger',
                'slots': [],
            }

        cancelled_today = [a for a in appointments if a['date'] == today and a['status'] == 'Cancelled']
        if not cancelled_today:
            return {
                'title': f"Today's Cancelled Appointments ({today})",
                'sourceType': 'Live SQLite Query',
                'mode': 'rule_based_fallback',
                'text': f'There are 0 cancelled appointments recorded in SQLite for {today}.',
                'slots': [],
            }
        pat_map = {p['id']: p for p in patients}
        doc_map = {d['id']: d for d in doctors}
        details = '; '.join(
            f"{pat_map.get(a['patientId'], {}).get('code', a['patientId'])} with "
            f"{doc_map.get(a['doctorId'], {}).get('name', a['doctorId'])} at {_format_12h(a['time'])} ({a['department']})"
            for a in cancelled_today
        )
        return {
            'title': f"Today's Cancelled Appointments ({len(cancelled_today)})",
            'sourceType': 'Live SQLite Query',
            'mode': 'rule_based_fallback',
            'text': f'{len(cancelled_today)} cancelled appointment(s) today: {details}.',
            'appointmentId': cancelled_today[0]['id'],
            'actionLabel': 'Inspect Appointment Drawer',
            'slots': [],
        }

    # 3. Highest department volume (admin analytics vs patient desk list)
    if 'highest' in q or 'department' in q or 'suite' in q:
        if ('highest' in q or 'volume' in q or 'most' in q) and role == 'admin':
            dept_counts = {}
            for a in appointments:
                dept_counts[a['department']] = dept_counts.get(a['department'], 0) + 1
            if not dept_counts:
                return {
                    'title': 'Department Appointment Volume',
                    'sourceType': 'Live SQLite Query',
                    'mode': 'rule_based_fallback',
                    'text': 'No appointment records are available in SQLite yet.',
                    'slots': [],
                }
            ranked = sorted(dept_counts.items(), key=lambda x: x[1], reverse=True)
            top_dept, top_cnt = ranked[0]
            runner = ', '.join(f'{d} ({c})' for d, c in ranked[:4])
            return {
                'title': f'Highest Volume Department: {top_dept}',
                'sourceType': 'Live SQLite Query',
                'mode': 'rule_based_fallback',
                'text': (
                    f'{top_dept} currently leads clinic volume with {top_cnt} total appointments in SQLite. '
                    f'Top departments: {runner}.'
                ),
                'actionRoute': '/admin/analytics',
                'actionLabel': 'Open Department Analytics',
                'slots': [],
            }
        faq = next(f for f in CLINIC_POLICY_FAQS if f['id'] == 'faq-departments')
        return {'title': faq['title'], 'sourceType': 'Approved Clinic Policy', 'mode': 'rule_based_fallback', 'text': faq['answer'], 'slots': []}

    # 4. Which doctors are available (today / tomorrow)?
    if 'doctor' in q and ('available' in q or 'which' in q or 'who' in q):
        target_date = add_days_ist(1, today) if 'tomorrow' in q else today
        target_day = _day_short(target_date)
        avail = [
            d for d in doctors
            if d['available'] and (not d.get('workingDays') or target_day in d['workingDays'])
        ]
        if not avail:
            avail = [d for d in doctors if d['available']]
        unavail = [d for d in doctors if d not in avail]
        avail_details = []
        for d in avail:
            occ = {
                a['time'] for a in appointments
                if a['doctorId'] == d['id'] and a['date'] == target_date and a['status'] in ('Booked', 'Confirmed', 'Pending')
            }
            open_cnt = sum(1 for s in STANDARD_TIME_SLOTS if s not in occ and not is_past_slot_ist(target_date, s))
            avail_details.append(f"{d['name']} ({d['department']}, {d['room']}, {open_cnt} open slots)")
        unavail_str = f" Not scheduled/unavailable on {target_date}: {', '.join(d['name'] for d in unavail)}." if unavail else ''
        return {
            'title': f'Doctors Available on {target_date} ({target_day} IST)',
            'sourceType': 'Live SQLite Query',
            'mode': 'rule_based_fallback',
            'text': f"Available on {target_date}: {'; '.join(avail_details)}.{unavail_str}",
            'actionRoute': '/patient/book' if role == 'patient' else '/admin/doctors',
            'actionLabel': 'Book with Available Doctor' if role == 'patient' else 'Open Doctors Directory',
            'slots': [],
        }

    # 5. Today's scheduled appointment count
    if 'today' in q and ('how many' in q or 'scheduled' in q or 'appointment' in q):
        if role == 'patient':
            my_today = [a for a in appointments if a['patientId'] == scoped_patient_id and a['date'] == today]
            return {
                'title': f'Your Appointments Today ({today})',
                'sourceType': 'Live SQLite Query (Your Account)',
                'mode': 'rule_based_fallback',
                'text': f'You have {len(my_today)} appointment(s) scheduled for today ({today} IST).',
                'actionRoute': '/patient/appointments',
                'actionLabel': 'View My Appointments',
                'slots': [],
            }
        todays = [a for a in appointments if a['date'] == today]
        active = sum(1 for a in todays if a['status'] in ('Booked', 'Confirmed', 'Pending'))
        comp = sum(1 for a in todays if a['status'] == 'Completed')
        canc = sum(1 for a in todays if a['status'] == 'Cancelled')
        return {
            'title': f"Today's Appointments ({today} IST)",
            'sourceType': 'Live SQLite Query',
            'mode': 'rule_based_fallback',
            'text': (
                f'There are {len(todays)} total appointment(s) on {today} ({active} upcoming/active, '
                f'{comp} completed, {canc} cancelled).'
            ),
            'actionRoute': '/admin/calendar',
            'actionLabel': 'Open Today Calendar',
            'slots': [],
        }

    # 6. Show upcoming appointments (role-scoped)
    if 'upcoming' in q:
        if role == 'patient':
            my_up = sorted(
                [a for a in appointments if a['patientId'] == scoped_patient_id and a['date'] >= today and a['status'] in ('Booked', 'Confirmed', 'Pending')],
                key=lambda x: (x['date'], x['time']),
            )
            if not my_up:
                return {
                    'title': 'Your Upcoming Appointments',
                    'sourceType': 'Live SQLite Query (Your Account)',
                    'mode': 'rule_based_fallback',
                    'text': 'You have 0 upcoming appointments scheduled.',
                    'actionRoute': '/patient/book',
                    'actionLabel': 'Book Appointment',
                    'slots': [],
                }
            doc_map = {d['id']: d for d in doctors}
            lines = '; '.join(
                f"{a['date']} at {_format_12h(a['time'])} with {doc_map.get(a['doctorId'], {}).get('name', a['doctorId'])} ({a['status']})"
                for a in my_up[:4]
            )
            return {
                'title': f'Your Upcoming Appointments ({len(my_up)})',
                'sourceType': 'Live SQLite Query (Your Account)',
                'mode': 'rule_based_fallback',
                'text': f'You have {len(my_up)} upcoming visit(s): {lines}.',
                'actionRoute': '/patient/appointments',
                'actionLabel': 'Manage My Appointments',
                'slots': [],
            }

        all_up = sorted(
            [a for a in appointments if a['date'] >= today and a['status'] in ('Booked', 'Confirmed', 'Pending')],
            key=lambda x: (x['date'], x['time']),
        )
        pat_map = {p['id']: p for p in patients}
        doc_map = {d['id']: d for d in doctors}
        preview = '; '.join(
            f"{a['date']} {_format_12h(a['time'])} — {pat_map.get(a['patientId'], {}).get('fullName', a['patientId'])} / {doc_map.get(a['doctorId'], {}).get('name', a['doctorId'])}"
            for a in all_up[:4]
        )
        return {
            'title': f'Upcoming Scheduled Queue ({len(all_up)} Active)',
            'sourceType': 'Live SQLite Query',
            'mode': 'rule_based_fallback',
            'text': f'{len(all_up)} upcoming appointment(s) in SQLite. Next slots: {preview}.',
            'actionRoute': '/admin/calendar',
            'actionLabel': 'Open Calendar Grid',
            'slots': [],
        }

    # 7. Rescheduling workflow
    if 'reschedule' in q:
        return {
            'title': 'Rescheduling Workflow',
            'sourceType': 'Approved Clinic Policy',
            'mode': 'rule_based_fallback',
            'text': (
                f'To reschedule (at least {cancel_window}h before the IST slot): open your Appointments view, click Reschedule on an active booking, '
                'and select a new future date and open IST time slot. Past slots and double-bookings are blocked automatically.'
            ),
            'actionRoute': '/patient/appointments' if role == 'patient' else '/admin/calendar',
            'actionLabel': 'Open My Appointments' if role == 'patient' else 'Open Appointment Calendar',
            'slots': [],
        }

    # 8. Booking process vs live open slots
    if 'how' in q and 'book' in q:
        faq = next(f for f in CLINIC_POLICY_FAQS if f['id'] == 'faq-booking')
        return {
            'title': faq['title'],
            'sourceType': 'Approved Clinic Policy',
            'mode': 'rule_based_fallback',
            'text': faq['answer'],
            'actionRoute': '/patient/book' if role == 'patient' else '/admin/book',
            'actionLabel': 'Open Guided Booking',
            'slots': [],
        }

    if 'tomorrow' in q or 'available' in q or 'open slot' in q or 'slot' in q or 'book' in q:
        target_date = add_days_ist(1, today) if 'tomorrow' in q else today
        target_day = _day_short(target_date)
        matched_dept = next(
            (d for d in DEPARTMENTS if d.lower().split(' ')[0] in q),
            None,
        )
        avail_docs = [
            d for d in doctors
            if d['available']
            and (not d.get('workingDays') or target_day in d['workingDays'])
            and (not matched_dept or d['department'] == matched_dept)
        ]
        if not avail_docs:
            avail_docs = [d for d in doctors if d['available']]

        slots = []
        for doc in avail_docs[:2]:
            occupied = {
                a['time']
                for a in appointments
                if a['doctorId'] == doc['id']
                and a['date'] == target_date
                and a['status'] in ('Booked', 'Confirmed', 'Pending')
            }
            open_times = [
                s for s in STANDARD_TIME_SLOTS
                if s not in occupied and not is_past_slot_ist(target_date, s)
            ][:3]
            for s in open_times:
                slots.append({
                    'time': s,
                    'date': target_date,
                    'doctorId': doc['id'],
                    'doctorName': doc['name'],
                    'department': doc['department'],
                })

        if not slots:
            return {
                'title': f'Availability Check ({target_date})',
                'sourceType': 'Live SQLite Query',
                'mode': 'rule_based_fallback',
                'text': f'No remaining open slots were found for {target_date}. Try selecting tomorrow in Guided Booking.',
                'slots': [],
            }

        doc_names = ', '.join(sorted({s['doctorName'] for s in slots}))
        return {
            'title': f'Open Slots for {target_date} (IST)',
            'sourceType': 'Live SQLite Query',
            'mode': 'rule_based_fallback',
            'text': f'Verified {len(slots)} open slot(s) on {target_date} with {doc_names}. Select a slot below to book:',
            'slots': slots,
        }

    # 9. Admin reminder summary
    if ('reminder' in q or 'no-show' in q or 'risk' in q) and role == 'admin':
        pending_rem = [
            a for a in appointments
            if a['date'] >= today and a['status'] in ('Booked', 'Confirmed', 'Pending') and not a['reminderSent']
        ]
        return {
            'title': f'Pending Reminders ({len(pending_rem)} Upcoming)',
            'sourceType': 'Live SQLite Query',
            'mode': 'rule_based_fallback',
            'text': (
                f'There are currently {len(pending_rem)} upcoming appointment(s) awaiting an in-app reminder.'
                if pending_rem
                else 'All upcoming appointments have reminders dispatched.'
            ),
            'actionRoute': '/admin/no-show',
            'actionLabel': 'Open Attendance Intelligence',
            'slots': [],
        }

    # 10. Admin patient lookup
    if role == 'admin':
        matched_patient = next((p for p in patients if p['fullName'].lower() in q), None)
        if matched_patient:
            pat_apts = [a for a in appointments if a['patientId'] == matched_patient['id']]
            return {
                'title': f"Patient Record: {matched_patient['fullName']} ({matched_patient['code']})",
                'sourceType': 'Live SQLite Query',
                'mode': 'rule_based_fallback',
                'text': (
                    f"{matched_patient['fullName']} (Preferred Desk: {matched_patient['preferredDepartment']}) "
                    f"has {len(pat_apts)} appointment(s) on file."
                ),
                'actionRoute': f"/admin/patients/{matched_patient['id']}",
                'actionLabel': 'Open Patient Profile',
                'slots': [],
            }

    if role == 'patient':
        return {
            'title': 'MediFlow AI Patient Support',
            'sourceType': 'Live SQLite & Approved Policy',
            'mode': 'rule_based_fallback',
            'text': (
                'Ask me about your upcoming appointments, available slots tomorrow, doctors on roster, '
                f'clinic timings ({weekday_hrs}), departments, or the {cancel_window}-hour cancellation policy.'
            ),
            'actionRoute': '/patient/book',
            'actionLabel': 'Book an Appointment',
            'slots': [],
        }

    today_apts = [a for a in appointments if a['date'] == today]
    return {
        'title': 'MediFlow AI Operational Summary',
        'sourceType': 'Live SQLite & Approved Policy',
        'mode': 'rule_based_fallback',
        'text': (
            f"Live Bengaluru Clinic SQLite status for {today}: {len(patients)} patients, "
            f"{sum(1 for d in doctors if d['available'])}/{len(doctors)} active doctors, and "
            f"{len(today_apts)} appointment(s) today. Ask about upcoming queues, cancellations this week, highest-volume departments, or open slots."
        ),
        'slots': [],
    }


def answer_assistant_query(query, patients, doctors, appointments, current_user=None, clinic_settings=None):
    grounded = _build_grounded_rule_reply(
        query, patients, doctors, appointments, current_user=current_user, clinic_settings=clinic_settings
    )
    if grounded['sourceType'] == 'Approved Policy Guardrail':
        grounded['modeLabel'] = 'Approved Policy Guardrail'
        return grounded

    if not Config.LLM_API_KEY:
        grounded['modeLabel'] = 'Rule-Based Grounded Fallback (No External LLM Key Configured)'
        return grounded

    llm_text = _call_llm_optional(
        (
            'You are MediFlow AI, strictly an administrative clinic scheduling assistant. '
            'Operational & Administrative Support Only – Non-Clinical System. '
            'Never give medical diagnoses, prescriptions, or treatment advice. '
            'Rewrite ONLY using the verified database facts provided below without inventing slots or names.'
        ),
        f"User question: {query}\nVerified clinic data: {grounded['text']}",
    )
    if llm_text:
        grounded['text'] = llm_text
        grounded['mode'] = 'llm_connected'
        grounded['modeLabel'] = f'OpenAI {Config.LLM_MODEL} (Grounded in Live SQLite)'
    else:
        grounded['mode'] = 'rule_based_fallback'
        grounded['modeLabel'] = 'Rule-Based Grounded Fallback (External LLM Request Unavailable)'
    return grounded


def build_operational_report(
    report_type, from_date, to_date, filter_entity, patients, doctors, appointments, clinic_settings=None
):
    today = get_ist_today()
    now_ist = get_ist_now().strftime('%Y-%m-%d %H:%M IST')
    pat_map = {p['id']: p for p in patients}
    doc_map = {d['id']: d for d in doctors}

    in_range = [
        a for a in appointments
        if (not from_date or a['date'] >= from_date) and (not to_date or a['date'] <= to_date)
    ]

    if report_type == 'daily':
        target_day = from_date or today
        scoped = sorted([a for a in appointments if a['date'] == target_day], key=lambda x: x['time'])
        title = f'Daily Appointment Report — {target_day} (IST)'
        reporting_period = f'{target_day} (Asia/Kolkata)'
        headers = ['Time (IST)', 'Patient Code', 'Doctor', 'Department', 'Status']
        rows = [
            [
                _format_12h(a['time']),
                _anonymize_patient(pat_map.get(a['patientId']), a['patientId']),
                doc_map.get(a['doctorId'], {}).get('name', a['doctorId']),
                a['department'],
                a['status'],
            ]
            for a in scoped
        ]
        filename = f'mediflow_daily_report_{target_day}.csv'
    elif report_type == 'weekly':
        scoped = sorted(in_range, key=lambda x: (x['date'], x['time']))
        period_lbl = f"{from_date or 'Start'} to {to_date or 'End'}"
        title = f'Weekly Appointment Report ({period_lbl})'
        reporting_period = f'{period_lbl} (IST)'
        headers = ['Date & Time (IST)', 'Patient Code', 'Doctor', 'Department', 'Status']
        rows = [
            [
                f"{a['date']} {_format_12h(a['time'])}",
                _anonymize_patient(pat_map.get(a['patientId']), a['patientId']),
                doc_map.get(a['doctorId'], {}).get('name', a['doctorId']),
                a['department'],
                a['status'],
            ]
            for a in scoped
        ]
        filename = f'mediflow_weekly_report_{today}.csv'
    elif report_type == 'doctor':
        target_docs = doctors if not filter_entity or filter_entity == 'All' else [d for d in doctors if d['id'] == filter_entity]
        scoped = [a for a in in_range if a['doctorId'] in {d['id'] for d in target_docs}]
        title = 'Doctor-Wise Operational Workload Report'
        reporting_period = f"{from_date or 'All Dates'} to {to_date or 'All Dates'} (IST)"
        headers = ['Doctor', 'Specialization / Dept', 'Total', 'Completed / Upcoming', 'Cancelled / Missed']
        rows = []
        for doc in target_docs:
            d_apts = [a for a in scoped if a['doctorId'] == doc['id']]
            comp = sum(1 for a in d_apts if a['status'] == 'Completed')
            canc = sum(1 for a in d_apts if a['status'] == 'Cancelled')
            miss = sum(1 for a in d_apts if a['status'] == 'Missed')
            upc = sum(1 for a in d_apts if a['status'] in ('Booked', 'Confirmed', 'Pending'))
            rows.append([
                doc['name'],
                f"{doc['department']} • {doc['specialization']}",
                str(len(d_apts)),
                f"{comp} done / {upc} upcoming",
                f"{canc} cancelled / {miss} missed",
            ])
        filename = f'mediflow_doctor_report_{today}.csv'
    else:
        all_depts = list(dict.fromkeys(list(DEPARTMENTS) + [d['department'] for d in doctors]))
        target_depts = all_depts if not filter_entity or filter_entity == 'All' else [d for d in all_depts if d == filter_entity]
        scoped = [a for a in in_range if a['department'] in target_depts]
        title = 'Department-Wise Operational Analytics Report'
        reporting_period = f"{from_date or 'All Dates'} to {to_date or 'All Dates'} (IST)"
        headers = ['Department', 'Doctors', 'Total Volume', 'Completed / Upcoming', 'Cancelled / Missed']
        rows = []
        for dept in target_depts:
            dept_apts = [a for a in scoped if a['department'] == dept]
            dept_docs = sum(1 for d in doctors if d['department'] == dept)
            comp = sum(1 for a in dept_apts if a['status'] == 'Completed')
            canc = sum(1 for a in dept_apts if a['status'] == 'Cancelled')
            miss = sum(1 for a in dept_apts if a['status'] == 'Missed')
            upc = sum(1 for a in dept_apts if a['status'] in ('Booked', 'Confirmed', 'Pending'))
            rows.append([
                dept,
                str(dept_docs),
                str(len(dept_apts)),
                f"{comp} done / {upc} upcoming",
                f"{canc} cancelled / {miss} missed",
            ])
        filename = f'mediflow_department_report_{today}.csv'

    total_cnt = len(scoped)
    comp_cnt = sum(1 for a in scoped if a['status'] == 'Completed')
    canc_cnt = sum(1 for a in scoped if a['status'] == 'Cancelled')
    miss_cnt = sum(1 for a in scoped if a['status'] == 'Missed')
    upc_cnt = sum(1 for a in scoped if a['status'] in ('Booked', 'Confirmed', 'Pending'))
    realized = comp_cnt + miss_cnt
    fulfillment_pct = round((comp_cnt / realized) * 100, 1) if realized > 0 else 100.0

    # Department breakdown & Doctor workload on scoped records
    dept_map = {}
    doc_wl = {}
    day_wl = {}
    for a in scoped:
        dept = a['department']
        db = dept_map.setdefault(dept, {'department': dept, 'total': 0, 'completed': 0, 'cancelled': 0, 'missed': 0, 'upcoming': 0})
        db['total'] += 1
        if a['status'] == 'Completed':
            db['completed'] += 1
        elif a['status'] == 'Cancelled':
            db['cancelled'] += 1
        elif a['status'] == 'Missed':
            db['missed'] += 1
        else:
            db['upcoming'] += 1

        did = a['doctorId']
        d_info = doc_map.get(did, {})
        dw = doc_wl.setdefault(did, {'doctorId': did, 'doctorName': d_info.get('name', did), 'department': d_info.get('department', dept), 'specialization': d_info.get('specialization', ''), 'total': 0, 'completed': 0, 'cancelled': 0, 'missed': 0, 'upcoming': 0})
        dw['total'] += 1
        if a['status'] == 'Completed':
            dw['completed'] += 1
        elif a['status'] == 'Cancelled':
            dw['cancelled'] += 1
        elif a['status'] == 'Missed':
            dw['missed'] += 1
        else:
            dw['upcoming'] += 1

        dt = a['date']
        dy = day_wl.setdefault(dt, {'date': dt, 'total': 0, 'completed': 0, 'cancelled': 0, 'missed': 0})
        dy['total'] += 1
        if a['status'] == 'Completed':
            dy['completed'] += 1
        elif a['status'] == 'Cancelled':
            dy['cancelled'] += 1
        elif a['status'] == 'Missed':
            dy['missed'] += 1

    dept_list = sorted(dept_map.values(), key=lambda x: x['total'], reverse=True)
    doc_list = sorted(doc_wl.values(), key=lambda x: x['total'], reverse=True)
    daily_list = sorted(day_wl.values(), key=lambda x: x['date'])

    # Build factual operational observations & non-clinical recommendations
    observations = []
    if total_cnt == 0:
        observations.append('No SQLite appointment records match the selected reporting period and filter criteria.')
    else:
        observations.append(
            f"{total_cnt} total appointment(s) recorded: {comp_cnt} completed, {upc_cnt} active upcoming, "
            f"{canc_cnt} cancelled, and {miss_cnt} missed (no-show)."
        )
        if dept_list:
            observations.append(
                f"Highest department demand: {dept_list[0]['department']} ({dept_list[0]['total']} appointment(s))."
            )
        if doc_list:
            observations.append(
                f"Busiest roster specialist: {doc_list[0]['doctorName']} ({doc_list[0]['total']} appointment(s))."
            )

    recommendations = []
    if total_cnt == 0:
        recommendations.append('Expand the date range or clear doctor/department filters to review clinic activity.')
    else:
        if canc_cnt > 0:
            recommendations.append(
                f'Backfill {canc_cnt} cancelled slot(s) using short-lead walk-in scheduling desks during open clinic windows.'
            )
        if miss_cnt > 0 or upc_cnt > 0:
            recommendations.append(
                'Prioritize in-app reminders via Attendance Intelligence for upcoming long-lead and late-afternoon IST bookings.'
            )
        if dept_list and dept_list[0]['total'] >= 4:
            recommendations.append(
                f"Review front-desk check-in staffing allocation for {dept_list[0]['department']} during peak morning hours."
            )

    rule_summary = (
        f"[Rule-Based Summary — Live SQLite Metrics] {title} covering {reporting_period}: "
        f"{total_cnt} appointments ({comp_cnt} completed, {upc_cnt} upcoming, {canc_cnt} cancelled, {miss_cnt} missed). "
        + (f"Top demand in {dept_list[0]['department']}. " if dept_list else '')
        + f"Realized completion rate: {fulfillment_pct}%."
    )

    ai_mode = 'rule_based_fallback'
    ai_mode_label = (
        'Rule-Based Summary Fallback (No External LLM Key Configured)'
        if not Config.LLM_API_KEY
        else 'Rule-Based Summary Fallback (Empty Report Scope)'
    )
    executive_summary = rule_summary

    if Config.LLM_API_KEY and total_cnt > 0:
        llm_sum = _call_llm_optional(
            (
                'You are an outpatient clinic operations analyst. Operational & Administrative Support Only – Non-Clinical System. '
                'Write a concise 2-3 sentence executive summary strictly using the exact SQLite statistics provided. '
                'Do not invent numbers or mention medical diagnoses/treatments.'
            ),
            (
                f"Report: {title}\nPeriod: {reporting_period}\nTotal: {total_cnt}, Completed: {comp_cnt}, "
                f"Upcoming: {upc_cnt}, Cancelled: {canc_cnt}, Missed: {miss_cnt}, Realized Completion Rate: {fulfillment_pct}%\n"
                f"Observations: {' '.join(observations)}"
            ),
        )
        if llm_sum:
            executive_summary = llm_sum
            ai_mode = 'llm_connected'
            ai_mode_label = f'OpenAI {Config.LLM_MODEL} Executive Summary (Grounded in SQLite Metrics)'
        else:
            ai_mode_label = 'Rule-Based Summary Fallback (External LLM Unavailable)'

    return {
        'reportType': report_type,
        'title': title,
        'generatedAt': now_ist,
        'reportingPeriod': reporting_period,
        'filterEntity': filter_entity or 'All',
        'aiMode': ai_mode,
        'aiModeLabel': ai_mode_label,
        'executiveSummary': executive_summary,
        'headers': headers,
        'rows': rows,
        'summary': {
            'total': total_cnt,
            'completed': comp_cnt,
            'cancelled': canc_cnt,
            'noShowCount': miss_cnt,
            'upcoming': upc_cnt,
            'fulfillmentRatePct': fulfillment_pct,
        },
        'departmentBreakdown': dept_list,
        'doctorWorkload': doc_list,
        'dailyTrends': daily_list,
        'observations': observations,
        'recommendations': recommendations,
        'governance': 'Operational & Administrative Support Only – Non-Clinical System. Patient PII anonymized.',
        'filename': filename,
    }


def _pdf_escape(text):
    safe = (
        str(text or '')
        .replace('—', '-')
        .replace('–', '-')
        .replace('•', '*')
        .encode('latin-1', errors='replace')
        .decode('latin-1')
    )
    return safe.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')


def generate_operational_pdf_bytes(report):
    """Pure-Python multi-page styled PDF 1.4 generator with header banner, KPI table, vector bar chart, and tables."""
    pages_cmds = []
    cur_cmds = []
    y = 755

    def start_page():
        nonlocal cur_cmds, y
        cur_cmds = []
        y = 752

    def flush_page():
        if cur_cmds:
            pages_cmds.append('\n'.join(cur_cmds))

    def ensure_space(needed_h):
        nonlocal y
        if y - needed_h < 48:
            flush_page()
            start_page()
            add_text(36, y, f"{report.get('title', 'MediFlow AI Report')} (continued)", font='/F2', size=9, rgb=(0.39, 0.45, 0.55))
            y -= 18

    def draw_rect(x, bottom_y, w, h, fill_rgb=None, stroke_rgb=None):
        cur_cmds.append('q')
        if fill_rgb:
            cur_cmds.append(f'{fill_rgb[0]:.3f} {fill_rgb[1]:.3f} {fill_rgb[2]:.3f} rg')
        if stroke_rgb:
            cur_cmds.append(f'{stroke_rgb[0]:.3f} {stroke_rgb[1]:.3f} {stroke_rgb[2]:.3f} RG 0.6 w')
        op = 'B' if (fill_rgb and stroke_rgb) else 'f' if fill_rgb else 'S'
        cur_cmds.append(f'{x:.1f} {bottom_y:.1f} {w:.1f} {h:.1f} re {op}')
        cur_cmds.append('Q')

    def add_text(x, ty, txt, font='/F1', size=9.5, rgb=(0.09, 0.17, 0.23)):
        cur_cmds.append(
            f'BT {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} rg {font} {size} Tf {x:.1f} {ty:.1f} Td ({_pdf_escape(txt)}) Tj ET'
        )

    def wrap_line(txt, width=90):
        words = str(txt or '').split()
        cur = ''
        out = []
        for w in words:
            if len(cur) + len(w) + 1 <= width:
                cur = f'{cur} {w}'.strip()
            else:
                if cur:
                    out.append(cur)
                cur = w
        if cur:
            out.append(cur)
        return out or ['']

    start_page()

    # 1. Medical Teal Header Banner
    draw_rect(36, 718, 540, 56, fill_rgb=(0.051, 0.580, 0.533))
    add_text(50, 752, 'MediFlow AI - Outpatient Clinic Operations Report', font='/F2', size=10, rgb=(0.80, 0.98, 0.95))
    add_text(50, 734, str(report.get('title', 'Operational Report'))[:76], font='/F2', size=14, rgb=(1, 1, 1))
    add_text(50, 722, 'Operational & Administrative Support Only - Non-Clinical System (Patient PII Anonymized)', font='/F1', size=7.8, rgb=(0.88, 0.98, 0.96))

    # 2. Metadata Strip
    draw_rect(36, 688, 540, 24, fill_rgb=(0.969, 0.980, 0.980), stroke_rgb=(0.886, 0.910, 0.941))
    add_text(46, 697, f"Generated: {report.get('generatedAt', '')}   |   Period: {report.get('reportingPeriod', '')}", font='/F1', size=8.5, rgb=(0.25, 0.32, 0.40))
    add_text(390, 697, f"Mode: {report.get('aiMode', 'rule_based_fallback')}", font='/F2', size=8.2, rgb=(0.388, 0.400, 0.945))
    y = 674

    # 3. Executive Summary Box
    sum_lines = wrap_line(report.get('executiveSummary', ''), width=92)[:5]
    box_h = 26 + len(sum_lines) * 12
    draw_rect(36, y - box_h, 540, box_h, fill_rgb=(0.945, 0.961, 0.980), stroke_rgb=(0.886, 0.910, 0.941))
    draw_rect(36, y - box_h, 4, box_h, fill_rgb=(0.388, 0.400, 0.945))
    add_text(48, y - 14, f"EXECUTIVE SUMMARY  ({report.get('aiModeLabel', 'Rule-Based Fallback')})", font='/F2', size=8.5, rgb=(0.388, 0.400, 0.945))
    ty = y - 28
    for sl in sum_lines:
        add_text(48, ty, sl, font='/F1', size=8.8)
        ty -= 12
    y -= (box_h + 12)

    # 4. KPI Table (5 Metric Boxes)
    s = report.get('summary') or {}
    kpi_items = [
        ('TOTAL RECORDS', str(s.get('total', 0)), (0.09, 0.17, 0.23)),
        ('COMPLETED', str(s.get('completed', 0)), (0.082, 0.502, 0.239)),
        ('UPCOMING', str(s.get('upcoming', 0)), (0.012, 0.412, 0.631)),
        ('CANCELLED', str(s.get('cancelled', 0)), (0.706, 0.325, 0.035)),
        ('NO-SHOW (MISSED)', str(s.get('noShowCount', 0)), (0.725, 0.110, 0.110)),
    ]
    ensure_space(56)
    cell_w = 540.0 / 5.0
    for idx, (lbl, val, col_rgb) in enumerate(kpi_items):
        cx = 36 + idx * cell_w
        draw_rect(cx, y - 44, cell_w - 4, 44, fill_rgb=(1, 1, 1), stroke_rgb=(0.886, 0.910, 0.941))
        add_text(cx + 8, y - 14, lbl, font='/F2', size=7.2, rgb=(0.39, 0.45, 0.55))
        add_text(cx + 8, y - 34, val, font='/F2', size=15, rgb=col_rgb)
    y -= 58

    # 5. Simple Vector Horizontal Bar Chart (Department Volume)
    dept_bd = (report.get('departmentBreakdown') or [])[:6]
    if dept_bd:
        ensure_space(34 + len(dept_bd) * 18)
        add_text(36, y, 'DEPARTMENT APPOINTMENT VOLUME (SQLITE VECTOR CHART)', font='/F2', size=9, rgb=(0.051, 0.580, 0.533))
        y -= 14
        max_val = max(1, max(d['total'] for d in dept_bd))
        for d in dept_bd:
            label = d['department'][:24]
            val = d['total']
            bar_w = max(4.0, (val / max_val) * 260.0)
            draw_rect(195, y - 3, 260, 10, fill_rgb=(0.94, 0.96, 0.97))
            draw_rect(195, y - 3, bar_w, 10, fill_rgb=(0.051, 0.580, 0.533))
            add_text(36, y, label, font='/F1', size=8.2)
            add_text(464, y, f"{val} ({d['completed']} done / {d['cancelled']} canc / {d['missed']} miss)", font='/F1', size=7.8, rgb=(0.39, 0.45, 0.55))
            y -= 17
        y -= 8

    # 6. Doctor Workload Summary Table
    doc_wl = (report.get('doctorWorkload') or [])[:8]
    if doc_wl:
        ensure_space(46 + len(doc_wl) * 15)
        add_text(36, y, 'DOCTOR WORKLOAD BREAKDOWN', font='/F2', size=9, rgb=(0.051, 0.580, 0.533))
        y -= 14
        draw_rect(36, y - 4, 540, 16, fill_rgb=(0.95, 0.97, 0.97), stroke_rgb=(0.886, 0.910, 0.941))
        add_text(42, y, 'Doctor', font='/F2', size=8)
        add_text(190, y, 'Department', font='/F2', size=8)
        add_text(330, y, 'Total', font='/F2', size=8)
        add_text(375, y, 'Done', font='/F2', size=8)
        add_text(420, y, 'Upcoming', font='/F2', size=8)
        add_text(485, y, 'Canc / Miss', font='/F2', size=8)
        y -= 16
        for dw in doc_wl:
            ensure_space(16)
            draw_rect(36, y - 4, 540, 15, stroke_rgb=(0.93, 0.94, 0.96))
            add_text(42, y, dw['doctorName'][:26], font='/F1', size=8)
            add_text(190, y, dw['department'][:24], font='/F1', size=8, rgb=(0.39, 0.45, 0.55))
            add_text(334, y, str(dw['total']), font='/F2', size=8)
            add_text(379, y, str(dw['completed']), font='/F1', size=8, rgb=(0.08, 0.50, 0.24))
            add_text(428, y, str(dw['upcoming']), font='/F1', size=8, rgb=(0.01, 0.41, 0.63))
            add_text(492, y, f"{dw['cancelled']} / {dw['missed']}", font='/F1', size=8, rgb=(0.72, 0.11, 0.11))
            y -= 15
        y -= 10

    # 7. Observations & Recommendations
    ensure_space(50)
    add_text(36, y, 'OPERATIONAL OBSERVATIONS & RECOMMENDATIONS', font='/F2', size=9, rgb=(0.051, 0.580, 0.533))
    y -= 13
    for bullet in (report.get('observations') or []) + (report.get('recommendations') or []):
        for wl in wrap_line(f"* {bullet}", width=96):
            ensure_space(14)
            add_text(42, y, wl, font='/F1', size=8.3)
            y -= 12
    y -= 8

    # 8. Anonymized Schedule Ledger Table
    rows = (report.get('rows') or [])[:50]
    if rows:
        ensure_space(40)
        add_text(36, y, 'REPORT LEDGER (PATIENT IDENTIFIERS ANONYMIZED)', font='/F2', size=9, rgb=(0.051, 0.580, 0.533))
        y -= 14
        hdr = report.get('headers') or []
        draw_rect(36, y - 4, 540, 16, fill_rgb=(0.95, 0.97, 0.97), stroke_rgb=(0.886, 0.910, 0.941))
        cols_x = [42, 160, 260, 380, 495]
        for idx, htxt in enumerate(hdr[:5]):
            add_text(cols_x[idx], y, str(htxt)[:20], font='/F2', size=7.8)
        y -= 16
        for r in rows:
            ensure_space(16)
            draw_rect(36, y - 4, 540, 15, stroke_rgb=(0.93, 0.94, 0.96))
            for idx, cval in enumerate(r[:5]):
                add_text(cols_x[idx], y, str(cval)[:22], font='/F1', size=7.8)
            y -= 15

    flush_page()

    # Build PDF objects: 1=Catalog, 2=Pages, 3=Helvetica, 4=Helvetica-Bold, then Page+Content pairs
    objects = []
    objects.append('<< /Type /Catalog /Pages 2 0 R >>')
    page_obj_nums = [5 + idx * 2 for idx in range(len(pages_cmds))]
    kids = ' '.join(f'{n} 0 R' for n in page_obj_nums)
    objects.append(f'<< /Type /Pages /Kids [ {kids} ] /Count {len(pages_cmds)} >>')
    objects.append('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    objects.append('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')

    for idx, stream_str in enumerate(pages_cmds):
        content_num = 6 + idx * 2
        objects.append(
            f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_num} 0 R >>'
        )
        objects.append(f'<< /Length {len(stream_str.encode("latin-1"))} >>\nstream\n{stream_str}\nendstream')

    buf = io.BytesIO()
    buf.write(b'%PDF-1.4\n')
    offsets = [0]
    for obj_idx, body in enumerate(objects, start=1):
        offsets.append(buf.tell())
        buf.write(f'{obj_idx} 0 obj\n{body}\nendobj\n'.encode('latin-1'))

    xref_pos = buf.tell()
    buf.write(f'xref\n0 {len(objects) + 1}\n'.encode('latin-1'))
    buf.write(b'0000000000 65535 f \n')
    for off in offsets[1:]:
        buf.write(f'{off:010d} 00000 n \n'.encode('latin-1'))
    buf.write(f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n'.encode('latin-1'))
    return buf.getvalue()
