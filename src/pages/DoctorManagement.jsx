import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { clinicApi } from '../services/apiClient';
import { DEPARTMENTS } from '../data/mockClinicData';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const EMPTY_DOC_FORM = {
  id: null,
  name: '',
  department: DEPARTMENTS[0],
  specialization: '',
  room: 'Consultation Room 101',
  phone: '+91 80 4123 1400',
  email: '',
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  shiftStart: '09:00',
  shiftEnd: '17:00',
  slotDurationMinutes: 30,
  available: true,
  dailyCapacity: 12,
};

export default function DoctorManagement() {
  const navigate = useNavigate();
  const {
    doctors,
    toggleDoctorAvailability,
    saveDoctorSchedule,
    setBookingContext,
    refreshFromBackend,
    addToast,
  } = useClinic();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_DOC_FORM);

  // Doctor Portal Account provisioning/status modal state
  const [acctModalDoc, setAcctModalDoc] = useState(null);
  const [acctForm, setAcctForm] = useState({ email: '', password: '' });
  const [acctSaving, setAcctSaving] = useState(false);

  // Admin Schedule Change Request review queue state
  const [scheduleReqs, setScheduleReqs] = useState([]);
  const [reqFilter, setReqFilter] = useState('Pending');
  const [decisionNote, setDecisionNote] = useState({});
  const [decidingId, setDecidingId] = useState('');

  const loadScheduleRequests = async () => {
    try {
      const res = await clinicApi.getAdminScheduleRequests('All');
      setScheduleReqs(res.requests || []);
    } catch {
      // Keep page functional cleanly
    }
  };

  useEffect(() => {
    loadScheduleRequests();
  }, []);

  const pendingReqCount = useMemo(
    () => scheduleReqs.filter((r) => r.status === 'Pending').length,
    [scheduleReqs]
  );

  const visibleRequests = useMemo(() => {
    if (reqFilter === 'All') return scheduleReqs;
    return scheduleReqs.filter((r) => r.status === reqFilter);
  }, [scheduleReqs, reqFilter]);

  const openAccountModal = (e, doc) => {
    e.stopPropagation();
    setAcctModalDoc(doc);
    setAcctForm({
      email: doc.portalAccount?.email || doc.email || '',
      password: '',
    });
  };

  const handleProvisionAccount = async (e) => {
    e.preventDefault();
    if (!acctModalDoc) return;
    setAcctSaving(true);
    try {
      await clinicApi.createDoctorPortalAccount(acctModalDoc.id, acctForm.email, acctForm.password);
      addToast(`Doctor Portal account created and linked for ${acctModalDoc.name}.`, 'success');
      await refreshFromBackend();
      setAcctModalDoc(null);
    } catch (err) {
      addToast(err.message || 'Unable to provision doctor portal account.', 'error');
    } finally {
      setAcctSaving(false);
    }
  };

  const handleToggleAccountStatus = async (nextActive) => {
    if (!acctModalDoc) return;
    setAcctSaving(true);
    try {
      const payload = { isActive: nextActive };
      if (acctForm.password.trim()) {
        payload.newPassword = acctForm.password.trim();
      }
      await clinicApi.setDoctorPortalAccountStatus(acctModalDoc.id, payload);
      addToast(
        `${acctModalDoc.name} portal login ${nextActive ? 'activated' : 'deactivated'}.`,
        nextActive ? 'success' : 'warning'
      );
      await refreshFromBackend();
      setAcctModalDoc(null);
    } catch (err) {
      addToast(err.message || 'Unable to update doctor account status.', 'error');
    } finally {
      setAcctSaving(false);
    }
  };

  const handleResetDoctorPassword = async (e) => {
    e.preventDefault();
    if (!acctModalDoc || acctForm.password.trim().length < 6) {
      addToast('Enter at least 6 characters for the new password.', 'error');
      return;
    }
    setAcctSaving(true);
    try {
      await clinicApi.setDoctorPortalAccountStatus(acctModalDoc.id, {
        newPassword: acctForm.password.trim(),
      });
      addToast(`Portal password updated for ${acctModalDoc.name}.`, 'success');
      setAcctForm((prev) => ({ ...prev, password: '' }));
    } catch (err) {
      addToast(err.message || 'Unable to reset password.', 'error');
    } finally {
      setAcctSaving(false);
    }
  };

  const handleDecideRequest = async (reqId, decision) => {
    setDecidingId(reqId);
    try {
      await clinicApi.decideScheduleRequest(reqId, decision, decisionNote[reqId] || '');
      addToast(`Schedule request marked ${decision}.`, decision === 'Approved' ? 'success' : 'info');
      await Promise.all([loadScheduleRequests(), refreshFromBackend()]);
    } catch (err) {
      addToast(err.message || 'Unable to submit decision.', 'error');
    } finally {
      setDecidingId('');
    }
  };

  const stats = useMemo(() => {
    const avail = doctors.filter((d) => d.available).length;
    return {
      total: doctors.length,
      available: avail,
      unavailable: doctors.length - avail,
    };
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((doc) => {
      const matchesDept = deptFilter === 'All' || doc.department === deptFilter;
      const matchesSearch =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.room.toLowerCase().includes(q);
      return matchesDept && matchesSearch;
    });
  }, [doctors, search, deptFilter]);

  const openAddModal = () => {
    setForm(EMPTY_DOC_FORM);
    setModalOpen(true);
  };

  const openEditModal = (e, doc) => {
    e.stopPropagation();
    setForm({
      id: doc.id,
      name: doc.name,
      department: doc.department,
      specialization: doc.specialization,
      room: doc.room,
      phone: doc.phone || '+91 80 4123 1000',
      email: doc.email || '',
      workingDays: [...doc.workingDays],
      shiftStart: doc.shiftStart,
      shiftEnd: doc.shiftEnd,
      slotDurationMinutes: doc.slotDurationMinutes || 30,
      available: doc.available,
      dailyCapacity: doc.dailyCapacity || 12,
    });
    setModalOpen(true);
  };

  const toggleDay = (day) => {
    setForm((prev) => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter((d) => d !== day)
        : [...prev.workingDays, day],
    }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    saveDoctorSchedule(form);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header & Summary Counts */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
                Doctors &amp; Specialists
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] font-semibold text-[#172B3A] tabular-nums">
                  {stats.total} Total Doctors
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#CCFBF1]/70 text-[#115E59] font-semibold tabular-nums">
                  {stats.available} Available Today
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[#64748B] font-semibold tabular-nums">
                  {stats.unavailable} Currently Unavailable
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Doctor
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-slate-100">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctors, rooms, or departments..."
              className="w-full pl-10 pr-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3.5 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="All">All Departments ({doctors.length})</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Doctor Cards Grid */}
      {filteredDoctors.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card">
          <EmptyState
            title="No matching doctors found"
            description="Adjust your department filter or search query, or add a new doctor schedule."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredDoctors.map((doc) => (
            <div
              key={doc.id}
              onClick={() => navigate(`/admin/doctors/${doc.id}`)}
              className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col justify-between gap-4 hover:border-[#0D9488]/60 hover:shadow-md cursor-pointer transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <AvatarWithFallback src={doc.photo} name={doc.name} size="lg" />
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#172B3A]">
                        {doc.name}
                      </h3>
                      <p className="text-xs font-semibold text-[#0D9488] mt-0.5">
                        {doc.department}
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{doc.specialization}</p>
                    </div>
                  </div>

                  {/* Live Availability Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleDoctorAvailability(doc.id);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      doc.available ? 'bg-[#0D9488]' : 'bg-slate-300'
                    }`}
                    title={doc.available ? 'Mark unavailable' : 'Mark available'}
                    aria-label={`Toggle availability for ${doc.name}`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        doc.available ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-[#64748B]">
                    <span className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Consultation Room
                    </span>
                    <span className="font-semibold text-[#172B3A]">{doc.room}</span>
                  </div>

                  <div className="flex items-center justify-between text-[#64748B]">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Working Hours
                    </span>
                    <span className="font-semibold text-[#172B3A] tabular-nums">
                      {doc.shiftStart} – {doc.shiftEnd}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[#64748B]">Working Days</span>
                    <div className="flex flex-wrap gap-1 justify-end">
                      {ALL_DAYS.map((day) => {
                        const active = doc.workingDays.includes(day);
                        return (
                          <span
                            key={day}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              active
                                ? 'bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A]'
                                : 'text-slate-300'
                            }`}
                          >
                            {day}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className="pt-3 border-t border-slate-100 space-y-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge
                    status={doc.available ? 'Available' : 'Cancelled'}
                    label={doc.available ? 'Available' : 'Unavailable'}
                  />

                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      doc.portalAccount?.hasAccount
                        ? doc.portalAccount.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-50 text-slate-500 border-slate-200'
                    }`}
                  >
                    <KeyRound className="w-2.5 h-2.5" />
                    {doc.portalAccount?.hasAccount
                      ? doc.portalAccount.isActive
                        ? 'Login Active'
                        : 'Login Inactive'
                      : 'No Portal Login'}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => openAccountModal(e, doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] font-semibold text-[#172B3A] hover:bg-[#F7FAFA]"
                  >
                    <KeyRound className="w-3 h-3 text-[#0D9488]" />
                    {doc.portalAccount?.hasAccount ? 'Account' : 'Create Login'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openEditModal(e, doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] font-semibold text-[#64748B] hover:text-[#172B3A] hover:bg-[#F7FAFA]"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                  {doc.available && (
                    <button
                      type="button"
                      onClick={() => {
                        setBookingContext({ doctorId: doc.id, department: doc.department });
                        navigate('/admin/book');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#CCFBF1]/70 text-[#115E59] hover:bg-[#CCFBF1] text-[11px] font-semibold"
                    >
                      <CalendarClock className="w-3 h-3" />
                      Book
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Admin Schedule Change Request Approvals */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#172B3A] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0D9488]" />
              Doctor Schedule Change Requests
              {pendingReqCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold tabular-nums">
                  {pendingReqCount} Pending
                </span>
              )}
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Review leave days, shift changes, and availability requests from the Doctor Portal. Existing bookings are never auto-cancelled.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['Pending', 'Approved', 'Rejected', 'All'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReqFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  reqFilter === st
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-[#F7FAFA] border border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {visibleRequests.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#64748B]">
            No schedule change requests under &ldquo;{reqFilter}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleRequests.map((req) => (
              <div key={req.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#172B3A]">{req.doctorName}</span>
                    <span className="text-[#0D9488] font-semibold">{req.department}</span>
                    <span className="px-2 py-0.5 rounded bg-[#F7FAFA] border border-[#E2E8F0] font-semibold">
                      {req.requestType.replace(/_/g, ' ')}
                    </span>
                    {req.requestedDate && (
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-semibold tabular-nums">
                        Date: {req.requestedDate}
                      </span>
                    )}
                    {req.requestedShiftStart && (
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-semibold tabular-nums">
                        {req.requestedShiftStart}–{req.requestedShiftEnd}
                      </span>
                    )}
                    {req.requestedWorkingDays && (
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-semibold">
                        Days: {req.requestedWorkingDays.join(', ')}
                      </span>
                    )}
                    <StatusBadge
                      status={
                        req.status === 'Approved'
                          ? 'Completed'
                          : req.status === 'Rejected'
                          ? 'Cancelled'
                          : 'Pending'
                      }
                      label={req.status}
                    />
                  </div>
                  <p className="text-[#64748B]">{req.reason}</p>
                  {req.conflictingAppointmentsCount > 0 && req.status === 'Pending' && (
                    <p className="text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {req.conflictingAppointmentsCount} active appointment(s) exist on {req.requestedDate} (untouched if approved).
                    </p>
                  )}
                  {req.adminNote && req.status !== 'Pending' && (
                    <p className="text-[11px] text-[#0F766E]">Review Note: {req.adminNote}</p>
                  )}
                </div>

                {req.status === 'Pending' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={decisionNote[req.id] || ''}
                      onChange={(e) =>
                        setDecisionNote((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional note..."
                      className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F7FAFA] text-xs w-44"
                    />
                    <button
                      type="button"
                      disabled={decidingId === req.id}
                      onClick={() => handleDecideRequest(req.id, 'Approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={decidingId === req.id}
                      onClick={() => handleDecideRequest(req.id, 'Rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Doctor Portal Account Provisioning / Status Modal */}
      <Modal
        open={Boolean(acctModalDoc)}
        onClose={() => setAcctModalDoc(null)}
        title={
          acctModalDoc?.portalAccount?.hasAccount
            ? `Manage Doctor Portal Account • ${acctModalDoc?.name}`
            : `Create Doctor Portal Login • ${acctModalDoc?.name}`
        }
        subtitle="Link a secure role='doctor' authentication account to this existing doctor record without creating duplicates."
        footer={null}
      >
        {acctModalDoc && !acctModalDoc.portalAccount?.hasAccount ? (
          <form onSubmit={handleProvisionAccount} className="space-y-4">
            <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-3 text-xs text-[#64748B]">
              Linked Doctor Record: <strong className="text-[#172B3A]">{acctModalDoc.id}</strong> ({acctModalDoc.department})
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Doctor Login Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                value={acctForm.email}
                onChange={(e) => setAcctForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Initial Password (min 6 chars) <span className="text-rose-500">*</span>
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={acctForm.password}
                onChange={(e) => setAcctForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Assign secure initial password"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAcctModalDoc(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={acctSaving}
                className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold disabled:opacity-50"
              >
                {acctSaving ? 'Creating...' : 'Create & Link Account'}
              </button>
            </div>
          </form>
        ) : (
          acctModalDoc && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Linked Login Email</span>
                  <span className="font-bold text-[#172B3A]">{acctModalDoc.portalAccount.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Doctor Record ID</span>
                  <span className="font-semibold text-[#172B3A] tabular-nums">{acctModalDoc.id}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#64748B]">Portal Access Status</span>
                  <StatusBadge
                    status={acctModalDoc.portalAccount.isActive ? 'Completed' : 'Cancelled'}
                    label={acctModalDoc.portalAccount.isActive ? 'Active' : 'Deactivated'}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {acctModalDoc.portalAccount.isActive ? (
                  <button
                    type="button"
                    disabled={acctSaving}
                    onClick={() => handleToggleAccountStatus(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Deactivate Doctor Login
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={acctSaving}
                    onClick={() => handleToggleAccountStatus(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Activate Doctor Login
                  </button>
                )}
              </div>

              <form onSubmit={handleResetDoctorPassword} className="pt-3 border-t border-slate-100 space-y-3">
                <label className="block text-xs font-semibold text-[#172B3A]">
                  Set / Reset Doctor Portal Password (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    minLength={6}
                    value={acctForm.password}
                    onChange={(e) => setAcctForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder="New password (min 6 chars)"
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-[#E2E8F0]"
                  />
                  <button
                    type="submit"
                    disabled={acctSaving || !acctForm.password.trim()}
                    className="px-3.5 py-2 rounded-xl bg-[#172B3A] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </div>
          )
        )}
      </Modal>

      {/* Add / Edit Doctor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Edit Doctor Schedule' : 'Add Doctor to Directory'}
        subtitle="Configure outpatient room, department, shift hours, and active working days."
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:bg-[#F7FAFA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="doctor-schedule-form"
              className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
            >
              {form.id ? 'Save Changes' : 'Add Doctor'}
            </button>
          </>
        }
      >
        <form id="doctor-schedule-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Doctor Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Dr. Rajeshwari Hegde"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Department
              </label>
              <select
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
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
                Consultation Room
              </label>
              <input
                type="text"
                value={form.room}
                onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Operational Specialization Label
            </label>
            <input
              type="text"
              value={form.specialization}
              onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))}
              placeholder="e.g., Outpatient Follow-Up Lead"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Shift Start
              </label>
              <input
                type="time"
                value={form.shiftStart}
                onChange={(e) => setForm((f) => ({ ...f, shiftStart: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] tabular-nums focus:outline-none focus:border-[#0D9488]"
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
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] tabular-nums focus:outline-none focus:border-[#0D9488]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Slot Duration
              </label>
              <select
                value={form.slotDurationMinutes || 30}
                onChange={(e) =>
                  setForm((f) => ({ ...f, slotDurationMinutes: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#0D9488]"
              >
                <option value={15}>15 mins</option>
                <option value={20}>20 mins</option>
                <option value={30}>30 mins</option>
                <option value={45}>45 mins</option>
              </select>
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
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F7FAFA]'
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
    </div>
  );
}
