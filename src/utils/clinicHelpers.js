export function getInitials(name = '') {
  return name
    .replace(/^Dr\.\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function getDayShortName(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()];
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function diffDays(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return 0;
  const [y1, m1, d1] = fromDateStr.split('-').map(Number);
  const [y2, m2, d2] = toDateStr.split('-').map(Number);
  const dt1 = new Date(y1, m1 - 1, d1);
  const dt2 = new Date(y2, m2 - 1, d2);
  return Math.round((dt2 - dt1) / (1000 * 60 * 60 * 24));
}

export function formatTime12h(time24) {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function addDaysToDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Consistent semantic colors per design spec:
 * - Confirmed: Blue
 * - Booked: Light Blue
 * - Completed / Low Risk: Green
 * - Pending / Medium Risk: Amber
 * - Cancelled / Missed / High Risk: Red
 * - Available: Teal
 */
export function getStatusBadgeStyle(status) {
  switch (status) {
    case 'Confirmed':
      return {
        bg: 'bg-blue-50 border border-blue-200',
        text: 'text-blue-700',
        dot: 'bg-blue-600',
      };
    case 'Booked':
      return {
        bg: 'bg-sky-50 border border-sky-200',
        text: 'text-sky-700',
        dot: 'bg-sky-500',
      };
    case 'Available':
      return {
        bg: 'bg-[#CCFBF1] border border-teal-300',
        text: 'text-[#115E59]',
        dot: 'bg-[#0D9488]',
      };
    case 'Completed':
    case 'Low':
    case 'Low Risk':
      return {
        bg: 'bg-emerald-50 border border-emerald-200',
        text: 'text-emerald-700',
        dot: 'bg-emerald-600',
      };
    case 'Pending':
    case 'Medium':
    case 'Medium Risk':
      return {
        bg: 'bg-amber-50 border border-amber-200',
        text: 'text-amber-700',
        dot: 'bg-amber-500',
      };
    case 'Cancelled':
    case 'Missed':
    case 'High':
    case 'High Risk':
      return {
        bg: 'bg-rose-50 border border-rose-200',
        text: 'text-rose-700',
        dot: 'bg-rose-600',
      };
    default:
      return {
        bg: 'bg-slate-100 border border-slate-200',
        text: 'text-slate-700',
        dot: 'bg-slate-500',
      };
  }
}

export function calculatePatientAttendance(patientId, appointments) {
  const patientAppts = appointments.filter((a) => a.patientId === patientId);
  const completed = patientAppts.filter((a) => a.status === 'Completed').length;
  const cancelled = patientAppts.filter((a) => a.status === 'Cancelled').length;
  const missed = patientAppts.filter((a) => a.status === 'Missed').length;
  const upcoming = patientAppts.filter((a) =>
    ['Booked', 'Confirmed', 'Pending'].includes(a.status)
  ).length;

  const terminalTotal = completed + cancelled + missed;
  const reliabilityScore =
    terminalTotal === 0 ? 100 : Math.round((completed / terminalTotal) * 100);

  return {
    total: patientAppts.length,
    completed,
    cancelled,
    missed,
    upcoming,
    terminalTotal,
    reliabilityScore,
  };
}

export function computeNoShowRisk(appointment, allAppointments) {
  const stats = calculatePatientAttendance(appointment.patientId, allAppointments);
  const attendanceRate = stats.reliabilityScore;
  const leadTime = appointment.leadTimeDays ?? 3;
  const dayOfWeek = getDayShortName(appointment.date);
  const hour = parseInt((appointment.time || '09:00').split(':')[0], 10);
  const reminderSent = Boolean(appointment.reminderSent);

  let score = 14;
  const drivers = [];

  if (leadTime >= 14) {
    score += 24;
    drivers.push({ label: `${leadTime}d Lead Time`, impact: 'high' });
  } else if (leadTime >= 7) {
    score += 12;
    drivers.push({ label: `${leadTime}d Lead Time`, impact: 'medium' });
  } else {
    score -= 4;
    drivers.push({ label: `${leadTime}d Short Lead`, impact: 'low' });
  }

  if (attendanceRate < 65) {
    score += 28;
    drivers.push({ label: `${attendanceRate}% Prior Attendance`, impact: 'high' });
  } else if (attendanceRate < 85) {
    score += 14;
    drivers.push({ label: `${attendanceRate}% Prior Attendance`, impact: 'medium' });
  } else {
    score -= 6;
    drivers.push({ label: `${attendanceRate}% High Attendance`, impact: 'low' });
  }

  if (hour >= 15) {
    score += 14;
    drivers.push({ label: `Late Slot (${formatTime12h(appointment.time)})`, impact: 'medium' });
  } else if (hour <= 11) {
    score -= 3;
    drivers.push({ label: `Morning Slot (${formatTime12h(appointment.time)})`, impact: 'low' });
  }

  if (!reminderSent) {
    score += 18;
    drivers.push({ label: 'Reminder Pending', impact: 'high' });
  } else {
    score -= 6;
    drivers.push({ label: 'Reminder Dispatched', impact: 'low' });
  }

  if (dayOfWeek === 'Mon' || dayOfWeek === 'Fri' || dayOfWeek === 'Sat') {
    score += 4;
  }

  const probability = Math.max(6, Math.min(93, Math.round(score)));
  const tier = probability >= 60 ? 'High' : probability >= 30 ? 'Medium' : 'Low';

  return {
    probability,
    tier,
    attendanceRate,
    dayOfWeek,
    drivers,
  };
}

export function normalizeDateInput(raw) {
  const s = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, mm, dd, yyyy] = slashMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return null;
}

export function normalizeTimeInput(raw) {
  const s = (raw || '').trim().toUpperCase();
  const h24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (h24) {
    return `${h24[1].padStart(2, '0')}:${h24[2]}`;
  }
  const h12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (h12) {
    let hh = parseInt(h12[1], 10);
    const mm = h12[2];
    const period = h12[3];
    if (period === 'PM' && hh < 12) hh += 12;
    if (period === 'AM' && hh === 12) hh = 0;
    return `${String(hh).padStart(2, '0')}:${mm}`;
  }
  return null;
}

export function downloadCsvFile(filename, headers, rows) {
  const escape = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
