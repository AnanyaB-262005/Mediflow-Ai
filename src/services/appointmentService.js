import { diffDays, getClinicTodayIST, normalizeDateInput, normalizeTimeInput } from '../utils/clinicHelpers';

export const appointmentService = {
  hasSlotConflict(appointments, doctorId, date, time, excludeId = null) {
    return appointments.some(
      (a) =>
        a.id !== excludeId &&
        a.doctorId === doctorId &&
        a.date === date &&
        a.time === time &&
        ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    );
  },

  buildAppointment(payload, doc) {
    const today = getClinicTodayIST();
    const lead = Math.max(0, diffDays(today, payload.date));
    return {
      id: `APT-${Math.floor(4100 + Math.random() * 5000)}`,
      patientId: payload.patientId,
      doctorId: payload.doctorId,
      department: payload.department || doc?.department || 'General Medicine',
      date: payload.date,
      time: payload.time,
      status: 'Booked',
      visitReason: payload.visitReason || 'Routine Scheduled Follow-Up',
      reminderPreference: payload.reminderPreference || 'In-App Notification',
      reminderSent: lead <= 1,
      leadTimeDays: lead,
      notes: payload.notes?.trim() || 'Scheduled via MediFlow AI desk.',
    };
  },

  previewCsvPipeline(csvText, existingAppointments, doctors, patients) {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      return {
        error: 'CSV file must include a header row and at least one data row.',
        totalRows: 0,
        validRows: [],
        invalidRows: [],
        duplicateRows: [],
        normalizedCount: 0,
      };
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const rows = lines.slice(1);
    const seenKeys = new Set(
      existingAppointments.map((a) => `${a.doctorId}|${a.date}|${a.time}`)
    );

    const validRows = [];
    const invalidRows = [];
    const duplicateRows = [];
    let normalizedCount = 0;

    rows.forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim());
      const record = {};
      headers.forEach((h, i) => {
        record[h] = cols[i] || '';
      });

      const patientName = record.patient_name || record.patient || record.name;
      const doctorName = record.doctor_name || record.doctor;
      const rawDate = record.date || record.appointment_date;
      const rawTime = record.time || record.appointment_time;
      const status = record.status || 'Booked';

      const normDate = normalizeDateInput(rawDate);
      const normTime = normalizeTimeInput(rawTime);

      if (!patientName || !normDate || !normTime) {
        invalidRows.push({
          rowNumber: idx + 2,
          patientName: patientName || 'Unknown',
          rawDate,
          rawTime,
          reason: !patientName
            ? 'Missing patient name'
            : !normDate
            ? 'Invalid/missing date'
            : 'Invalid/missing time',
        });
        return;
      }

      if (normDate !== rawDate || normTime !== rawTime) {
        normalizedCount += 1;
      }

      let matchedDoc = doctors.find(
        (d) =>
          d.name.toLowerCase().includes((doctorName || '').toLowerCase()) ||
          d.department.toLowerCase() === (record.department || '').toLowerCase()
      );
      if (!matchedDoc) matchedDoc = doctors[0];

      const dedupKey = `${matchedDoc.id}|${normDate}|${normTime}`;
      if (seenKeys.has(dedupKey)) {
        duplicateRows.push({
          rowNumber: idx + 2,
          patientName,
          doctorName: matchedDoc.name,
          date: normDate,
          time: normTime,
        });
        return;
      }
      seenKeys.add(dedupKey);

      const matchedPatient = patients.find(
        (p) => p.fullName.toLowerCase() === patientName.toLowerCase()
      );

      const validStatus = [
        'Completed',
        'Booked',
        'Confirmed',
        'Cancelled',
        'Missed',
        'Pending',
      ].includes(status)
        ? status
        : 'Booked';

      validRows.push({
        rowNumber: idx + 2,
        patientName,
        matchedPatientId: matchedPatient?.id || null,
        doctorId: matchedDoc.id,
        doctorName: matchedDoc.name,
        department: record.department || matchedDoc.department,
        date: normDate,
        time: normTime,
        status: validStatus,
        visitReason: record.visit_reason || 'Routine Scheduled Follow-Up',
      });
    });

    return {
      error: null,
      totalRows: rows.length,
      validRows,
      invalidRows,
      duplicateRows,
      normalizedCount,
    };
  },
};
