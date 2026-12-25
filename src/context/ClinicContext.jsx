import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import {
  CLINIC_TODAY,
  INITIAL_APPOINTMENTS,
  INITIAL_DOCTORS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PATIENTS,
} from '../data/mockClinicData';
import { diffDays } from '../utils/clinicHelpers';
import { patientService } from '../services/patientService';
import { doctorService } from '../services/doctorService';
import { appointmentService } from '../services/appointmentService';

const ClinicContext = createContext(null);

export function ClinicProvider({ children }) {
  const [patients, setPatients] = useState(INITIAL_PATIENTS);
  const [doctors, setDoctors] = useState(INITIAL_DOCTORS);
  const [appointments, setAppointments] = useState(INITIAL_APPOINTMENTS);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [toasts, setToasts] = useState([]);
  const [bookingContext, setBookingContext] = useState(null);
  const [activeAppointmentId, setActiveAppointmentId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [csvLogs, setCsvLogs] = useState([
    {
      id: 'csv-seed-1',
      fileName: 'december_outpatient_sync.csv',
      timestamp: '2026-12-24 18:10',
      totalRows: 18,
      validatedRows: 16,
      duplicatesRemoved: 2,
      invalidRows: 0,
      normalizedFields: 16,
      status: 'Aggregated & Synced',
    },
  ]);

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

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const openAppointmentDrawer = useCallback((appointmentId) => {
    setActiveAppointmentId(appointmentId);
  }, []);

  const closeAppointmentDrawer = useCallback(() => {
    setActiveAppointmentId(null);
  }, []);

  const registerPatient = useCallback(
    (formData) => {
      const newPatient = patientService.createPatientRecord(formData, patients.length);
      setPatients((prev) => [newPatient, ...prev]);
      addToast(`Patient ${newPatient.fullName} (${newPatient.code}) registered.`, 'success');
      pushNotification(
        'New Patient Registered',
        `${newPatient.fullName} added to ${newPatient.preferredDepartment} directory.`,
        'success'
      );
      return newPatient;
    },
    [patients.length, addToast, pushNotification]
  );

  const updatePatientNotes = useCallback(
    (patientId, adminNotes) => {
      setPatients((prev) =>
        prev.map((p) => (p.id === patientId ? { ...p, adminNotes } : p))
      );
      addToast('Administrative notes updated.', 'success');
    },
    [addToast]
  );

  const toggleDoctorAvailability = useCallback(
    (doctorId) => {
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
    [addToast]
  );

  const saveDoctorSchedule = useCallback(
    (doctorPayload) => {
      const { isNew, doctor } = doctorService.createOrUpdateDoctor(doctorPayload);
      if (!isNew) {
        setDoctors((prev) =>
          prev.map((d) => (d.id === doctor.id ? { ...d, ...doctor } : d))
        );
        addToast(`Updated profile & schedule for ${doctor.name}.`, 'success');
      } else {
        setDoctors((prev) => [...prev, doctor]);
        addToast(`Added ${doctor.name} to clinic directory.`, 'success');
        pushNotification(
          'Doctor Added to Directory',
          `${doctor.name} (${doctor.department}) added to active roster.`,
          'success'
        );
      }
      return doctor;
    },
    [addToast, pushNotification]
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
    (payload) => {
      if (hasSlotConflict(payload.doctorId, payload.date, payload.time)) {
        addToast('Slot conflict detected: this time slot is already booked.', 'error');
        return { ok: false, error: 'Slot already occupied' };
      }
      const doc = doctors.find((d) => d.id === payload.doctorId);
      const pat = patients.find((p) => p.id === payload.patientId);
      const newApt = appointmentService.buildAppointment(payload, doc);

      setAppointments((prev) => [newApt, ...prev]);
      addToast(
        `Appointment booked for ${pat?.fullName || 'Patient'} with ${doc?.name || 'Doctor'} on ${payload.date} at ${payload.time}.`,
        'success'
      );
      pushNotification(
        'Appointment Booked',
        `${pat?.fullName} • ${doc?.name} (${payload.date} ${payload.time})`,
        'success'
      );
      return { ok: true, appointment: newApt };
    },
    [doctors, patients, hasSlotConflict, addToast, pushNotification]
  );

  const rescheduleAppointment = useCallback(
    (appointmentId, newDate, newTime, newDoctorId) => {
      const existing = appointments.find((a) => a.id === appointmentId);
      if (!existing) return { ok: false };
      const targetDocId = newDoctorId || existing.doctorId;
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
                leadTimeDays: Math.max(0, diffDays(CLINIC_TODAY, newDate)),
                notes: `Rescheduled to ${newDate} ${newTime}.`,
              }
            : a
        )
      );
      addToast(
        `Rescheduled ${pat?.fullName || 'appointment'} to ${newDate} at ${newTime}.`,
        'success'
      );
      pushNotification(
        'Appointment Rescheduled',
        `${pat?.fullName} moved to ${newDate} at ${newTime}.`,
        'info'
      );
      return { ok: true };
    },
    [appointments, doctors, patients, hasSlotConflict, addToast, pushNotification]
  );

  const cancelAppointment = useCallback(
    (appointmentId, reason = 'Cancelled at administrative desk.') => {
      const existing = appointments.find((a) => a.id === appointmentId);
      const pat = patients.find((p) => p.id === existing?.patientId);
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? { ...a, status: 'Cancelled', notes: reason }
            : a
        )
      );
      addToast(`Appointment for ${pat?.fullName || 'patient'} cancelled.`, 'warning');
      pushNotification(
        'Appointment Cancelled',
        `${pat?.fullName} (${existing?.date} ${existing?.time}) marked Cancelled.`,
        'danger'
      );
    },
    [appointments, patients, addToast, pushNotification]
  );

  const updateAppointmentStatus = useCallback(
    (appointmentId, status) => {
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status } : a))
      );
      addToast(`Appointment status updated to ${status}.`, 'success');
    },
    [addToast]
  );

  const sendReminder = useCallback(
    (appointmentId) => {
      const apt = appointments.find((a) => a.id === appointmentId);
      const pat = patients.find((p) => p.id === apt?.patientId);
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? {
                ...a,
                reminderSent: true,
                status: a.status === 'Pending' ? 'Confirmed' : a.status,
              }
            : a
        )
      );
      addToast(
        `Reminder dispatched (${apt?.reminderPreference || 'SMS'}) to ${pat?.fullName || 'patient'}.`,
        'success'
      );
      pushNotification(
        'Reminder Dispatched',
        `${pat?.fullName} notified for ${apt?.date} ${apt?.time}.`,
        'success'
      );
    },
    [appointments, patients, addToast, pushNotification]
  );

  const previewCsv = useCallback(
    (csvText) => {
      return appointmentService.previewCsvPipeline(csvText, appointments, doctors, patients);
    },
    [appointments, doctors, patients]
  );

  const commitCsvImport = useCallback(
    (previewResult, fileName = 'imported_schedule.csv') => {
      if (!previewResult || previewResult.error) return null;

      const newPatients = [];
      const newAppointments = [];

      previewResult.validRows.forEach((row, idx) => {
        let pid = row.matchedPatientId;
        if (!pid) {
          const existingCreated = newPatients.find(
            (p) => p.fullName.toLowerCase() === row.patientName.toLowerCase()
          );
          if (existingCreated) {
            pid = existingCreated.id;
          } else {
            const created = patientService.createPatientRecord(
              {
                fullName: row.patientName,
                dob: '1990-01-15',
                age: 36,
                gender: 'Other',
                phone: '+1 (555) 400-1000',
                email: `${row.patientName.toLowerCase().replace(/\s+/g, '.')}@example.com`,
                emergencyContactName: 'On File',
                emergencyContactPhone: '',
                preferredDepartment: row.department,
                adminNotes: `Ingested via ${fileName}`,
                avatar: '',
              },
              patients.length + newPatients.length
            );
            newPatients.push(created);
            pid = created.id;
          }
        }

        newAppointments.push({
          id: `APT-CSV-${Date.now()}-${idx}`,
          patientId: pid,
          doctorId: row.doctorId,
          department: row.department,
          date: row.date,
          time: row.time,
          status: row.status,
          visitReason: row.visitReason,
          reminderPreference: 'SMS + Email',
          reminderSent: true,
          leadTimeDays: Math.max(1, Math.abs(diffDays(CLINIC_TODAY, row.date))),
          notes: `Imported from ${fileName}`,
        });
      });

      if (newPatients.length > 0) setPatients((prev) => [...newPatients, ...prev]);
      if (newAppointments.length > 0) setAppointments((prev) => [...newAppointments, ...prev]);

      const logEntry = {
        id: `csv-${Date.now()}`,
        fileName,
        timestamp: `${CLINIC_TODAY} ${new Date().toTimeString().slice(0, 5)}`,
        totalRows: previewResult.totalRows,
        validatedRows: previewResult.validRows.length,
        duplicatesRemoved: previewResult.duplicateRows.length,
        invalidRows: previewResult.invalidRows.length,
        normalizedFields: previewResult.normalizedCount,
        status: 'Aggregated & Synced',
      };
      setCsvLogs((prev) => [logEntry, ...prev]);
      addToast(
        `CSV Imported: ${newAppointments.length} appointments synced, ${previewResult.duplicateRows.length} duplicates skipped.`,
        'success'
      );
      pushNotification(
        'CSV Data Imported',
        `${fileName}: ${newAppointments.length} records synced to operations.`,
        'success'
      );
      return logEntry;
    },
    [patients.length, addToast, pushNotification]
  );

  const kpis = useMemo(() => {
    const todaysAppointments = appointments.filter((a) => a.date === CLINIC_TODAY);
    const activeDoctors = doctors.filter((d) => d.available);
    const cancelledAppointments = appointments.filter((a) => a.status === 'Cancelled');
    const upcomingAppointments = appointments.filter(
      (a) =>
        a.date >= CLINIC_TODAY &&
        ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    );
    const activeTodayCount = todaysAppointments.filter(
      (a) => a.status !== 'Cancelled'
    ).length;
    const capacity = Math.max(1, activeDoctors.length * 4);
    const utilizationPct = Math.min(98, Math.round((activeTodayCount / capacity) * 100) + 46);

    return {
      todayCount: todaysAppointments.length,
      totalPatients: patients.length,
      activeDoctors: activeDoctors.length,
      totalDoctors: doctors.length,
      cancelledCount: cancelledAppointments.length,
      upcomingCount: upcomingAppointments.length,
      utilizationPct,
    };
  }, [appointments, doctors, patients]);

  const value = {
    patients,
    doctors,
    appointments,
    notifications,
    toasts,
    dismissToast,
    addToast,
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
    registerPatient,
    updatePatientNotes,
    toggleDoctorAvailability,
    saveDoctorSchedule,
    bookAppointment,
    rescheduleAppointment,
    cancelAppointment,
    updateAppointmentStatus,
    sendReminder,
    previewCsv,
    commitCsvImport,
    hasSlotConflict,
  };

  return <ClinicContext.Provider value={value}>{children}</ClinicContext.Provider>;
}

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
