import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Lock,
} from 'lucide-react';
import { VISIT_REASONS } from '../../data/mockClinicData';
import { clinicApi } from '../../services/apiClient';
import {
  formatDisplayDate,
  formatTime12h,
  getClinicTodayIST,
} from '../../utils/clinicHelpers';
import AvatarWithFallback from '../../components/ui/AvatarWithFallback';
import StatusBadge from '../../components/ui/StatusBadge';

const STEPS = [
  'Department',
  'Select Doctor',
  'Date & Slot',
  'Visit Details',
  'Review & Confirm',
];

export default function PatientBookAppointment() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);

  const [clinicToday, setClinicToday] = useState(getClinicTodayIST());
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [department, setDepartment] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(getClinicTodayIST());
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [time, setTime] = useState('');
  const [visitReason, setVisitReason] = useState(VISIT_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  useEffect(() => {
    clinicApi.getPublicClinicInfo().then((info) => {
      const today = info.clinicToday || getClinicTodayIST();
      setClinicToday(today);
      setDate(today);
      const depts = info.departments || [];
      setDepartments(depts);
      setDoctors(info.doctors || []);
      if (depts.length > 0) {
        setDepartment(depts[0].name);
      }
    });
  }, []);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department === department),
    [doctors, department]
  );

  useEffect(() => {
    if (deptDoctors.length > 0 && !deptDoctors.some((d) => d.id === doctorId)) {
      const firstAvail = deptDoctors.find((d) => d.available) || deptDoctors[0];
      setDoctorId(firstAvail.id);
    }
  }, [deptDoctors, doctorId]);

  useEffect(() => {
    if (!doctorId || !date) return;
    setLoadingSlots(true);
    setTime('');
    clinicApi
      .getDoctorSlots(doctorId, date)
      .then((res) => {
        setSlots(res.slots || []);
      })
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [doctorId, date]);

  const selectedDoctor = deptDoctors.find((d) => d.id === doctorId) || deptDoctors[0];

  const canNext = () => {
    if (step === 1) return Boolean(department);
    if (step === 2) return Boolean(selectedDoctor && selectedDoctor.available);
    if (step === 3) return Boolean(date && date >= clinicToday && time);
    return true;
  };

  const handleConfirm = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await clinicApi.bookPatientAppointment({
        doctorId: selectedDoctor.id,
        date,
        time,
        visitReason,
        notes,
      });
      setConfirmedBooking(res.appointment);
    } catch (err) {
      setError(err.message || 'Unable to confirm appointment. Please pick another slot.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedBooking) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#E2E8F0] shadow-card p-8 text-center space-y-5 animate-fadeIn">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
            Booking Confirmed
          </span>
          <h2 className="font-display text-xl font-bold text-[#172B3A] mt-1">
            Appointment {confirmedBooking.id} Scheduled
          </h2>
          <p className="text-xs text-[#64748B] mt-1">
            An in-app confirmation has been saved to your notification center.
          </p>
        </div>

        <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-4 text-left text-xs space-y-2">
          <div className="flex justify-between">
            <span className="text-[#64748B]">Doctor</span>
            <span className="font-bold text-[#172B3A]">{confirmedBooking.doctorName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Department &amp; Suite</span>
            <span className="font-semibold text-[#172B3A]">
              {confirmedBooking.department} • {confirmedBooking.doctorRoom}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Date &amp; Time</span>
            <span className="font-bold text-[#0D9488] tabular-nums">
              {formatDisplayDate(confirmedBooking.date)} at {formatTime12h(confirmedBooking.time)} IST
            </span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/patient/appointments')}
            className="px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
          >
            View My Appointments
          </button>
          <button
            type="button"
            onClick={() => navigate('/patient/dashboard')}
            className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#172B3A]"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fadeIn">
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
          <CalendarClock className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
            Book Outpatient Appointment
          </h2>
          <p className="text-xs text-[#64748B]">
            Step {step} of 5 • Real-time IST slot availability from clinic database
          </p>
        </div>
      </div>

      {/* Stepper */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[520px]">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const done = step > num;
            const active = step === num;
            return (
              <React.Fragment key={label}>
                <button
                  type="button"
                  onClick={() => num < step && setStep(num)}
                  className="flex items-center gap-2 text-left"
                >
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center ${
                      done || active
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-slate-100 text-[#64748B]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : num}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      done || active ? 'text-[#172B3A]' : 'text-[#64748B]'
                    }`}
                  >
                    {label}
                  </span>
                </button>
                {idx < STEPS.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-3 ${
                      step > num ? 'bg-[#0D9488]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Step Card */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-[#172B3A]">
              Step 1 — Select Outpatient Department
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {departments.map((d) => {
                const selected = department === d.name;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setDepartment(d.name);
                      setTime('');
                    }}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      selected
                        ? 'border-[#0D9488] bg-[#CCFBF1]/30 ring-1 ring-[#0D9488]'
                        : 'border-[#E2E8F0] hover:bg-[#F7FAFA]'
                    }`}
                  >
                    <p className="text-sm font-bold text-[#172B3A]">{d.name}</p>
                    <p className="text-[11px] text-[#64748B] mt-1">{d.description}</p>
                    <p className="text-[11px] font-semibold text-[#0D9488] mt-1.5">
                      {d.suiteRange}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-[#172B3A]">
              Step 2 — Select Doctor ({department})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {deptDoctors.map((doc) => {
                const selected = selectedDoctor?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    disabled={!doc.available}
                    onClick={() => setDoctorId(doc.id)}
                    className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-all ${
                      !doc.available
                        ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                        : selected
                        ? 'border-[#0D9488] bg-[#CCFBF1]/30 ring-1 ring-[#0D9488]'
                        : 'border-[#E2E8F0] hover:border-[#0D9488]/60'
                    }`}
                  >
                    <AvatarWithFallback src={doc.photo} name={doc.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#172B3A] truncate">{doc.name}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{doc.specialization}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums mt-0.5">
                        {doc.room} • {doc.shiftStart}–{doc.shiftEnd} IST
                      </p>
                      <div className="mt-1.5">
                        <StatusBadge
                          status={doc.available ? 'Available' : 'Cancelled'}
                          label={doc.available ? 'Available' : 'Unavailable'}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">
                  Step 3 — Choose Date &amp; Available IST Slot
                </h3>
                <p className="text-xs text-[#64748B]">
                  {selectedDoctor?.name} ({selectedDoctor?.room}) • Past slots are disabled
                </p>
              </div>
              <input
                type="date"
                min={clinicToday}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
              />
            </div>

            {loadingSlots ? (
              <p className="text-xs text-[#64748B] py-6 text-center">
                Checking real-time slot availability...
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5">
                {slots.map((slotObj) => {
                  const disabled = !slotObj.available;
                  const isSelected = time === slotObj.time;
                  return (
                    <button
                      key={slotObj.time}
                      type="button"
                      disabled={disabled}
                      onClick={() => setTime(slotObj.time)}
                      title={
                        slotObj.booked
                          ? 'Already booked'
                          : slotObj.inPast
                          ? 'Elapsed IST time slot'
                          : 'Available'
                      }
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold tabular-nums border transition-all flex items-center justify-center gap-1 ${
                        disabled
                          ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed line-through'
                          : isSelected
                          ? 'bg-[#0D9488] border-[#0D9488] text-white shadow-sm'
                          : 'bg-white border-[#0D9488]/60 text-[#0D9488] hover:bg-[#CCFBF1]/40'
                      }`}
                    >
                      {slotObj.booked && <Lock className="w-3 h-3 shrink-0" />}
                      {formatTime12h(slotObj.time)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-[#172B3A]">
              Step 4 — Visit Purpose &amp; Administrative Notes
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Administrative Visit Purpose
                </label>
                <select
                  value={visitReason}
                  onChange={(e) => setVisitReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
                >
                  {VISIT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Administrative Notes (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Wheelchair assistance requested at entrance."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-[#172B3A]">
              Step 5 — Review &amp; Confirm Booking
            </h3>
            <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">Department</p>
                <p className="font-bold text-[#172B3A] mt-0.5">{department}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">Doctor &amp; Suite</p>
                <p className="font-bold text-[#172B3A] mt-0.5">
                  {selectedDoctor?.name} ({selectedDoctor?.room})
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">Date &amp; Time</p>
                <p className="font-bold text-[#0D9488] mt-0.5 tabular-nums flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDisplayDate(date)} • {formatTime12h(time)} IST
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#64748B]">Visit Purpose</p>
                <p className="font-semibold text-[#172B3A] mt-0.5">{visitReason}</p>
              </div>
            </div>
          </div>
        )}

        {/* Footer Buttons */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous
          </button>

          {step < 5 ? (
            <button
              type="button"
              disabled={!canNext()}
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold"
            >
              Next Step <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Confirming...' : 'Confirm Booking'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
