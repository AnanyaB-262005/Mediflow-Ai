import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  User,
  UserX,
  X,
} from 'lucide-react';
import { clinicApi } from '../../services/apiClient';
import { useClinic } from '../../context/ClinicContext';
import { formatShortDate, formatTime12h } from '../../utils/clinicHelpers';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';

const SCOPES = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'previous', label: 'Previous' },
  { key: 'all', label: 'All Assigned' },
];

export default function DoctorAppointments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useClinic();

  const initialScope = searchParams.get('scope') || 'all';
  const initialAptId = searchParams.get('apt') || '';

  const [scope, setScope] = useState(
    ['today', 'upcoming', 'previous', 'all'].includes(initialScope) ? initialScope : 'all'
  );
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedApt, setSelectedApt] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [updating, setUpdating] = useState(false);

  const loadAppointments = async () => {
    setLoading(true);
    try {
      const res = await clinicApi.getDoctorAppointments({
        scope,
        date: dateFilter,
        status: statusFilter,
      });
      setAppointments(res.appointments || []);
    } catch (err) {
      addToast(err.message || 'Unable to load assigned appointments.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAppointments();
  }, [scope, dateFilter, statusFilter]);

  useEffect(() => {
    if (initialAptId) {
      openDrawer(initialAptId);
    }
  }, [initialAptId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return appointments;
    return appointments.filter(
      (a) =>
        (a.id || '').toLowerCase().includes(q) ||
        (a.patientName || '').toLowerCase().includes(q) ||
        (a.patientCode || '').toLowerCase().includes(q) ||
        (a.visitReason || '').toLowerCase().includes(q)
    );
  }, [appointments, search]);

  const openDrawer = async (aptId) => {
    setDetailLoading(true);
    setStatusNote('');
    try {
      const res = await clinicApi.getDoctorAppointmentDetail(aptId);
      setSelectedApt(res.appointment);
    } catch (err) {
      addToast(err.message || 'Unable to load appointment details.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDrawer = () => {
    setSelectedApt(null);
    if (searchParams.get('apt')) {
      searchParams.delete('apt');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const handleUpdateStatus = async (aptId, newStatus) => {
    setUpdating(true);
    try {
      const res = await clinicApi.updateDoctorAppointmentStatus(aptId, newStatus, statusNote);
      addToast(
        `Appointment ${aptId} updated to ${newStatus === 'Missed' ? 'No-Show' : newStatus}.`,
        'success'
      );
      if (selectedApt && selectedApt.id === aptId) {
        setSelectedApt(res.appointment);
      }
      setStatusNote('');
      await loadAppointments();
    } catch (err) {
      addToast(err.message || 'Unable to update appointment status.', 'error');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header & Filters */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
              My Appointments
            </h2>
            <p className="text-xs text-[#64748B]">
              Scoped strictly to appointments assigned to your doctor profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SCOPES.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setScope(s.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  scope === s.key
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-[#F7FAFA] border border-[#E2E8F0] text-[#64748B] hover:text-[#172B3A]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3 border-t border-slate-100">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient name, code, or APT ID..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div className="sm:col-span-3">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white focus:outline-none focus:border-[#0D9488]"
            >
              <option value="All">All Statuses</option>
              <option value="Booked">Booked</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Missed">No-Show (Missed)</option>
            </select>
          </div>

          <div className="sm:col-span-1 flex justify-end">
            {(dateFilter || statusFilter !== 'All' || search) && (
              <button
                type="button"
                onClick={() => {
                  setDateFilter('');
                  setStatusFilter('All');
                  setSearch('');
                }}
                className="px-3 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#64748B]">Loading appointments...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title="No matching appointments"
              description="Try clearing your date/status filter or switch to All Assigned."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F7FAFA] text-[#64748B] uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Appointment ID</th>
                  <th className="py-3 px-4 font-semibold">Date &amp; IST Time</th>
                  <th className="py-3 px-4 font-semibold">Patient</th>
                  <th className="py-3 px-4 font-semibold">Visit Type / Reason</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((apt) => {
                  const canUpdate = ['Booked', 'Confirmed', 'Pending'].includes(apt.status);
                  return (
                    <tr key={apt.id} className="hover:bg-[#F7FAFA]/70">
                      <td className="py-3 px-4 font-semibold text-[#172B3A] tabular-nums">
                        {apt.id}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <p className="font-semibold text-[#172B3A]">{formatShortDate(apt.date)}</p>
                        <p className="text-[11px] text-[#64748B]">{formatTime12h(apt.time)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#172B3A]">{apt.patientName}</p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">{apt.patientCode}</p>
                      </td>
                      <td className="py-3 px-4 text-[#64748B]">{apt.visitReason}</td>
                      <td className="py-3 px-4">
                        <StatusBadge status={apt.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canUpdate && (
                            <>
                              <button
                                type="button"
                                disabled={updating}
                                onClick={() => handleUpdateStatus(apt.id, 'Completed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold border border-emerald-200 disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Completed
                              </button>
                              <button
                                type="button"
                                disabled={updating}
                                onClick={() => handleUpdateStatus(apt.id, 'Missed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200 disabled:opacity-50"
                              >
                                <UserX className="w-3 h-3" />
                                No-Show
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => openDrawer(apt.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#172B3A] font-semibold"
                          >
                            <Eye className="w-3 h-3" />
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Administrative Appointment Details Slide-Over Drawer */}
      {(selectedApt || detailLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-[#172B3A]/40" onClick={closeDrawer} />
          <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col justify-between overflow-y-auto">
            {detailLoading && !selectedApt ? (
              <div className="p-8 text-center text-xs text-[#64748B]">
                Loading appointment details...
              </div>
            ) : (
              selectedApt && (
                <>
                  <div className="p-6 space-y-5">
                    <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <p className="text-[11px] font-semibold text-[#0D9488] uppercase">
                          Administrative Appointment Coordination
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#172B3A] mt-0.5 tabular-nums">
                          {selectedApt.id}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={closeDrawer}
                        className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100"
                        aria-label="Close appointment details"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#64748B]">Current Status</span>
                      <StatusBadge status={selectedApt.status} />
                    </div>

                    <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-4 space-y-3 text-xs">
                      <div className="flex items-center gap-2 font-bold text-[#172B3A]">
                        <User className="w-4 h-4 text-[#0D9488]" />
                        {selectedApt.patientName}
                        <span className="text-[#64748B] font-normal tabular-nums">
                          ({selectedApt.patientCode})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[#64748B] tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>{selectedApt.patientPhone || 'Not provided'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[#64748B]">
                        <Mail className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>{selectedApt.patientEmail || 'Not provided'}</span>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-[#64748B] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          Scheduled Date
                        </span>
                        <span className="font-semibold text-[#172B3A] tabular-nums">
                          {formatShortDate(selectedApt.date)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-[#64748B] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Time Slot (IST)
                        </span>
                        <span className="font-semibold text-[#172B3A] tabular-nums">
                          {formatTime12h(selectedApt.time)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-[#64748B] flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5" />
                          Department
                        </span>
                        <span className="font-semibold text-[#172B3A]">{selectedApt.department}</span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-[#64748B]">Booking Date</span>
                        <span className="font-semibold text-[#172B3A] tabular-nums">
                          {selectedApt.bookingDate || selectedApt.date}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2 border-b border-slate-100">
                        <span className="text-[#64748B]">Visit Purpose</span>
                        <span className="font-semibold text-[#172B3A] text-right max-w-[200px]">
                          {selectedApt.visitReason}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#172B3A] flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#0D9488]" />
                        Administrative Notes
                      </label>
                      <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-3 text-xs text-[#64748B] whitespace-pre-line">
                        {selectedApt.notes || 'No administrative remarks logged.'}
                      </div>
                    </div>

                    {['Booked', 'Confirmed', 'Pending'].includes(selectedApt.status) && (
                      <div className="pt-2 space-y-3 border-t border-slate-100">
                        <label className="block text-xs font-semibold text-[#172B3A]">
                          Update Administrative Check-In Status
                        </label>
                        <input
                          type="text"
                          value={statusNote}
                          onChange={(e) => setStatusNote(e.target.value)}
                          placeholder="Optional administrative check-in note..."
                          className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
                        />
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={updating}
                            onClick={() => handleUpdateStatus(selectedApt.id, 'Completed')}
                            className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Mark Completed
                          </button>
                          <button
                            type="button"
                            disabled={updating}
                            onClick={() => handleUpdateStatus(selectedApt.id, 'Missed')}
                            className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <UserX className="w-4 h-4" />
                            Mark No-Show
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-[#F7FAFA] border-t border-[#E2E8F0] text-[11px] text-[#64748B] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
                    <span>Operational &amp; Administrative Support Only – Non-Clinical System.</span>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
