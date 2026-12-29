import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import {
  calculatePatientAttendance,
  formatShortDate,
  formatTime12h,
} from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';

export default function PatientProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    patients,
    doctors,
    appointments,
    updatePatientNotes,
    openAppointmentDrawer,
    setBookingContext,
  } = useClinic();

  const patient = useMemo(
    () => patients.find((p) => p.id === id) || patients[0],
    [patients, id]
  );

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'history' | 'upcoming' | 'notes'
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');

  useEffect(() => {
    if (patient) {
      setNotesDraft(patient.adminNotes || '');
      setEditingNotes(false);
    }
  }, [patient]);

  const attendance = useMemo(() => {
    if (!patient) {
      return {
        total: 0,
        completed: 0,
        cancelled: 0,
        missed: 0,
        upcoming: 0,
        reliabilityScore: 100,
      };
    }
    return calculatePatientAttendance(patient.id, appointments);
  }, [patient, appointments]);

  const allVisits = useMemo(() => {
    if (!patient) return [];
    return appointments
      .filter((a) => a.patientId === patient.id)
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [patient, appointments]);

  const upcomingVisits = useMemo(
    () => allVisits.filter((v) => ['Booked', 'Confirmed', 'Pending'].includes(v.status)),
    [allVisits]
  );

  const pastVisits = useMemo(
    () => allVisits.filter((v) => ['Completed', 'Cancelled', 'Missed'].includes(v.status)),
    [allVisits]
  );

  if (!patient) {
    return (
      <EmptyState
        title="Patient not found"
        description="Return to the Patients directory to select a valid patient record."
        action={
          <button
            type="button"
            onClick={() => navigate('/admin/patients')}
            className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
          >
            Back to Patients
          </button>
        }
      />
    );
  }

  // Semi-circle gauge
  const radius = 56;
  const circumference = Math.PI * radius;
  const dashOffset = circumference - (attendance.reliabilityScore / 100) * circumference;
  const gaugeColor =
    attendance.reliabilityScore >= 80
      ? '#0D9488'
      : attendance.reliabilityScore >= 60
      ? '#F59E0B'
      : '#EF4444';

  const renderVisitTable = (visits, emptyTitle, emptyDesc) => {
    if (visits.length === 0) {
      return <EmptyState title={emptyTitle} description={emptyDesc} />;
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              <th className="py-3 px-4">Appointment ID</th>
              <th className="py-3 px-4">Date &amp; Time</th>
              <th className="py-3 px-4">Doctor &amp; Desk</th>
              <th className="py-3 px-4">Visit Reason</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {visits.map((v) => {
              const doc = doctors.find((d) => d.id === v.doctorId);
              return (
                <tr
                  key={v.id}
                  onClick={() => openAppointmentDrawer(v.id)}
                  className="hover:bg-[#F7FAFA] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-semibold text-[#0D9488] tabular-nums">
                    {v.id}
                  </td>
                  <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                    <p className="font-semibold text-[#172B3A]">{formatShortDate(v.date)}</p>
                    <p className="text-[11px] text-[#64748B]">{formatTime12h(v.time)}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#172B3A]">{doc?.name}</p>
                    <p className="text-[11px] text-[#64748B]">{v.department}</p>
                  </td>
                  <td className="py-3 px-4 text-[#64748B]">{v.visitReason}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status={v.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Top Breadcrumb Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/patients')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Patients Directory
        </button>

        <div className="flex items-center gap-2.5">
          <select
            value={patient.id}
            onChange={(e) => navigate(`/admin/patients/${e.target.value}`)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.code})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setBookingContext({
                patientId: patient.id,
                department: patient.preferredDepartment,
              });
              navigate('/admin/book');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <CalendarClock className="w-4 h-4" />
            Book Appointment
          </button>
        </div>
      </div>

      {/* Patient Identity Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <AvatarWithFallback src={patient.avatar} name={patient.fullName} size="xl" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl font-bold text-[#172B3A]">
                {patient.fullName}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#CCFBF1]/70 text-[#115E59] text-[11px] font-bold tabular-nums">
                {patient.code}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              {patient.gender} • Age{' '}
              <span className="font-semibold text-[#172B3A] tabular-nums">{patient.age}</span> • DOB{' '}
              <span className="tabular-nums">{patient.dob}</span> • Registered{' '}
              <span className="tabular-nums">{formatShortDate(patient.registeredAt)}</span>
            </p>
            <p className="text-xs font-semibold text-[#0D9488] mt-1">
              Preferred Department: {patient.preferredDepartment}
            </p>
          </div>
        </div>

        {/* Mini Attendance Reliability Summary */}
        <div className="flex items-center gap-5 bg-[#F7FAFA] border border-[#E2E8F0] rounded-xl px-5 py-3">
          <svg width="130" height="78" viewBox="0 0 160 96" className="overflow-visible shrink-0">
            <path
              d="M 22 82 A 58 58 0 0 1 138 82"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 22 82 A 58 58 0 0 1 138 82"
              fill="none"
              stroke={gaugeColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
            <text
              x="80"
              y="72"
              textAnchor="middle"
              className="fill-[#172B3A] font-bold text-2xl tabular-nums"
            >
              {attendance.reliabilityScore}%
            </text>
          </svg>
          <div>
            <p className="text-xs font-bold text-[#172B3A]">Attendance Reliability</p>
            <p className="text-[11px] text-[#64748B] mt-0.5 max-w-[190px]">
              Calculated strictly from past appointment attendance records.
            </p>
          </div>
        </div>
      </div>

      {/* 4 Profile Tabs */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 border-b border-[#E2E8F0] flex items-center gap-1 overflow-x-auto bg-[#F7FAFA]/60">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'history', label: `Appointment History (${pastVisits.length})` },
            { id: 'upcoming', label: `Upcoming Appointments (${upcomingVisits.length})` },
            { id: 'notes', label: 'Administrative Notes' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'border-[#0D9488] text-[#0D9488]'
                  : 'border-transparent text-[#64748B] hover:text-[#172B3A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <h3 className="text-sm font-bold text-[#172B3A]">Contact &amp; Emergency Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">Phone</p>
                    <p className="font-semibold text-[#172B3A] tabular-nums">{patient.phone}</p>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">Email</p>
                    <p className="font-semibold text-[#172B3A] truncate">{patient.email}</p>
                  </div>
                </div>
                <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">Address</p>
                    <p className="font-semibold text-[#172B3A]">
                      {patient.address || 'On File'}
                    </p>
                  </div>
                </div>
                <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] flex items-center gap-3">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">
                      Emergency Contact
                    </p>
                    <p className="font-semibold text-[#172B3A]">{patient.emergencyContact}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <h3 className="text-sm font-bold text-[#172B3A]">Appointment Statistics</h3>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-2xl font-bold text-emerald-700 tabular-nums">
                    {attendance.completed}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-700">Completed</p>
                </div>
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-2xl font-bold text-blue-700 tabular-nums">
                    {attendance.upcoming}
                  </p>
                  <p className="text-[11px] font-semibold text-blue-700">Upcoming</p>
                </div>
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-2xl font-bold text-amber-700 tabular-nums">
                    {attendance.cancelled}
                  </p>
                  <p className="text-[11px] font-semibold text-amber-700">Cancelled</p>
                </div>
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                  <p className="text-2xl font-bold text-rose-700 tabular-nums">
                    {attendance.missed}
                  </p>
                  <p className="text-[11px] font-semibold text-rose-700">Missed</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Appointment History */}
        {activeTab === 'history' &&
          renderVisitTable(
            pastVisits,
            'No past appointments',
            'Completed, cancelled, and missed visits for this patient will appear here.'
          )}

        {/* Tab 3: Upcoming Appointments */}
        {activeTab === 'upcoming' &&
          renderVisitTable(
            upcomingVisits,
            'No upcoming appointments',
            'Use Book Appointment above to schedule a new outpatient slot.'
          )}

        {/* Tab 4: Administrative Notes */}
        {activeTab === 'notes' && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">
                  Administrative Scheduling &amp; Accessibility Notes
                </h3>
                <p className="text-xs text-[#64748B]">
                  Restricted to operational preferences (reminder channels, arrival preferences, accessibility).
                </p>
              </div>
              {!editingNotes ? (
                <button
                  type="button"
                  onClick={() => setEditingNotes(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#0D9488] hover:bg-[#F7FAFA]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Notes
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    updatePatientNotes(patient.id, notesDraft);
                    setEditingNotes(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Changes
                </button>
              )}
            </div>

            {editingNotes ? (
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                className="w-full p-3.5 text-sm rounded-xl border border-[#0D9488] focus:outline-none"
              />
            ) : (
              <div className="p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] text-xs text-[#172B3A] leading-relaxed">
                {patient.adminNotes || 'No administrative notes recorded yet.'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
