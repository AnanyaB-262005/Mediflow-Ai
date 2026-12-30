import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Send,
} from 'lucide-react';
import { clinicApi } from '../../services/apiClient';
import { useClinic } from '../../context/ClinicContext';
import { addDaysToDate, formatShortDate, formatTime12h, getClinicTodayIST } from '../../utils/clinicHelpers';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function DoctorSchedule() {
  const { addToast } = useClinic();

  const [startDate, setStartDate] = useState(getClinicTodayIST());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [reqType, setReqType] = useState('UNAVAILABLE_DAY');
  const [requestedDate, setRequestedDate] = useState(addDaysToDate(getClinicTodayIST(), 1));
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [workingDays, setWorkingDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [requestedAvailable, setRequestedAvailable] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSchedule = async (dateVal = startDate) => {
    setLoading(true);
    try {
      const res = await clinicApi.getDoctorSchedule(dateVal);
      setData(res);
      if (res.doctor) {
        setShiftStart(res.doctor.shiftStart || '09:00');
        setShiftEnd(res.doctor.shiftEnd || '17:00');
        setWorkingDays(res.doctor.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
        setRequestedAvailable(!res.doctor.available);
      }
    } catch (err) {
      addToast(err.message || 'Unable to load schedule.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchedule(startDate);
  }, [startDate]);

  const toggleDay = (d) => {
    setWorkingDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
    );
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        requestType: reqType,
        requestedDate: reqType === 'UNAVAILABLE_DAY' ? requestedDate : '',
        requestedShiftStart: reqType === 'SHIFT_CHANGE' ? shiftStart : undefined,
        requestedShiftEnd: reqType === 'SHIFT_CHANGE' ? shiftEnd : undefined,
        requestedWorkingDays: reqType === 'WORKING_DAYS_CHANGE' ? workingDays : undefined,
        requestedAvailable: reqType === 'AVAILABILITY_TOGGLE' ? requestedAvailable : undefined,
        reason,
      };
      const res = await clinicApi.submitDoctorScheduleRequest(payload);
      const conflicts = res.conflictingAppointmentsCount || 0;
      addToast(
        conflicts > 0
          ? `Request submitted for Admin review. Note: ${conflicts} active booking(s) on that date remain untouched.`
          : 'Schedule change request submitted to Clinic Admin for review.',
        conflicts > 0 ? 'warning' : 'success'
      );
      setReason('');
      await loadSchedule(startDate);
    } catch (err) {
      addToast(err.message || 'Unable to submit schedule request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const doctor = data?.doctor || {};
  const daysGrid = data?.daysGrid || [];
  const requests = data?.scheduleRequests || [];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Schedule Overview Header */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
              My Weekly Schedule &amp; Availability
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#64748B]">
              <span className="font-semibold text-[#172B3A] tabular-nums">
                Shift: {doctor.shiftStart || '09:00'} – {doctor.shiftEnd || '17:00'} IST
              </span>
              <span>•</span>
              <span>Working Days: {(doctor.workingDays || []).join(', ') || '—'}</span>
              <span>•</span>
              <StatusBadge
                status={doctor.available ? 'Available' : 'Cancelled'}
                label={doctor.available ? 'Available' : 'Unavailable'}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setStartDate(addDaysToDate(startDate, -7))}
            className="p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-[#172B3A]"
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setStartDate(getClinicTodayIST())}
            className="px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setStartDate(addDaysToDate(startDate, 7))}
            className="p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-[#172B3A]"
            aria-label="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 7-Day Schedule Slot Grid */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">7-Day Slot Allocation</h3>
            <p className="text-xs text-[#64748B]">
              Booked slots show patient name; open shift slots are highlighted in teal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#0D9488]">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#CCFBF1] border border-[#0D9488]/40" />
              Open Slot
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-700">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-100 border border-sky-300" />
              Booked Slot
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-100 border border-slate-200" />
              Off-Shift / Past
            </span>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#64748B]">Loading 7-day slot matrix...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
            {daysGrid.map((day) => (
              <div
                key={day.date}
                className={`rounded-xl border p-3 space-y-2 ${
                  day.isWorkingDay ? 'border-[#E2E8F0] bg-white' : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="pb-2 border-b border-slate-100">
                  <p className="text-xs font-bold text-[#172B3A]">{day.dayShort}</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">{formatShortDate(day.date)}</p>
                  {!day.isWorkingDay && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-semibold">
                      Off Day
                    </span>
                  )}
                </div>

                <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
                  {day.slots.map((slot) => {
                    if (slot.booked && slot.appointment) {
                      return (
                        <div
                          key={slot.time}
                          className="p-2 rounded-lg bg-sky-50 border border-sky-200 text-[11px]"
                        >
                          <div className="flex items-center justify-between font-bold text-sky-900 tabular-nums">
                            <span>{formatTime12h(slot.time)}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-sky-700">
                              {slot.appointment.status}
                            </span>
                          </div>
                          <p className="text-sky-800 font-medium truncate mt-0.5">
                            {slot.appointment.patientName}
                          </p>
                        </div>
                      );
                    }
                    if (slot.available) {
                      return (
                        <div
                          key={slot.time}
                          className="px-2 py-1.5 rounded-lg bg-[#CCFBF1]/40 border border-[#0D9488]/25 text-[11px] flex items-center justify-between text-[#115E59] font-medium tabular-nums"
                        >
                          <span>{formatTime12h(slot.time)}</span>
                          <span className="text-[10px]">Open</span>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={slot.time}
                        className="px-2 py-1 rounded-lg bg-slate-100/80 text-[11px] text-slate-400 tabular-nums flex items-center justify-between"
                      >
                        <span>{formatTime12h(slot.time)}</span>
                        <span className="text-[10px]">—</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Request Schedule / Availability Change + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmitRequest}
          className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Clock className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#172B3A]">
              Request Availability / Schedule Change
            </h3>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Schedule requests require Clinic Admin approval. Pre-existing patient bookings are never automatically cancelled.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Request Type
            </label>
            <select
              value={reqType}
              onChange={(e) => setReqType(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            >
              <option value="UNAVAILABLE_DAY">Unavailable Day / Leave Request</option>
              <option value="AVAILABILITY_TOGGLE">Overall Availability Status Change</option>
              <option value="SHIFT_CHANGE">Shift Timings Change</option>
              <option value="WORKING_DAYS_CHANGE">Weekly Working Days Change</option>
            </select>
          </div>

          {reqType === 'UNAVAILABLE_DAY' && (
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Requested Date
              </label>
              <input
                type="date"
                required
                min={getClinicTodayIST()}
                value={requestedDate}
                onChange={(e) => setRequestedDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
              />
            </div>
          )}

          {reqType === 'AVAILABILITY_TOGGLE' && (
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Requested Status
              </label>
              <select
                value={String(requestedAvailable)}
                onChange={(e) => setRequestedAvailable(e.target.value === 'true')}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              >
                <option value="false">Mark Unavailable</option>
                <option value="true">Mark Available</option>
              </select>
            </div>
          )}

          {reqType === 'SHIFT_CHANGE' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                  New Shift Start
                </label>
                <input
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                  New Shift End
                </label>
                <input
                  type="time"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
                />
              </div>
            </div>
          )}

          {reqType === 'WORKING_DAYS_CHANGE' && (
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Requested Working Days
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_DAYS.map((day) => {
                  const active = workingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                        active
                          ? 'bg-[#0D9488] text-white border-[#0D9488]'
                          : 'bg-white text-[#64748B] border-[#E2E8F0]'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Administrative Reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Attending Bengaluru outpatient scheduling workshop on afternoon shift"
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? 'Submitting Request...' : 'Submit for Admin Approval'}
          </button>
        </form>

        {/* Submitted Requests History */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">My Schedule Change Requests</h3>
              <p className="text-xs text-[#64748B]">
                Live Admin approval status and coordinator notes.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#64748B] tabular-nums">
              {requests.length} Total
            </span>
          </div>

          {requests.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No schedule requests submitted"
                description="Use the form on the left to request leave days or shift updates."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((r) => (
                <div key={r.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#172B3A]">
                        {r.requestType.replace(/_/g, ' ')}
                      </span>
                      {r.requestedDate && (
                        <span className="px-2 py-0.5 rounded bg-[#F7FAFA] border border-[#E2E8F0] font-semibold tabular-nums">
                          {r.requestedDate}
                        </span>
                      )}
                      {r.requestedShiftStart && (
                        <span className="px-2 py-0.5 rounded bg-[#F7FAFA] border border-[#E2E8F0] font-semibold tabular-nums">
                          {r.requestedShiftStart}–{r.requestedShiftEnd}
                        </span>
                      )}
                    </div>
                    <StatusBadge
                      status={
                        r.status === 'Approved'
                          ? 'Completed'
                          : r.status === 'Rejected'
                          ? 'Cancelled'
                          : 'Pending'
                      }
                      label={r.status}
                    />
                  </div>
                  <p className="text-[#64748B]">{r.reason}</p>
                  {r.adminNote && (
                    <p className="text-[11px] text-[#0F766E] bg-[#CCFBF1]/30 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Admin Note: {r.adminNote}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
