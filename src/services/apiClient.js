const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'mediflow_auth_token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;
  const token = getStoredToken();
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      (typeof data === 'object' && data?.error) ||
      `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const clinicApi = {
  getBaseUrl: () => API_BASE,
  health: () => apiRequest('/health'),
  getPublicClinicInfo: () => apiRequest('/public/clinic-info'),
  getDoctorSlots: (doctorId, date, excludeId) =>
    apiRequest(
      `/doctors/${doctorId}/slots?date=${encodeURIComponent(date)}${
        excludeId ? `&exclude_id=${encodeURIComponent(excludeId)}` : ''
      }`
    ),

  // Authentication
  adminLogin: (email, password) =>
    apiRequest('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  patientLogin: (email, password) =>
    apiRequest('/auth/patient/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  doctorLogin: (email, password) =>
    apiRequest('/auth/doctor/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  patientRegister: (payload) =>
    apiRequest('/auth/patient/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  patientForgotPassword: (email, newPassword) =>
    apiRequest('/auth/patient/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email, newPassword }),
    }),
  getMe: () => apiRequest('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    apiRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Admin Portal APIs
  bootstrap: () => apiRequest('/bootstrap'),
  markNotificationsRead: () =>
    apiRequest('/notifications/mark-read', { method: 'POST' }),
  getSettings: () => apiRequest('/settings'),
  updateSettings: (payload) =>
    apiRequest('/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  createDepartment: (payload) =>
    apiRequest('/departments', { method: 'POST', body: JSON.stringify(payload) }),
  toggleDepartment: (id) =>
    apiRequest(`/departments/${id}`, { method: 'PATCH' }),

  // Patients (Admin)
  createPatient: (payload) =>
    apiRequest('/patients', { method: 'POST', body: JSON.stringify(payload) }),
  updatePatient: (id, payload) =>
    apiRequest(`/patients/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Doctors (Admin)
  createDoctor: (payload) =>
    apiRequest('/doctors', { method: 'POST', body: JSON.stringify(payload) }),
  updateDoctor: (id, payload) =>
    apiRequest(`/doctors/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  toggleDoctorAvailability: (id, available) =>
    apiRequest(`/doctors/${id}/availability`, {
      method: 'PATCH',
      body: JSON.stringify(available === undefined ? {} : { available }),
    }),
  createDoctorPortalAccount: (doctorId, email, password) =>
    apiRequest(`/admin/doctors/${encodeURIComponent(doctorId)}/account`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  setDoctorPortalAccountStatus: (doctorId, payload) =>
    apiRequest(`/admin/doctors/${encodeURIComponent(doctorId)}/account/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getAdminScheduleRequests: (status = 'All') =>
    apiRequest(`/admin/schedule-requests?status=${encodeURIComponent(status)}`),
  decideScheduleRequest: (reqId, decision, adminNote = '') =>
    apiRequest(`/admin/schedule-requests/${encodeURIComponent(reqId)}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, adminNote }),
    }),

  // Doctor Portal Scoped APIs
  getDoctorDashboard: () => apiRequest('/doctor/dashboard'),
  getDoctorAppointments: (params = {}) => {
    const q = new URLSearchParams();
    if (params.scope) q.set('scope', params.scope);
    if (params.date) q.set('date', params.date);
    if (params.status) q.set('status', params.status);
    if (params.q) q.set('q', params.q);
    const qs = q.toString();
    return apiRequest(`/doctor/appointments${qs ? `?${qs}` : ''}`);
  },
  getDoctorAppointmentDetail: (id) =>
    apiRequest(`/doctor/appointments/${encodeURIComponent(id)}`),
  updateDoctorAppointmentStatus: (id, status, note = '') =>
    apiRequest(`/doctor/appointments/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }),
  getDoctorSchedule: (startDate = '') =>
    apiRequest(`/doctor/schedule${startDate ? `?start_date=${encodeURIComponent(startDate)}` : ''}`),
  submitDoctorScheduleRequest: (payload) =>
    apiRequest('/doctor/schedule-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDoctorNotifications: () => apiRequest('/doctor/notifications'),
  markDoctorNotificationsRead: () =>
    apiRequest('/doctor/notifications/mark-read', { method: 'POST' }),
  getDoctorProfile: () => apiRequest('/doctor/profile'),
  updateDoctorProfile: (payload) =>
    apiRequest('/doctor/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Appointments (Admin)
  createAppointment: (payload) =>
    apiRequest('/appointments', { method: 'POST', body: JSON.stringify(payload) }),
  updateAppointment: (id, payload) =>
    apiRequest(`/appointments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  cancelAppointment: (id, reason) =>
    apiRequest(`/appointments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  sendReminder: (id) =>
    apiRequest(`/appointments/${id}/reminder`, { method: 'POST' }),

  // Patient Portal Scoped APIs
  getPatientDashboard: () => apiRequest('/patient/dashboard'),
  getPatientAppointments: () => apiRequest('/patient/appointments'),
  bookPatientAppointment: (payload) =>
    apiRequest('/patient/appointments', { method: 'POST', body: JSON.stringify(payload) }),
  cancelPatientAppointment: (id, reason) =>
    apiRequest(`/patient/appointments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  reschedulePatientAppointment: (id, date, time) =>
    apiRequest(`/patient/appointments/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ date, time }),
    }),
  updatePatientProfile: (payload) =>
    apiRequest('/patient/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  markPatientNotificationsRead: () =>
    apiRequest('/patient/notifications/mark-read', { method: 'POST' }),

  // Machine Learning (Admin)
  getNoShowPredictions: () => apiRequest('/ml/no-show'),
  getNoShowAnalytics: () => apiRequest('/ml/no-show/analytics'),
  retrainMlModels: () => apiRequest('/ml/retrain', { method: 'POST' }),
  getForecast: (daysBack = 6) => apiRequest(`/ml/forecast?days_back=${daysBack}`),
  getClusters: () => apiRequest('/ml/clusters'),

  // GenAI & Reports
  chatAssistant: (query) =>
    apiRequest('/ai/chat', { method: 'POST', body: JSON.stringify({ query }) }),
  generateReport: ({ type = 'daily', fromDate = '', toDate = '', entity = 'All', save = true }) =>
    apiRequest(
      `/reports/generate?type=${encodeURIComponent(type)}&from_date=${encodeURIComponent(
        fromDate
      )}&to_date=${encodeURIComponent(toDate)}&entity=${encodeURIComponent(entity)}&save=${save}`
    ),
  getReportHistory: () => apiRequest('/reports/history'),
  getReportHistoryItem: (id) => apiRequest(`/reports/history/${encodeURIComponent(id)}`),
  exportReportCsvBlob: async ({ type = 'daily', fromDate = '', toDate = '', entity = 'All' }) => {
    const token = getStoredToken();
    const url = `${API_BASE}/reports/export?type=${encodeURIComponent(type)}&from_date=${encodeURIComponent(
      fromDate
    )}&to_date=${encodeURIComponent(toDate)}&entity=${encodeURIComponent(entity)}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Report CSV export failed.');
    return res.blob();
  },
  exportReportPdfBlob: async ({ type = 'daily', fromDate = '', toDate = '', entity = 'All' }) => {
    const token = getStoredToken();
    const url = `${API_BASE}/reports/export-pdf?type=${encodeURIComponent(type)}&from_date=${encodeURIComponent(
      fromDate
    )}&to_date=${encodeURIComponent(toDate)}&entity=${encodeURIComponent(entity)}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Report PDF export failed.');
    return res.blob();
  },

  // Data Pipeline (Admin)
  getPipelineAggregates: () => apiRequest('/pipeline/aggregates'),
  previewCsv: (csvText, allowNewPatients = false) =>
    apiRequest('/pipeline/preview', {
      method: 'POST',
      body: JSON.stringify({ csvText, allowNewPatients }),
    }),
  commitCsv: (fileName, preview, allowNewPatients = false) =>
    apiRequest('/pipeline/commit', {
      method: 'POST',
      body: JSON.stringify({ fileName, preview, allowNewPatients }),
    }),

  // Email Notifications & SMTP Monitoring (Admin)
  getAdminEmailLogs: (params = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return apiRequest(`/admin/emails${qs ? `?${qs}` : ''}`);
  },
  sendTestEmail: (recipientEmail) =>
    apiRequest('/admin/emails/test', {
      method: 'POST',
      body: JSON.stringify({ recipientEmail }),
    }),
  retryAdminEmail: (emailId) =>
    apiRequest(`/admin/emails/${encodeURIComponent(emailId)}/retry`, {
      method: 'POST',
    }),
  runReminderScheduler: () =>
    apiRequest('/admin/emails/run-reminders', {
      method: 'POST',
    }),
};
