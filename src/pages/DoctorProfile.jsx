import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Clock,
  Edit3,
  Mail,
  Phone,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { DEPARTMENTS } from '../data/mockClinicData';
import { formatShortDate, formatTime12h, getClinicTodayIST } from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function DoctorProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    clinicToday,
    doctors,
    patients,
    appointments,
    toggleDoctorAvailability,
    saveDoctorSchedule,
    openAppointmentDrawer,
    setBookingContext,
  } = useClinic();
  const todayDate = clinicToday || getClinicTodayIST();

  const doctor = useMemo(
    () => doctors.find((d) => d.id === id) || doctors[0],
    [doctors, id]
  );

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState(null);

  const upcomingAppointments = useMemo(() => {
    if (!doctor) return [];
    return appointments
      .filter(
        (a) =>
          a.doctorId === doctor.id &&
          a.date >= todayDate &&
          ['Booked', 'Confirmed', 'Pending'].includes(a.status)
      )
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, doctor, todayDate]);

  if (!doctor) {
    return (
      <EmptyState
        title="Doctor not found"
        description="Return to the Doctors directory to select an active specialist."
        action={
          <button
            type="button"
            onClick={() => navigate('/admin/doctors')}
            className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
          >
            Back to Doctors
          </button>
        }
      />
    );
  }

  const openEdit = () => {
    setForm({
      id: doctor.id,
      name: doctor.name,
      department: doctor.department,
      specialization: doctor.specialization,
      room: doctor.room,
      workingDays: [...doctor.workingDays],
      shiftStart: doctor.shiftStart,
      shiftEnd: doctor.shiftEnd,
      available: doctor.available,
    });
    setEditOpen(true);
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/doctors')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Doctors Directory
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Edit Schedule
          </button>
          <button
            type="button"
            disabled={!doctor.available}
            onClick={() => {
              setBookingContext({ doctorId: doctor.id, department: doctor.department });
              navigate('/admin/book');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold shadow-sm"
          >
            <CalendarClock className="w-4 h-4" />
            Book Slot with Doctor
          </button>
        </div>
      </div>

      {/* Doctor Identity Card */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <AvatarWithFallback src={doctor.photo} name={doctor.name} size="xl" />
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-xl font-bold text-[#172B3A]">
                {doctor.name}
              </h2>
              <StatusBadge
                status={doctor.available ? 'Available' : 'Cancelled'}
                label={doctor.available ? 'Available for Booking' : 'Unavailable'}
              />
            </div>
            <p className="text-sm font-semibold text-[#0D9488] mt-1">
              {doctor.department} • {doctor.specialization}
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-2.5 text-xs text-[#64748B]">
              <span className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#0D9488]" />
                {doctor.room}
              </span>
              <span className="flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                {doctor.shiftStart} – {doctor.shiftEnd}
              </span>
              <span className="flex items-center gap-1.5 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#0D9488]" />
                {doctor.phone || '+91 80 4123 1000'}
              </span>
              <span className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#0D9488]" />
                {doctor.email || 'desk@mediflowai.in'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Availability Toggle Card */}
        <div className="p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-bold text-[#172B3A]">Booking Availability</p>
            <p className="text-[11px] text-[#64748B]">
              Updates Calendar &amp; Booking live
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleDoctorAvailability(doctor.id)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              doctor.available ? 'bg-[#0D9488]' : 'bg-slate-300'
            }`}
            aria-label="Toggle availability"
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                doctor.available ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Weekly Schedule + Upcoming Appointments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#172B3A]">Weekly Outpatient Schedule</h3>
          <div className="space-y-2">
            {ALL_DAYS.map((day) => {
              const active = doctor.workingDays.includes(day);
              return (
                <div
                  key={day}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs ${
                    active
                      ? 'bg-[#F7FAFA] border-[#E2E8F0] text-[#172B3A]'
                      : 'bg-slate-50/50 border-slate-100 text-slate-400'
                  }`}
                >
                  <span className="font-bold">{day}</span>
                  <span className="tabular-nums font-medium">
                    {active ? `${doctor.shiftStart} – ${doctor.shiftEnd} (${doctor.room})` : 'Off Duty'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Upcoming Appointments ({upcomingAppointments.length})
              </h3>
              <p className="text-xs text-[#64748B]">
                Click any appointment to open management drawer
              </p>
            </div>
          </div>

          {upcomingAppointments.length === 0 ? (
            <EmptyState
              title="No upcoming bookings"
              description="This doctor currently has no active upcoming appointments."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Visit Reason</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {upcomingAppointments.map((apt) => {
                    const pat = patients.find((p) => p.id === apt.patientId);
                    return (
                      <tr
                        key={apt.id}
                        onClick={() => openAppointmentDrawer(apt.id)}
                        className="hover:bg-[#F7FAFA] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          <p className="font-semibold text-[#172B3A]">
                            {formatShortDate(apt.date)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {formatTime12h(apt.time)}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <AvatarWithFallback
                              src={pat?.avatar}
                              name={pat?.fullName || 'Patient'}
                              size="xs"
                            />
                            <span className="font-semibold text-[#172B3A]">
                              {pat?.fullName || apt.patientId}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#64748B]">{apt.visitReason}</td>
                        <td className="py-3 px-4">
                          <StatusBadge status={apt.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Edit Modal */}
      {form && (
        <Modal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          title="Edit Doctor Schedule"
          footer={
            <>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="edit-doc-profile-form"
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
              >
                Save Schedule
              </button>
            </>
          }
        >
          <form
            id="edit-doc-profile-form"
            onSubmit={(e) => {
              e.preventDefault();
              saveDoctorSchedule(form);
              setEditOpen(false);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                  Department
                </label>
                <select
                  value={form.department}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0]"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                  Room
                </label>
                <input
                  type="text"
                  value={form.room}
                  onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                  Shift Start
                </label>
                <input
                  type="time"
                  value={form.shiftStart}
                  onChange={(e) => setForm((f) => ({ ...f, shiftStart: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                  Shift End
                </label>
                <input
                  type="time"
                  value={form.shiftEnd}
                  onChange={(e) => setForm((f) => ({ ...f, shiftEnd: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Working Days
              </label>
              <div className="flex flex-wrap gap-2">
                {ALL_DAYS.map((day) => {
                  const selected = form.workingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          workingDays: prev.workingDays.includes(day)
                            ? prev.workingDays.filter((x) => x !== day)
                            : [...prev.workingDays, day],
                        }))
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                        selected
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
          </form>
        </Modal>
      )}
    </div>
  );
}

