import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { clinicApi } from '../../services/apiClient';
import Modal from '../../components/ui/Modal';

export default function PatientLogin() {
  const navigate = useNavigate();
  const { loginPatient } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forgot Password Modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetVerified, setResetVerified] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetErr, setResetErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginPatient(email.trim(), password);
      navigate('/patient/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setResetErr('');
    setResetMsg('');
    try {
      const res = await clinicApi.patientForgotPassword(
        resetEmail.trim(),
        resetVerified ? resetPassword : ''
      );
      if (res.accountVerified) {
        setResetVerified(true);
      }
      setResetMsg(res.message);
      if (resetVerified && res.ok) {
        setTimeout(() => {
          setForgotOpen(false);
          setResetVerified(false);
          setResetPassword('');
          setResetMsg('');
        }, 1800);
      }
    } catch (err) {
      setResetErr(err.message || 'Unable to verify account.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Portal Selection
        </Link>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0D9488] text-white flex items-center justify-center shadow-sm">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-[#172B3A]">
                Patient Portal Sign In
              </h1>
              <p className="text-xs text-[#64748B]">
                Book &amp; manage your Bengaluru outpatient appointments
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.in"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#172B3A]">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetVerified(false);
                    setResetMsg('');
                    setResetErr('');
                    setForgotOpen(true);
                  }}
                  className="text-xs font-semibold text-[#0D9488] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172B3A]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              {submitting ? 'Signing In...' : 'Sign In to Patient Portal'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-[#64748B]">
            <div className="flex items-center justify-between">
              <span>New to MediFlow AI?</span>
              <Link to="/patient/register" className="font-semibold text-[#0D9488] hover:underline">
                Create Patient Account →
              </Link>
            </div>
            <div className="flex items-center justify-between">
              <span>Clinic staff or doctor?</span>
              <div className="flex items-center gap-3">
                <Link to="/doctor/login" className="font-semibold text-[#0F766E] hover:underline">
                  Doctor Login →
                </Link>
                <Link to="/admin/login" className="font-semibold text-[#172B3A] hover:underline">
                  Admin Login →
                </Link>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-[#64748B] flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
          Operational &amp; Administrative Support Only – Non-Clinical System.
        </p>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Patient Password"
        subtitle="Verify your registered patient email to update your password locally."
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          {resetErr && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {resetErr}
            </div>
          )}
          {resetMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{resetMsg}</span>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1">
              Registered Email
            </label>
            <input
              type="email"
              required
              disabled={resetVerified}
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            />
          </div>
          {resetVerified && (
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1">
                New Password (min 6 characters)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0]"
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
            >
              {resetVerified ? 'Update Password' : 'Verify Email'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
