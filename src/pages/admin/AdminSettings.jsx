import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useClinic } from '../../context/ClinicContext';
import { useAuth } from '../../context/AuthContext';
import { clinicApi } from '../../services/apiClient';

export default function AdminSettings() {
  const { user } = useAuth();
  const {
    clinicSettings,
    departments,
    updateClinicSettings,
    addDepartment,
    toggleDepartment,
    addToast,
  } = useClinic();

  const [form, setForm] = useState(clinicSettings);
  const [saving, setSaving] = useState(false);

  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptSuite, setNewDeptSuite] = useState('');

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);

  // Email Notifications & SMTP Monitor state
  const [emailData, setEmailData] = useState(null);
  const [emailLoading, setEmailLoading] = useState(true);
  const [emailFilter, setEmailFilter] = useState('All');
  const [testRecipient, setTestRecipient] = useState(user?.email || '');
  const [testingEmail, setTestingEmail] = useState(false);
  const [runningScheduler, setRunningScheduler] = useState(false);
  const [retryingId, setRetryingId] = useState('');

  const loadEmailLogs = async (statusFilter = emailFilter) => {
    setEmailLoading(true);
    try {
      const res = await clinicApi.getAdminEmailLogs({ status: statusFilter, limit: 40 });
      setEmailData(res);
    } catch {
      // Keep UI functional even if logs fail temporarily
    } finally {
      setEmailLoading(false);
    }
  };

  useEffect(() => {
    loadEmailLogs(emailFilter);
  }, [emailFilter]);

  const handleSendTestEmail = async (e) => {
    e.preventDefault();
    if (!testRecipient.trim()) return;
    setTestingEmail(true);
    try {
      const res = await clinicApi.sendTestEmail(testRecipient.trim());
      const st = res.emailLog?.deliveryStatus;
      if (st === 'SENT') {
        addToast(`Test email delivered to ${testRecipient.trim()}.`, 'success');
      } else if (st === 'NOT_SENT_DEV_MODE') {
        addToast(
          'SMTP not configured: recorded safely in log as NOT_SENT_DEV_MODE (no real email sent).',
          'info'
        );
      } else {
        addToast(`Test email failed: ${res.emailLog?.failureReason || 'SMTP error'}`, 'error');
      }
      await loadEmailLogs(emailFilter);
    } catch (err) {
      addToast(err.message || 'Unable to trigger test email.', 'error');
    } finally {
      setTestingEmail(false);
    }
  };

  const handleRetryEmail = async (emailId) => {
    setRetryingId(emailId);
    try {
      const res = await clinicApi.retryAdminEmail(emailId);
      const st = res.emailLog?.deliveryStatus;
      addToast(
        st === 'SENT'
          ? 'Email retry delivered successfully.'
          : `Retry finished with status: ${st}`,
        st === 'SENT' ? 'success' : 'info'
      );
      await loadEmailLogs(emailFilter);
    } catch (err) {
      addToast(err.message || 'Retry failed.', 'error');
    } finally {
      setRetryingId('');
    }
  };

  const handleRunReminders = async () => {
    setRunningScheduler(true);
    try {
      const res = await clinicApi.runReminderScheduler();
      addToast(
        `Reminder check complete: ${res.reminders24hTriggered} (24h), ${res.reminders2hTriggered} (2h), ${res.retriesAttempted} retries.`,
        'success'
      );
      await loadEmailLogs(emailFilter);
    } catch (err) {
      addToast(err.message || 'Unable to run reminder scheduler.', 'error');
    } finally {
      setRunningScheduler(false);
    }
  };

  useEffect(() => {
    if (clinicSettings) setForm(clinicSettings);
  }, [clinicSettings]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateClinicSettings(form);
    } finally {
      setSaving(false);
    }
  };

  const handleAddDepartment = async (e) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    try {
      await addDepartment({
        name: newDeptName.trim(),
        suiteRange: newDeptSuite.trim() || 'Bengaluru Wing',
      });
      setNewDeptName('');
      setNewDeptSuite('');
    } catch (err) {
      addToast(err.message || 'Unable to add department.', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      addToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmNewPassword) {
      addToast('Passwords do not match.', 'error');
      return;
    }
    setPwSaving(true);
    try {
      await clinicApi.changePassword(pwForm.currentPassword, pwForm.newPassword);
      addToast('Admin password updated successfully.', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
    } catch (err) {
      addToast(err.message || 'Unable to update password.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#172B3A]">
              Clinic Operations Settings
            </h2>
            <p className="text-xs text-[#64748B]">
              Configure clinic profile, operating hours (IST), departments, appointment durations, and admin credentials.
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488]">
          <ShieldCheck className="w-4 h-4" />
          Persisted in SQLite
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Clinic Profile, Hours, Duration & Notifications */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#172B3A] pb-3 border-b border-slate-100">
            Clinic Details &amp; Scheduling Defaults
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Clinic Name
              </label>
              <input
                type="text"
                value={form.clinicName || ''}
                onChange={(e) => setForm((f) => ({ ...f, clinicName: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Contact Phone
              </label>
              <input
                type="text"
                value={form.phone || ''}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Clinic Address
              </label>
              <input
                type="text"
                value={form.address || ''}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Weekday Operating Hours (IST)
              </label>
              <input
                type="text"
                value={form.weekdayHours || ''}
                onChange={(e) => setForm((f) => ({ ...f, weekdayHours: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Saturday Hours (IST)
              </label>
              <input
                type="text"
                value={form.saturdayHours || ''}
                onChange={(e) => setForm((f) => ({ ...f, saturdayHours: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Default Slot Duration (Minutes)
              </label>
              <select
                value={form.defaultSlotDuration || 30}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultSlotDuration: Number(e.target.value) }))
                }
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              >
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Cancellation Notice Window (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={form.cancellationWindowHours || 12}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    cancellationWindowHours: Number(e.target.value),
                  }))
                }
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
              />
            </div>
            <div className="sm:col-span-2 pt-1">
              <label className="flex items-center gap-2.5 text-xs font-medium text-[#172B3A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.inAppRemindersEnabled)}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, inAppRemindersEnabled: e.target.checked }))
                  }
                  className="rounded border-[#E2E8F0] text-[#0D9488]"
                />
                Enable In-App Appointment Notifications &amp; Reminder Logging
              </label>
            </div>
          </div>

          <div className="pt-3 flex justify-end border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Clinic Settings'}
            </button>
          </div>
        </form>

        {/* Admin Account & Password */}
        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <KeyRound className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#172B3A]">Admin Account &amp; Password</h3>
          </div>

          <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] text-xs">
            <p className="text-[#64748B]">Signed in as</p>
            <p className="font-bold text-[#172B3A] mt-0.5">{user?.fullName}</p>
            <p className="text-[#0D9488]">{user?.email}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={pwForm.confirmNewPassword}
              onChange={(e) =>
                setPwForm((p) => ({ ...p, confirmNewPassword: e.target.value }))
              }
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>

          <button
            type="submit"
            disabled={pwSaving}
            className="w-full py-2.5 rounded-xl bg-[#172B3A] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            {pwSaving ? 'Updating...' : 'Update Admin Password'}
          </button>
        </form>
      </div>

      {/* Department Management */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#172B3A]">Department Management</h3>
          </div>

          <form onSubmit={handleAddDepartment} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              placeholder="New department name"
              className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
            <input
              type="text"
              value={newDeptSuite}
              onChange={(e) => setNewDeptSuite(e.target.value)}
              placeholder="Suite (e.g., Suite 308)"
              className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Department
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {departments.map((dept) => (
            <div
              key={dept.id}
              className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-bold text-[#172B3A]">{dept.name}</p>
                <p className="text-[11px] text-[#64748B]">{dept.suiteRange}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleDepartment(dept.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  dept.isActive
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {dept.isActive ? 'Active' : 'Paused'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Email Notifications & Automated Reminder Scheduler */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[#0D9488]" />
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Email Notifications &amp; SMTP Delivery Status
              </h3>
              <p className="text-xs text-[#64748B]">
                Automated booking confirmations, reschedules, cancellations, and 24h / 2h IST reminders. Credentials are backend-only and never exposed.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                emailData?.smtpStatus?.configured
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {emailData?.smtpStatus?.configured ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {emailData?.smtpStatus?.configured
                ? `SMTP Connected (${emailData.smtpStatus.host}:${emailData.smtpStatus.port})`
                : 'Safe Dev Mode (SMTP Not Configured)'}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                emailData?.schedulerRunning
                  ? 'bg-[#CCFBF1]/60 text-[#0F766E] border border-[#99F6E4]'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {emailData?.schedulerRunning
                ? `Scheduler Active (${emailData.pollSeconds || 60}s)`
                : 'Scheduler Paused'}
            </span>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
            <p className="text-[11px] font-semibold text-[#64748B] uppercase">Total Logged</p>
            <p className="text-xl font-bold text-[#172B3A] tabular-nums mt-0.5">
              {emailData?.summary?.total ?? 0}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <p className="text-[11px] font-semibold text-emerald-700 uppercase">Sent</p>
            <p className="text-xl font-bold text-emerald-800 tabular-nums mt-0.5">
              {emailData?.summary?.sent ?? 0}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
            <p className="text-[11px] font-semibold text-amber-700 uppercase">
              Pending / Dev Mode
            </p>
            <p className="text-xl font-bold text-amber-800 tabular-nums mt-0.5">
              {(emailData?.summary?.pending ?? 0) + (emailData?.summary?.devMode ?? 0)}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
            <p className="text-[11px] font-semibold text-rose-700 uppercase">Failed</p>
            <p className="text-xl font-bold text-rose-800 tabular-nums mt-0.5">
              {emailData?.summary?.failed ?? 0}
            </p>
          </div>
        </div>

        {/* Actions: Test Email & Manual Scheduler Trigger */}
        <div className="flex flex-wrap items-end justify-between gap-4 p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
          <form onSubmit={handleSendTestEmail} className="flex flex-wrap items-end gap-2.5 flex-1 min-w-[260px]">
            <div className="flex-1 min-w-[210px]">
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Safe Test Email Verification
              </label>
              <input
                type="email"
                required
                placeholder="admin@clinic.in"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={testingEmail}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {testingEmail ? 'Testing...' : 'Send Test Email'}
            </button>
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={runningScheduler}
              onClick={handleRunReminders}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#172B3A] disabled:opacity-60"
            >
              <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
              {runningScheduler ? 'Checking...' : 'Run 24h / 2h Check'}
            </button>
            <button
              type="button"
              onClick={() => loadEmailLogs(emailFilter)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-[#64748B]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${emailLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {['All', 'SENT', 'NOT_SENT_DEV_MODE', 'FAILED', 'PENDING'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setEmailFilter(st)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                emailFilter === st
                  ? 'bg-[#0D9488] text-white'
                  : 'bg-[#F7FAFA] text-[#64748B] border border-[#E2E8F0] hover:text-[#172B3A]'
              }`}
            >
              {st === 'NOT_SENT_DEV_MODE' ? 'Dev Mode (Not Sent)' : st}
            </button>
          ))}
        </div>

        {/* Recent Email Logs Table */}
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#F7FAFA] text-[#64748B] uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Email Type</th>
                <th className="py-2.5 px-3 font-semibold">Patient / Recipient</th>
                <th className="py-2.5 px-3 font-semibold">Appt ID</th>
                <th className="py-2.5 px-3 font-semibold">Attempt Time</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!emailData?.emails?.length ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#64748B]">
                    {emailLoading
                      ? 'Loading email delivery logs...'
                      : 'No email logs recorded for this filter yet.'}
                  </td>
                </tr>
              ) : (
                emailData.emails.map((row) => {
                  const badgeStyle =
                    row.deliveryStatus === 'SENT'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : row.deliveryStatus === 'FAILED'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200';
                  const canRetry =
                    (row.deliveryStatus === 'FAILED' || row.deliveryStatus === 'NOT_SENT_DEV_MODE') &&
                    !row.isPermanentFailure;
                  return (
                    <tr key={row.id} className="hover:bg-[#F7FAFA]/60">
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-[#172B3A]">
                          {row.emailType.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[11px] text-[#64748B] truncate max-w-[200px]">
                          {row.subject}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-[#172B3A]">{row.patientName || '—'}</p>
                        <p className="text-[11px] text-[#64748B]">{row.recipientEmail || 'No email'}</p>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-[#172B3A]">
                        {row.appointmentId || '—'}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-[#64748B]">
                        {row.attemptTime ? row.attemptTime.slice(0, 19).replace('T', ' ') : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeStyle}`}
                        >
                          {row.deliveryStatus}
                        </span>
                        {row.failureReason && (
                          <p className="text-[11px] text-rose-600 mt-1 max-w-[240px]">
                            {row.failureReason}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {canRetry ? (
                          <button
                            type="button"
                            disabled={retryingId === row.id}
                            onClick={() => handleRetryEmail(row.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#0D9488] disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {retryingId === row.id ? 'Retrying...' : 'Retry'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {row.isPermanentFailure ? 'Permanent error' : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
