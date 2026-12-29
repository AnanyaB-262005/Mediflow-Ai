import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { clinicApi } from '../../services/apiClient';
import { useClinic } from '../../context/ClinicContext';
import {
  formatDisplayDate,
  formatShortDate,
  formatTime12h,
  getClinicTodayIST,
} from '../../utils/clinicHelpers';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';

export default function PatientAppointments() {
  const navigate = useNavigate();
  const { addToast } = useClinic();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('upcoming'); // 'upcoming' | 'previous' | 'cancelled'

  const [cancelTarget, setCancelTarget] = useState(null);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [newDate, setNewDate] = useState(getClinicTodayIST());
  const [newTime, setNewTime] = useState('');
  const [openSlots, setOpenSlots] = useState([]);
  const [actionBusy, setActionBusy] = useState(false);

  const loadAppointments = useCallback(() => {
    setLoading(true);
    clinicApi
      .getPatientAppointments()
      .then((res) => setAppointments(res.appointments || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    setNewTime('');
    clinicApi
      .getDoctorSlots(rescheduleTarget.doctorId, newDate, rescheduleTarget.id)
      .then((res) => setOpenSlots(res.slots || []))
      .catch(() => setOpenSlots([]));
  }, [rescheduleTarget, newDate]);

  const today = getClinicTodayIST();
  const grouped = useMemo(() => {
    const upcoming = appointments.filter(
      (a) => a.date >= today && ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    );
    const cancelled = appointments.filter((a) => a.status === 'Cancelled');
    const previous = appointments.filter(
      (a) => a.status === 'Completed' || a.status === 'Missed' || (a.date < today && a.status !== 'Cancelled')
    );
    return { upcoming, previous, cancelled };
  }, [appointments, today]);

  const activeRows = grouped[tab] || [];

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setActionBusy(true);
    try {
      await clinicApi.cancelPatientAppointment(
        cancelTarget.id,
        'Cancelled by patient via Patient Portal.'
      );
      addToast('Appointment cancelled successfully.', 'warning');
      setCancelTarget(null);
      loadAppointments();
    } catch (err) {
      addToast(err.message || 'Unable to cancel appointment.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !newDate || !newTime) return;
    setActionBusy(true);
    try {
      await clinicApi.reschedulePatientAppointment(rescheduleTarget.id, newDate, newTime);
      addToast(`Appointment rescheduled to ${newDate} at ${formatTime12h(newTime)} IST.`, 'success');
      setRescheduleTarget(null);
      loadAppointments();
    } catch (err) {
      addToast(err.message || 'Unable to reschedule appointment.', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
              My Appointments
            </h2>
            <p className="text-xs text-[#64748B]">
              View upcoming visits, review past attendance, or reschedule/cancel slots.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/patient/book')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          Book Appointment
        </button>
      </div>

      {/* Tabs + Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 border-b border-[#E2E8F0] flex items-center gap-2 bg-[#F7FAFA]/60">
          {[
            { id: 'upcoming', label: `Upcoming (${grouped.upcoming.length})` },
            { id: 'previous', label: `Previous (${grouped.previous.length})` },
            { id: 'cancelled', label: `Cancelled (${grouped.cancelled.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-3.5 text-xs font-semibold border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#0D9488] text-[#0D9488]'
                  : 'border-transparent text-[#64748B] hover:text-[#172B3A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="p-8 text-center text-xs text-[#64748B]">Loading appointments...</p>
        ) : activeRows.length === 0 ? (
          <EmptyState
            title={`No ${tab} appointments`}
            description="Schedule a new outpatient appointment anytime using Book Appointment."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {activeRows.map((apt) => {
              const canModify =
                apt.date >= today && ['Booked', 'Confirmed', 'Pending'].includes(apt.status);
              return (
                <div
                  key={apt.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F7FAFA]/60"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-bold text-[#0D9488] tabular-nums">
                        {apt.id}
                      </span>
                      <StatusBadge status={apt.status} />
                    </div>
                    <p className="text-sm font-bold text-[#172B3A]">
                      {apt.doctorName} • {apt.department}
                    </p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {formatDisplayDate(apt.date)} at {formatTime12h(apt.time)} IST •{' '}
                      {apt.doctorRoom}
                    </p>
                    <p className="text-[11px] text-[#64748B]">{apt.visitReason}</p>
                  </div>

                  {canModify && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(apt);
                          setNewDate(apt.date >= today ? apt.date : today);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:border-[#0D9488] text-xs font-semibold text-[#172B3A]"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-[#0D9488]" />
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(apt)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cancel Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Appointment"
        subtitle={
          cancelTarget
            ? `${formatShortDate(cancelTarget.date)} at ${formatTime12h(cancelTarget.time)} IST`
            : ''
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B]"
            >
              Keep Slot
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmCancel}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              {actionBusy ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </>
        }
      >
        <p className="text-xs text-[#64748B] leading-relaxed">
          Are you sure you want to cancel your appointment with{' '}
          <strong className="text-[#172B3A]">{cancelTarget?.doctorName}</strong>? The slot will immediately reopen for other patients.
        </p>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule Appointment"
        subtitle={rescheduleTarget ? `${rescheduleTarget.doctorName} (${rescheduleTarget.department})` : ''}
        maxWidth="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!newTime || actionBusy}
              onClick={handleConfirmReschedule}
              className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-200 text-white text-xs font-semibold"
            >
              {actionBusy ? 'Saving...' : 'Confirm New Slot'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Select New Date
            </label>
            <input
              type="date"
              min={today}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-2">
              Available IST Slots
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {openSlots.map((slot) => (
                <button
                  key={slot.time}
                  type="button"
                  disabled={!slot.available}
                  onClick={() => setNewTime(slot.time)}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold tabular-nums border ${
                    !slot.available
                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                      : newTime === slot.time
                      ? 'bg-[#0D9488] border-[#0D9488] text-white'
                      : 'bg-white border-[#0D9488]/60 text-[#0D9488] hover:bg-[#CCFBF1]/40'
                  }`}
                >
                  {formatTime12h(slot.time)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
