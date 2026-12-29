import React, { useEffect, useState } from 'react';
import { KeyRound, Save, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClinic } from '../../context/ClinicContext';
import { DEPARTMENTS } from '../../data/mockClinicData';
import { clinicApi } from '../../services/apiClient';
import { formatShortDate } from '../../utils/clinicHelpers';
import AvatarWithFallback from '../../components/ui/AvatarWithFallback';

export default function PatientMyProfile() {
  const { user, setUser, patientProfile, setPatientProfile } = useAuth();
  const { addToast } = useClinic();

  const [form, setForm] = useState({
    email: '',
    phone: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    preferredDepartment: DEPARTMENTS[0],
  });
  const [saving, setSaving] = useState(false);

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (patientProfile) {
      setForm({
        email: patientProfile.email || user?.email || '',
        phone: patientProfile.phone || '',
        address: patientProfile.address || '',
        emergencyContactName: patientProfile.emergencyContactName || '',
        emergencyContactPhone: patientProfile.emergencyContactPhone || '',
        preferredDepartment: patientProfile.preferredDepartment || DEPARTMENTS[0],
      });
    }
  }, [patientProfile, user?.email]);

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await clinicApi.updatePatientProfile(form);
      setPatientProfile(res.patient);
      if (res.user && setUser) setUser(res.user);
      addToast('Contact information updated successfully.', 'success');
    } catch (err) {
      addToast(err.message || 'Unable to update profile.', 'error');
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
      addToast('Password updated successfully.', 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
    } catch (err) {
      addToast(err.message || 'Password update failed.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Identity Card */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AvatarWithFallback
            src={patientProfile?.avatar}
            name={patientProfile?.fullName || user?.fullName || 'Patient'}
            size="xl"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-lg font-bold text-[#172B3A]">
                {patientProfile?.fullName || user?.fullName}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#CCFBF1]/70 text-[#115E59] text-xs font-bold tabular-nums">
                {patientProfile?.code || 'PT-NEW'}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              {user?.email} • DOB {patientProfile?.dob} • Age {patientProfile?.age}
            </p>
            <p className="text-xs text-[#64748B] mt-0.5">
              Registered {patientProfile?.registeredAt ? formatShortDate(patientProfile.registeredAt) : '—'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editable Contact Form */}
        <form
          onSubmit={handleSaveContact}
          className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 space-y-4"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <User className="w-4 h-4 text-[#0D9488]" />
            <h3 className="text-sm font-bold text-[#172B3A]">Contact Information</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Registered Email Address (for appointment notifications)
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Mobile Number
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
                Preferred Department
              </label>
              <select
                value={form.preferredDepartment}
                onChange={(e) =>
                  setForm((f) => ({ ...f, preferredDepartment: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Address
              </label>
              <input
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Emergency Contact Name
              </label>
              <input
                type="text"
                value={form.emergencyContactName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, emergencyContactName: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                Emergency Contact Phone
              </label>
              <input
                type="tel"
                value={form.emergencyContactPhone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, emergencyContactPhone: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Contact Info'}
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
              onChange={(e) =>
                setPwForm((p) => ({ ...p, currentPassword: e.target.value }))
              }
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
              onChange={(e) =>
                setPwForm((p) => ({ ...p, newPassword: e.target.value }))
              }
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
            {pwSaving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
