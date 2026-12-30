import React, { useEffect, useState } from 'react';
import {
  Building2,
  Clock,
  KeyRound,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClinic } from '../../context/ClinicContext';
import { clinicApi } from '../../services/apiClient';
import AvatarWithFallback from '../../components/ui/AvatarWithFallback';
import StatusBadge from '../../components/ui/StatusBadge';

export default function DoctorProfile() {
  const { user, setUser, doctorProfile, setDoctorProfile } = useAuth();
  const { addToast } = useClinic();

  const [form, setForm] = useState({
    phone: '',
    email: '',
    photo: '',
  });
  const [saving, setSaving] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    clinicApi
      .getDoctorProfile()
      .then((res) => {
        if (res.doctor) {
          setDoctorProfile(res.doctor);
          setForm({
            phone: res.doctor.phone || '',
            email: res.doctor.email || '',
            photo: res.doctor.photo || '',
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await clinicApi.updateDoctorProfile(form);
      setDoctorProfile(res.doctor);
      if (res.user && setUser) setUser(res.user);
      addToast('Doctor contact details updated.', 'success');
    } catch (err) {
      addToast(err.message || 'Unable to update doctor profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword.length < 6) {
      addToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmNewPassword) {
      addToast('New passwords do not match.', 'error');
      return;
    }
    setPwSaving(true);
    try {
      await clinicApi.changePassword(pwForm.currentPassword, pwForm.newPassword);
      addToast('Password changed successfully.', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
    } catch (err) {
      addToast(err.message || 'Unable to change password.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const doc = doctorProfile || {};

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Identity Card */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AvatarWithFallback src={doc.photo} name={doc.name || user?.fullName} size="xl" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[#172B3A]">
                {doc.name || user?.fullName}
              </h2>
              <StatusBadge
                status={doc.accountActive !== false ? 'Completed' : 'Cancelled'}
                label={doc.accountActive !== false ? 'Account Active' : 'Deactivated'}
              />
            </div>
            <p className="text-xs font-semibold text-[#0D9488] mt-0.5">
              {doc.department || 'Outpatient Department'} • {doc.specialization || 'Coordinator'}
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[#64748B]">
              <span className="flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-[#0D9488]" />
                {doc.room || 'Suite'}
              </span>
              <span className="flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                {doc.shiftStart} – {doc.shiftEnd} ({(doc.workingDays || []).join(', ')})
              </span>
            </div>
          </div>
        </div>

        <StatusBadge
          status={doc.available ? 'Available' : 'Cancelled'}
          label={doc.available ? 'Available for Booking' : 'Unavailable'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Editable Personal Contact Form */}
        <form
          onSubmit={handleSaveContact}
          className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <User className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#172B3A]">Personal Contact Details</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">
                Specialization (Admin-Controlled)
              </label>
              <input
                type="text"
                readOnly
                disabled
                value={doc.specialization || ''}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-slate-50 text-[#64748B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#64748B] mb-1">
                Department &amp; Room (Admin-Controlled)
              </label>
              <input
                type="text"
                readOnly
                disabled
                value={`${doc.department || ''} • ${doc.room || ''}`}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-slate-50 text-[#64748B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Contact Phone Number
              </label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Portal Login Email Address
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Profile Photo URL (Optional)
              </label>
              <input
                type="url"
                value={form.photo}
                onChange={(e) => setForm((f) => ({ ...f, photo: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-3 text-[11px] text-[#64748B] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
            <span>
              Changes to specialization, department, consultation room, or master shift roster require Clinic Admin authorization.
            </span>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Contact Details'}
            </button>
          </div>
        </form>

        {/* Change Password */}
        <form
          onSubmit={handlePasswordChange}
          className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <KeyRound className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#172B3A]">Change Password</h3>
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
              onChange={(e) => setPwForm((p) => ({ ...p, confirmNewPassword: e.target.value }))}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>

          <button
            type="submit"
            disabled={pwSaving}
            className="w-full py-2.5 rounded-xl bg-[#172B3A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
          >
            {pwSaving ? 'Updating Password...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
