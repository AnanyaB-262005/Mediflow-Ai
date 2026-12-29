import csv
import io
import re
from datetime import datetime
import pandas as pd

ALLOWED_STATUSES = {'Completed', 'Booked', 'Confirmed', 'Cancelled', 'Missed', 'Pending'}
ALLOWED_STATUS_MAP = {s.lower(): s for s in ALLOWED_STATUSES}


def normalize_date(raw):
    s = str(raw or '').strip()
    if not s or s.lower() == 'nan':
        return None
    if re.match(r'^\d{4}-\d{2}-\d{2}$', s):
        try:
            return datetime.strptime(s, '%Y-%m-%d').strftime('%Y-%m-%d')
        except ValueError:
            return None
    # Prefer Indian DD/MM/YYYY and DD-MM-YYYY first for Asia/Kolkata localization
    for fmt in ('%d/%m/%Y', '%d-%m-%Y', '%Y/%m/%d', '%d %b %Y', '%d-%b-%Y', '%m/%d/%Y'):
        try:
            return datetime.strptime(s, fmt).strftime('%Y-%m-%d')
        except ValueError:
            continue
    return None


def normalize_time(raw):
    s = str(raw or '').strip().upper()
    if not s or s == 'NAN':
        return None
    m24 = re.match(r'^(\d{1,2}):(\d{2})(?::\d{2})?$', s)
    if m24:
        hh, mm = int(m24.group(1)), int(m24.group(2))
        if 0 <= hh <= 23 and 0 <= mm <= 59:
            return f'{hh:02d}:{mm:02d}'
        return None
    m12 = re.match(r'^(\d{1,2}):(\d{2})\s*(AM|PM)$', s)
    if m12:
        hh, mm, period = int(m12.group(1)), int(m12.group(2)), m12.group(3)
        if not (1 <= hh <= 12 and 0 <= mm <= 59):
            return None
        if period == 'PM' and hh < 12:
            hh += 12
        if period == 'AM' and hh == 12:
            hh = 0
        return f'{hh:02d}:{mm:02d}'
    return None


def _is_clinic_hour_valid(hhmm):
    try:
        hh, mm = map(int, hhmm.split(':'))
        mins = hh * 60 + mm
        return 8 * 60 <= mins <= 20 * 60
    except Exception:
        return False


def compute_sqlite_aggregates(appointments, doctors, departments=None):
    """Computes live daily, department, and doctor aggregates strictly from SQLite records."""
    daily_map = {}
    dept_map = {}
    doc_map = {}
    doc_lookup = {d['id']: d for d in doctors}

    for a in appointments:
        d_str = a.get('date') or 'Unknown'
        status = a.get('status') or 'Booked'
        dept = a.get('department') or 'General Medicine'
        doc_id = a.get('doctorId') or ''

        day_bucket = daily_map.setdefault(d_str, {
            'date': d_str,
            'total': 0,
            'completed': 0,
            'cancelled': 0,
            'missed': 0,
            'upcoming': 0,
        })
        day_bucket['total'] += 1
        if status == 'Completed':
            day_bucket['completed'] += 1
        elif status == 'Cancelled':
            day_bucket['cancelled'] += 1
        elif status == 'Missed':
            day_bucket['missed'] += 1
        else:
            day_bucket['upcoming'] += 1

        dept_bucket = dept_map.setdefault(dept, {
            'department': dept,
            'total': 0,
            'completed': 0,
            'cancelled': 0,
            'missed': 0,
            'upcoming': 0,
        })
        dept_bucket['total'] += 1
        if status == 'Completed':
            dept_bucket['completed'] += 1
        elif status == 'Cancelled':
            dept_bucket['cancelled'] += 1
        elif status == 'Missed':
            dept_bucket['missed'] += 1
        else:
            dept_bucket['upcoming'] += 1

        doc_info = doc_lookup.get(doc_id, {})
        doc_bucket = doc_map.setdefault(doc_id, {
            'doctorId': doc_id,
            'doctorName': doc_info.get('name', doc_id),
            'department': doc_info.get('department', dept),
            'specialization': doc_info.get('specialization', ''),
            'total': 0,
            'completed': 0,
            'cancelled': 0,
            'missed': 0,
            'upcoming': 0,
        })
        doc_bucket['total'] += 1
        if status == 'Completed':
            doc_bucket['completed'] += 1
        elif status == 'Cancelled':
            doc_bucket['cancelled'] += 1
        elif status == 'Missed':
            doc_bucket['missed'] += 1
        else:
            doc_bucket['upcoming'] += 1

    daily_list = sorted(daily_map.values(), key=lambda x: x['date'], reverse=True)
    dept_list = sorted(dept_map.values(), key=lambda x: x['total'], reverse=True)
    doc_list = sorted(doc_map.values(), key=lambda x: x['total'], reverse=True)

    return {
        'dailyAggregates': daily_list,
        'departmentAnalytics': dept_list,
        'doctorWorkload': doc_list,
    }


