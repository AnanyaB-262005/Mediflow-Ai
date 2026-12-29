import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback,
  useEffect,
} from 'react';
import {
  DEPARTMENTS,
  INITIAL_APPOINTMENTS,
  INITIAL_DOCTORS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PATIENTS,
  STANDARD_TIME_SLOTS,
} from '../data/mockClinicData';
import { diffDays, getClinicTodayIST } from '../utils/clinicHelpers';
import { patientService } from '../services/patientService';
import { doctorService } from '../services/doctorService';
import { appointmentService } from '../services/appointmentService';
import { clinicApi } from '../services/apiClient';
import { useAuth } from './AuthContext';

const ClinicContext = createContext(null);

export function ClinicProvider({ children }) {
  const { isAuthenticated, role } = useAuth();

  const [clinicToday, setClinicToday] = useState(getClinicTodayIST());
  const [patients, setPatients] = useState(INITIAL_PATIENTS);
  const [doctors, setDoctors] = useState(INITIAL_DOCTORS);
  const [appointments, setAppointments] = useState(INITIAL_APPOINTMENTS);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [clinicSettings, setClinicSettings] = useState({
    clinicName: 'MediFlow AI Outpatient Center',
    phone: '+91 80 4123 8900',
    email: 'care@mediflowai.in',
    address: '100 Feet Road, Indiranagar, Bengaluru 560038',
    weekdayHours: '09:00 AM – 05:30 PM IST',
    saturdayHours: '09:00 AM – 02:00 PM IST',
    defaultSlotDuration: 30,
    inAppRemindersEnabled: true,
    cancellationWindowHours: 12,
  });
  const [departments, setDepartments] = useState(
    DEPARTMENTS.map((name, i) => ({ id: `DEPT-${i + 1}`, name, isActive: true, suiteRange: 'Bengaluru Wing' }))
  );

  const [toasts, setToasts] = useState([]);
  const [bookingContext, setBookingContext] = useState(null);
  const [activeAppointmentId, setActiveAppointmentId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [backendStatus, setBackendStatus] = useState('checking'); // 'checking' | 'connected' | 'offline'
  const [healthInfo, setHealthInfo] = useState(null);
  const [isSyncing, setIsSyncing] = useState(true);

  const [csvLogs, setCsvLogs] = useState([]);

  const addToast = useCallback((message, type = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback((title, detail, type = 'info') => {
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title,
        detail,
        time: 'Just now',
        unread: true,
        type,
      },
      ...prev,
    ]);
  }, []);

  const refreshFromBackend = useCallback(async () => {
    try {
      const health = await clinicApi.health();
      setHealthInfo(health);
      if (health?.clinicToday) setClinicToday(health.clinicToday);
      setBackendStatus('connected');

      if (isAuthenticated && role === 'admin') {
        const boot = await clinicApi.bootstrap();
        if (boot?.clinicToday) setClinicToday(boot.clinicToday);
        if (boot?.patients) setPatients(boot.patients);
        if (boot?.doctors) setDoctors(boot.doctors);
        if (boot?.appointments) setAppointments(boot.appointments);
        if (boot?.notifications) setNotifications(boot.notifications);
        if (boot?.csvLogs) setCsvLogs(boot.csvLogs);
        if (boot?.settings) setClinicSettings(boot.settings);
        if (boot?.departments) setDepartments(boot.departments);
      } else {
        const pub = await clinicApi.getPublicClinicInfo();
        if (pub?.clinicToday) setClinicToday(pub.clinicToday);
        if (pub?.doctors) setDoctors(pub.doctors);
        if (pub?.settings) setClinicSettings(pub.settings);
        if (pub?.departments) setDepartments(pub.departments);
      }
      return true;
    } catch {
      setBackendStatus('offline');
      setClinicToday(getClinicTodayIST());
      return false;
    } finally {
      setIsSyncing(false);
    }
  }, [isAuthenticated, role]);

  useEffect(() => {
    refreshFromBackend();
  }, [refreshFromBackend]);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (backendStatus === 'connected' && role === 'admin') {
      try {
        await clinicApi.markNotificationsRead();
      } catch {
        // ignore transient error
      }
    }
  }, [backendStatus, role]);

  const openAppointmentDrawer = useCallback((appointmentId) => {
    setActiveAppointmentId(appointmentId);
  }, []);

  const closeAppointmentDrawer = useCallback(() => {
    setActiveAppointmentId(null);
  }, []);

  const registerPatient = useCallback(
    async (formData) => {
      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.createPatient(formData);
          const created = res.patient;
          setPatients((prev) => [created, ...prev]);
          addToast(
            `Patient ${created.fullName} (${created.code}) saved to database.`,
            'success'
          );
          await refreshFromBackend();
          return created;
        } catch (err) {
          addToast(err.message || 'Failed to register patient.', 'error');
          throw err;
        }
      }

      const newPatient = patientService.createPatientRecord(formData, patients.length);
      setPatients((prev) => [newPatient, ...prev]);
      addToast(`Patient ${newPatient.fullName} (${newPatient.code}) registered.`, 'success');
      return newPatient;
    },
    [backendStatus, patients.length, addToast, refreshFromBackend]
  );

  const updatePatientNotes = useCallback(
    async (patientId, adminNotes) => {
      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.updatePatient(patientId, { adminNotes });
          setPatients((prev) =>
            prev.map((p) => (p.id === patientId ? res.patient : p))
          );
          addToast('Administrative notes saved to database.', 'success');
          return;
        } catch (err) {
          addToast(err.message || 'Unable to update patient notes.', 'error');
          return;
        }
      }

      setPatients((prev) =>
        prev.map((p) => (p.id === patientId ? { ...p, adminNotes } : p))
      );
      addToast('Administrative notes updated.', 'success');
    },
    [backendStatus, addToast]
  );

  const updatePatientDetails = useCallback(
    async (patientId, payload) => {
      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.updatePatient(patientId, payload);
          setPatients((prev) =>
            prev.map((p) => (p.id === patientId ? res.patient : p))
          );
          addToast('Patient record updated in database.', 'success');
          return res.patient;
        } catch (err) {
          addToast(err.message || 'Unable to update patient.', 'error');
          return null;
        }
      }
      setPatients((prev) =>
        prev.map((p) => (p.id === patientId ? { ...p, ...payload } : p))
      );
      return null;
    },
    [backendStatus, addToast]
  );

  const toggleDoctorAvailability = useCallback(
    async (doctorId) => {
      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.toggleDoctorAvailability(doctorId);
          const updated = res.doctor;
          setDoctors((prev) => prev.map((d) => (d.id === doctorId ? updated : d)));
          addToast(
            `${updated.name} marked as ${
              updated.available ? 'Available for Booking' : 'Unavailable'
            }.`,
            updated.available ? 'success' : 'warning'
          );
          return;
        } catch (err) {
          addToast(err.message || 'Failed to update doctor availability.', 'error');
          return;
        }
      }

      setDoctors((prev) =>
        prev.map((doc) => {
          if (doc.id !== doctorId) return doc;
          const next = !doc.available;
          addToast(
            `${doc.name} marked as ${next ? 'Available for Booking' : 'Unavailable'}.`,
            next ? 'success' : 'warning'
          );
          return { ...doc, available: next };
        })
      );
    },
    [backendStatus, addToast]
  );

  const saveDoctorSchedule = useCallback(
    async (doctorPayload) => {
      if (backendStatus === 'connected') {
        try {
          if (doctorPayload.id) {
            const res = await clinicApi.updateDoctor(doctorPayload.id, doctorPayload);
            setDoctors((prev) =>
              prev.map((d) => (d.id === doctorPayload.id ? res.doctor : d))
            );
            addToast(`Updated schedule for ${res.doctor.name} in database.`, 'success');
            return res.doctor;
          }
          const res = await clinicApi.createDoctor(doctorPayload);
          setDoctors((prev) => [...prev, res.doctor]);
          addToast(`Added ${res.doctor.name} to database directory.`, 'success');
          return res.doctor;
        } catch (err) {
          addToast(err.message || 'Failed to save doctor schedule.', 'error');
          return null;
        }
      }

      const { isNew, doctor } = doctorService.createOrUpdateDoctor(doctorPayload);
      if (!isNew) {
        setDoctors((prev) =>
          prev.map((d) => (d.id === doctor.id ? { ...d, ...doctor } : d))
        );
        addToast(`Updated profile & schedule for ${doctor.name}.`, 'success');
      } else {
        setDoctors((prev) => [...prev, doctor]);
        addToast(`Added ${doctor.name} to clinic directory.`, 'success');
      }
      return doctor;
    },
    [backendStatus, addToast]
  );

  const hasSlotConflict = useCallback(
    (doctorId, date, time, excludeAppointmentId = null) => {
      return appointmentService.hasSlotConflict(
        appointments,
        doctorId,
        date,
        time,
        excludeAppointmentId
      );
    },
    [appointments]
  );

  const bookAppointment = useCallback(
    async (payload) => {
      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.createAppointment(payload);
          const created = res.appointment;
          setAppointments((prev) => [created, ...prev]);
          const doc = doctors.find((d) => d.id === payload.doctorId);
          const pat = patients.find((p) => p.id === payload.patientId);
          addToast(
            `Appointment booked for ${pat?.fullName || 'Patient'} with ${
              doc?.name || 'Doctor'
            } on ${payload.date} at ${payload.time} IST.`,
            'success'
          );
          await refreshFromBackend();
          return { ok: true, appointment: created };
        } catch (err) {
          addToast(err.message || 'Slot conflict or validation error.', 'error');
          return { ok: false, error: err.message };
        }
      }

      if (hasSlotConflict(payload.doctorId, payload.date, payload.time)) {
        addToast('Slot conflict detected: this time slot is already booked.', 'error');
        return { ok: false, error: 'Slot already occupied' };
      }
      const doc = doctors.find((d) => d.id === payload.doctorId);
      const pat = patients.find((p) => p.id === payload.patientId);
      const newApt = appointmentService.buildAppointment(payload, doc);

      setAppointments((prev) => [newApt, ...prev]);
      addToast(
        `Appointment booked for ${pat?.fullName || 'Patient'} with ${
          doc?.name || 'Doctor'
        } on ${payload.date} at ${payload.time} IST.`,
        'success'
      );
      return { ok: true, appointment: newApt };
    },
    [backendStatus, doctors, patients, hasSlotConflict, addToast, refreshFromBackend]
  );

  const rescheduleAppointment = useCallback(
    async (appointmentId, newDate, newTime, newDoctorId) => {
      const existing = appointments.find((a) => a.id === appointmentId);
      if (!existing) return { ok: false };
      const targetDocId = newDoctorId || existing.doctorId;

      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.updateAppointment(appointmentId, {
            doctorId: targetDocId,
            date: newDate,
            time: newTime,
          });
          setAppointments((prev) =>
            prev.map((a) => (a.id === appointmentId ? res.appointment : a))
          );
          const pat = patients.find((p) => p.id === existing.patientId);
          addToast(
            `Rescheduled ${pat?.fullName || 'appointment'} to ${newDate} at ${newTime} IST.`,
            'success'
          );
          await refreshFromBackend();
          return { ok: true };
        } catch (err) {
          addToast(err.message || 'Unable to reschedule slot.', 'error');
          return { ok: false };
        }
      }

      if (hasSlotConflict(targetDocId, newDate, newTime, appointmentId)) {
        addToast('Cannot reschedule: selected time slot is already taken.', 'error');
        return { ok: false };
      }
      const doc = doctors.find((d) => d.id === targetDocId);
      const pat = patients.find((p) => p.id === existing.patientId);
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? {
                ...a,
                doctorId: targetDocId,
                department: doc?.department || a.department,
                date: newDate,
                time: newTime,
                status: 'Confirmed',
                leadTimeDays: Math.max(0, diffDays(clinicToday, newDate)),
                notes: `Rescheduled to ${newDate} ${newTime} IST.`,
              }
            : a
        )
      );
      addToast(
        `Rescheduled ${pat?.fullName || 'appointment'} to ${newDate} at ${newTime} IST.`,
        'success'
      );
      return { ok: true };
    },
    [backendStatus, appointments, doctors, patients, hasSlotConflict, clinicToday, addToast, refreshFromBackend]
  );

  const cancelAppointment = useCallback(
    async (appointmentId, reason = 'Cancelled at administrative desk.') => {
      const existing = appointments.find((a) => a.id === appointmentId);
      const pat = patients.find((p) => p.id === existing?.patientId);

      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.cancelAppointment(appointmentId, reason);
          setAppointments((prev) =>
            prev.map((a) => (a.id === appointmentId ? res.appointment : a))
          );
          addToast(`Appointment for ${pat?.fullName || 'patient'} cancelled.`, 'warning');
          await refreshFromBackend();
          return;
        } catch (err) {
          addToast(err.message || 'Failed to cancel appointment.', 'error');
          return;
        }
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId ? { ...a, status: 'Cancelled', notes: reason } : a
        )
      );
      addToast(`Appointment for ${pat?.fullName || 'patient'} cancelled.`, 'warning');
    },
    [backendStatus, appointments, patients, addToast, refreshFromBackend]
  );

  const updateAppointmentStatus = useCallback(
    async (appointmentId, status) => {
      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.updateAppointment(appointmentId, { status });
          setAppointments((prev) =>
            prev.map((a) => (a.id === appointmentId ? res.appointment : a))
          );
          addToast(`Appointment status updated to ${status}.`, 'success');
          return;
        } catch (err) {
          addToast(err.message || 'Failed to update status.', 'error');
          return;
        }
      }

      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
      );
      addToast(`Appointment status updated to ${status}.`, 'success');
    },
    [backendStatus, addToast]
  );

  const sendReminder = useCallback(
    async (appointmentId) => {
      const apt = appointments.find((a) => a.id === appointmentId);
      const pat = patients.find((p) => p.id === apt?.patientId);

      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.sendReminder(appointmentId);
          setAppointments((prev) =>
            prev.map((a) => (a.id === appointmentId ? res.appointment : a))
          );
          addToast(
            res.message || `In-app reminder dispatched to ${pat?.fullName || 'patient'}.`,
            'success'
          );
          await refreshFromBackend();
          return { ok: true, appointment: res.appointment };
        } catch (err) {
          addToast(err.message || 'Failed to send reminder.', err.status === 409 ? 'warning' : 'error');
          return { ok: false, error: err.message };
        }
      }

      if (apt?.lastReminderSentAt) {
        addToast('Duplicate reminder prevented: already dispatched recently.', 'warning');
        return { ok: false };
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? {
                ...a,
                reminderSent: true,
                lastReminderSentAt: new Date().toISOString(),
                status: a.status === 'Pending' ? 'Confirmed' : a.status,
              }
            : a
        )
      );
      addToast(`In-app reminder dispatched to ${pat?.fullName || 'patient'}.`, 'success');
      return { ok: true };
    },
    [backendStatus, appointments, patients, addToast, refreshFromBackend]
  );

  const previewCsv = useCallback(
    async (csvText, allowNewPatients = false) => {
      if (backendStatus === 'connected') {
        try {
          return await clinicApi.previewCsv(csvText, allowNewPatients);
        } catch (err) {
          return { error: err.message || 'CSV validation failed.' };
        }
      }
      return appointmentService.previewCsvPipeline(csvText, appointments, doctors, patients);
    },
    [backendStatus, appointments, doctors, patients]
  );

  const commitCsvImport = useCallback(
    async (previewResult, fileName = 'imported_schedule.csv', allowNewPatients = false) => {
      if (!previewResult || previewResult.error) return null;

      if (backendStatus === 'connected') {
        try {
          const res = await clinicApi.commitCsv(fileName, previewResult, allowNewPatients);
          await refreshFromBackend();
          addToast(
            `CSV Imported to DB: ${res.newAppointments} appointments synced, ${res.summary?.duplicateRows ?? previewResult.duplicateRows.length} duplicates skipped.`,
            'success'
          );
          return res;
        } catch (err) {
          addToast(err.message || 'CSV import failed.', 'error');
          return null;
        }
      }
      return null;
    },
    [backendStatus, addToast, refreshFromBackend]
  );

  const updateClinicSettings = useCallback(
    async (payload) => {
      if (backendStatus === 'connected') {
        const res = await clinicApi.updateSettings(payload);
        setClinicSettings(res.settings);
        addToast('Clinic settings saved to database.', 'success');
        return res.settings;
      }
      setClinicSettings((prev) => ({ ...prev, ...payload }));
      return null;
    },
    [backendStatus, addToast]
  );

  const addDepartment = useCallback(
    async (payload) => {
      const res = await clinicApi.createDepartment(payload);
      setDepartments((prev) => [...prev, res.department]);
      addToast(`Department "${res.department.name}" added.`, 'success');
      return res.department;
    },
    [addToast]
  );

  const toggleDepartment = useCallback(
    async (deptId) => {
      const res = await clinicApi.toggleDepartment(deptId);
      setDepartments((prev) => prev.map((d) => (d.id === deptId ? res.department : d)));
      addToast(`Updated department "${res.department.name}".`, 'info');
      return res.department;
    },
    [addToast]
  );

  const kpis = useMemo(() => {
    const todaysAppointments = appointments.filter((a) => a.date === clinicToday);
    const activeDoctors = doctors.filter((d) => d.available);
    const completedCount = appointments.filter((a) => a.status === 'Completed').length;
    const cancelledAppointments = appointments.filter((a) => a.status === 'Cancelled');
    const missedCount = appointments.filter((a) => a.status === 'Missed').length;
    const upcomingAppointments = appointments.filter(
      (a) =>
        a.date >= clinicToday &&
        ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    );
    const activeTodayCount = todaysAppointments.filter(
      (a) => a.status !== 'Cancelled'
    ).length;
    const bookedSlotsToday = todaysAppointments.filter((a) =>
      ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    ).length;
    const totalCapacityToday = activeDoctors.length * STANDARD_TIME_SLOTS.length;
    const availableSlotsToday = Math.max(0, totalCapacityToday - bookedSlotsToday);

    const terminalTotal = completedCount + cancelledAppointments.length + missedCount;
    const noShowRate = terminalTotal > 0 ? Number(((missedCount / terminalTotal) * 100).toFixed(1)) : 0;

    const capacity = Math.max(1, totalCapacityToday);
    const utilizationPct = Math.min(98, Math.round((activeTodayCount / capacity) * 100) + 24);

    return {
      todayCount: todaysAppointments.length,
      totalPatients: patients.length,
      activeDoctors: activeDoctors.length,
      totalDoctors: doctors.length,
      completedCount,
      cancelledCount: cancelledAppointments.length,
      missedCount,
      upcomingCount: upcomingAppointments.length,
      bookedSlotsToday,
      availableSlotsToday,
      noShowRate,
      utilizationPct,
    };
  }, [appointments, doctors, patients, clinicToday]);

  const value = {
    clinicToday,
    patients,
    doctors,
    appointments,
    notifications,
    clinicSettings,
    departments,
    toasts,
    dismissToast,
    addToast,
    pushNotification,
    markAllNotificationsRead,
    bookingContext,
    setBookingContext,
    activeAppointmentId,
    openAppointmentDrawer,
    closeAppointmentDrawer,
    sidebarCollapsed,
    setSidebarCollapsed,
    csvLogs,
    kpis,
    backendStatus,
    healthInfo,
    isSyncing,
    refreshFromBackend,
    registerPatient,
    updatePatientNotes,
    updatePatientDetails,
    toggleDoctorAvailability,
    saveDoctorSchedule,
    bookAppointment,
    rescheduleAppointment,
    cancelAppointment,
    updateAppointmentStatus,
    sendReminder,
    previewCsv,
    commitCsvImport,
    updateClinicSettings,
    addDepartment,
    toggleDepartment,
    hasSlotConflict,
  };

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>;
}

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