def _build_import_summary_csv(valid_rows, invalid_rows, duplicate_rows):
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(['RowNumber', 'Outcome', 'PatientRef', 'DoctorRef', 'Department', 'Date_IST', 'Time_IST', 'Status', 'Notes_Or_Reason'])
    for r in valid_rows:
        writer.writerow([r['rowNumber'], 'VALID_IMPORTABLE', r.get('patientCode') or r['patientName'], r['doctorId'], r['department'], r['date'], r['time'], r['status'], 'Validated & normalized'])
    for r in duplicate_rows:
        writer.writerow([r['rowNumber'], 'DUPLICATE_REJECTED', r['patientName'], r.get('doctorId', r.get('doctorName', '')), r.get('department', ''), r['date'], r['time'], '', r['reason']])
    for r in invalid_rows:
        writer.writerow([r['rowNumber'], 'INVALID_REJECTED', r.get('patientRef', r.get('patientName', '')), r.get('doctorRef', ''), r.get('department', ''), r.get('rawDate', ''), r.get('rawTime', ''), r.get('rawStatus', ''), r['reason']])
    return buf.getvalue()


def run_csv_pipeline(csv_text, existing_appointments, doctors, patients, valid_departments=None, allow_new_patients=False):
    if not csv_text or not str(csv_text).strip():
        return {'error': 'Uploaded CSV content is empty.'}

    try:
        df = pd.read_csv(io.StringIO(csv_text), dtype=str).fillna('')
    except Exception as exc:
        return {'error': f'Unable to parse CSV: {exc}'}

    if df.empty:
        return {'error': 'CSV file has no data rows.'}

    df.columns = [c.strip().lower().replace(' ', '_') for c in df.columns]
    cols = set(df.columns)

    missing_cols = []
    if not ({'patient_id', 'patient_code', 'patient_name', 'patient', 'name'} & cols):
        missing_cols.append('patient_id or patient_name')
    if not ({'doctor_id', 'doctor_name', 'doctor'} & cols):
        missing_cols.append('doctor_id or doctor_name')
    if not ({'date', 'appointment_date'} & cols):
        missing_cols.append('date (or appointment_date)')
    if not ({'time', 'appointment_time'} & cols):
        missing_cols.append('time (or appointment_time)')

    if missing_cols:
        return {
            'error': f"Missing required CSV column(s): {', '.join(missing_cols)}.",
            'missingColumns': missing_cols,
        }

    # Build lookup maps from live SQLite records
    pat_by_id = {p['id'].strip().upper(): p for p in patients}
    pat_by_code = {p['code'].strip().upper(): p for p in patients if p.get('code')}
    pat_by_name = {p['fullName'].strip().lower(): p for p in patients}

    doc_by_id = {d['id'].strip().upper(): d for d in doctors}
    doc_by_name = {d['name'].strip().lower(): d for d in doctors}

    dept_lookup = {
        d.strip().lower(): d
        for d in (valid_departments or list({doc['department'] for doc in doctors}))
    }

    existing_slot_keys = {}
    existing_apt_ids = set()
    existing_pat_slot_keys = set()
    for a in existing_appointments:
        existing_apt_ids.add(str(a.get('id') or '').strip().upper())
        if a.get('status') in ('Booked', 'Confirmed', 'Pending', 'Completed'):
            slot_key = f"{a['doctorId']}|{a['date']}|{a['time']}"
            existing_slot_keys[slot_key] = 'database'
            existing_pat_slot_keys.add(f"{a['patientId']}|{a['doctorId']}|{a['date']}|{a['time']}")

    seen_csv_slot_keys = set()
    seen_csv_apt_ids = set()
    seen_csv_pat_slot_keys = set()

    valid_rows = []
    invalid_rows = []
    duplicate_rows = []
    normalized_count = 0

    for idx, row in df.iterrows():
        row_num = int(idx) + 2
        raw_apt_id = (row.get('appointment_id') or '').strip()
        raw_pat_id = (row.get('patient_id') or row.get('patient_code') or '').strip()
        raw_pat_name = (row.get('patient_name') or row.get('patient') or row.get('name') or '').strip()
        raw_doc_id = (row.get('doctor_id') or '').strip()
        raw_doc_name = (row.get('doctor_name') or row.get('doctor') or '').strip()
        raw_dept = (row.get('department') or '').strip()
        raw_date = (row.get('date') or row.get('appointment_date') or '').strip()
        raw_time = (row.get('time') or row.get('appointment_time') or '').strip()
        raw_status = (row.get('status') or '').strip()
        visit_reason = (row.get('visit_reason') or 'Routine Scheduled Follow-Up').strip() or 'Routine Scheduled Follow-Up'

        def reject(reason):
            invalid_rows.append({
                'rowNumber': row_num,
                'patientRef': raw_pat_id or raw_pat_name or 'Missing',
                'patientName': raw_pat_name or raw_pat_id or 'Unknown',
                'doctorRef': raw_doc_id or raw_doc_name or 'Missing',
                'department': raw_dept or '',
                'rawDate': raw_date,
                'rawTime': raw_time,
                'rawStatus': raw_status,
                'reason': reason,
            })

        # 1. Patient validation (strict ID / existing record check unless explicitly approved by Admin)
        matched_pat = None
        if raw_pat_id:
            matched_pat = pat_by_id.get(raw_pat_id.upper()) or pat_by_code.get(raw_pat_id.upper())
            if not matched_pat:
                reject(f"Invalid patient ID reference '{raw_pat_id}' (not found in SQLite).")
                continue
        elif raw_pat_name:
            matched_pat = pat_by_name.get(raw_pat_name.lower())
            if not matched_pat and not allow_new_patients:
                reject(
                    f"Unmatched patient '{raw_pat_name}' (no existing Patient ID in SQLite). "
                    "Register patient first or enable explicit Admin New-Patient Creation."
                )
                continue
        else:
            reject('Missing required patient_id or patient_name.')
            continue

        resolved_pat_name = matched_pat['fullName'] if matched_pat else raw_pat_name

        # 2. Doctor reference validation (never silently fallback)
        matched_doc = None
        if raw_doc_id:
            matched_doc = doc_by_id.get(raw_doc_id.upper())
            if not matched_doc:
                reject(f"Invalid doctor ID reference '{raw_doc_id}' (not found in SQLite).")
                continue
        elif raw_doc_name:
            matched_doc = doc_by_name.get(raw_doc_name.lower())
            if not matched_doc:
                reject(f"Unknown doctor name '{raw_doc_name}' (not found in SQLite).")
                continue
        else:
            reject('Missing required doctor_id or doctor_name.')
            continue

        # 3. Department validation
        resolved_dept = matched_doc['department']
        if raw_dept:
            norm_dept = dept_lookup.get(raw_dept.lower())
            if not norm_dept:
                reject(f"Invalid department '{raw_dept}'.")
                continue
            if norm_dept != matched_doc['department']:
                reject(f"Department '{norm_dept}' does not match {matched_doc['name']} ({matched_doc['department']}).")
                continue
            resolved_dept = norm_dept

        # 4. Date & time validation / normalization (Asia/Kolkata)
        norm_date = normalize_date(raw_date)
        if not norm_date:
            reject(f"Invalid or missing appointment date '{raw_date}'.")
            continue

        norm_time = normalize_time(raw_time)
        if not norm_time:
            reject(f"Invalid or missing appointment time '{raw_time}'.")
            continue
        if not _is_clinic_hour_valid(norm_time):
            reject(f"Time '{norm_time} IST' is outside clinic operating window (08:00–20:00 IST).")
            continue

        if norm_date != raw_date or norm_time != raw_time:
            normalized_count += 1

        # 5. Status validation (never silently coerce invalid status)
        if raw_status:
            norm_status = ALLOWED_STATUS_MAP.get(raw_status.lower())
            if not norm_status:
                reject(f"Invalid status '{raw_status}'. Allowed: {', '.join(sorted(ALLOWED_STATUSES))}.")
                continue
            if norm_status != raw_status:
                normalized_count += 1
        else:
            norm_status = 'Booked'

        # 6. Duplicate detection (Appointment ID, DB slot, intra-CSV slot)
        apt_id_key = raw_apt_id.upper()
        slot_key = f"{matched_doc['id']}|{norm_date}|{norm_time}"
        pat_key = matched_pat['id'] if matched_pat else resolved_pat_name.lower()
        pat_slot_key = f"{pat_key}|{matched_doc['id']}|{norm_date}|{norm_time}"

        dup_reason = None
        dup_source = None
        if apt_id_key and (apt_id_key in existing_apt_ids or apt_id_key in seen_csv_apt_ids):
            dup_source = 'database' if apt_id_key in existing_apt_ids else 'csv'
            dup_reason = f"Duplicate appointment_id '{raw_apt_id}' ({'exists in SQLite' if dup_source == 'database' else 'duplicate in CSV'})."
        elif slot_key in existing_slot_keys or pat_slot_key in existing_pat_slot_keys:
            dup_source = 'database'
            dup_reason = f"Slot conflict: {matched_doc['name']} already scheduled at {norm_date} {norm_time} IST in SQLite."
        elif slot_key in seen_csv_slot_keys or pat_slot_key in seen_csv_pat_slot_keys:
            dup_source = 'csv'
            dup_reason = f"Duplicate slot within CSV for {matched_doc['name']} at {norm_date} {norm_time} IST."

        if dup_reason:
            duplicate_rows.append({
                'rowNumber': row_num,
                'patientName': resolved_pat_name,
                'doctorId': matched_doc['id'],
                'doctorName': matched_doc['name'],
                'department': resolved_dept,
                'date': norm_date,
                'time': norm_time,
                'source': dup_source,
                'reason': dup_reason,
            })
            continue

        if apt_id_key:
            seen_csv_apt_ids.add(apt_id_key)
        seen_csv_slot_keys.add(slot_key)
        seen_csv_pat_slot_keys.add(pat_slot_key)

        valid_rows.append({
            'rowNumber': row_num,
            'patientName': resolved_pat_name,
            'patientCode': matched_pat['code'] if matched_pat else None,
            'matchedPatientId': matched_pat['id'] if matched_pat else None,
            'requiresPatientCreation': not bool(matched_pat),
            'doctorId': matched_doc['id'],
            'doctorName': matched_doc['name'],
            'department': resolved_dept,
            'date': norm_date,
            'time': norm_time,
            'status': norm_status,
            'visitReason': visit_reason,
        })

    # Daily, department, and doctor aggregations on validated batch
    daily_agg = {}
    dept_agg = {}
    for r in valid_rows:
        daily_agg[r['date']] = daily_agg.get(r['date'], 0) + 1
        dept_agg[r['department']] = dept_agg.get(r['department'], 0) + 1

    cleaned_df = pd.DataFrame([
        {
            'patient_id': r['matchedPatientId'] or '',
            'patient_name': r['patientName'],
            'doctor_id': r['doctorId'],
            'doctor_name': r['doctorName'],
            'department': r['department'],
            'date': r['date'],
            'time': r['time'],
            'status': r['status'],
            'visit_reason': r['visitReason'],
        }
        for r in valid_rows
    ])

    summary_csv = _build_import_summary_csv(valid_rows, invalid_rows, duplicate_rows)

    return {
        'error': None,
        'timezone': 'Asia/Kolkata',
        'allowNewPatients': bool(allow_new_patients),
        'newPatientsRequiredCount': sum(1 for r in valid_rows if r.get('requiresPatientCreation')),
        'totalRows': int(len(df)),
        'validRows': valid_rows,
        'invalidRows': invalid_rows,
        'duplicateRows': duplicate_rows,
        'rejectedCount': len(invalid_rows) + len(duplicate_rows),
        'normalizedCount': normalized_count,
        'dailyAggregation': [{'date': k, 'count': v} for k, v in sorted(daily_agg.items())],
        'departmentAggregation': [{'department': k, 'count': v} for k, v in sorted(dept_agg.items())],
        'cleanedCsv': cleaned_df.to_csv(index=False) if not cleaned_df.empty else '',
        'importSummaryCsv': summary_csv,
    }
