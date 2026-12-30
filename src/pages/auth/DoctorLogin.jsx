import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function DoctorLogin() {
  const navigate = useNavigate();
  const { loginDoctor } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your doctor portal email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginDoctor(email.trim(), password);
      navigate('/doctor/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in. Verify your doctor portal credentials.');
    } finally {
      setSubmitting(false);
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
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-[#172B3A]">
                Doctor Portal Sign In
              </h1>
              <p className="text-xs text-[#64748B]">
                MediFlow AI Outpatient Roster &amp; Schedule Coordination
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
                Doctor Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter doctor email"
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Password
              </label>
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
              {submitting ? 'Signing In...' : 'Sign In to Doctor Portal'}
            </button>
          </form>

          <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-3 text-[11px] text-[#64748B] leading-relaxed">
            Doctor login accounts are provisioned and managed by Clinic Administration inside{' '}
            <span className="font-semibold text-[#172B3A]">Admin Portal → Doctors</span>.
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
            <Link to="/patient/login" className="font-semibold text-[#0D9488] hover:underline">
              ← Patient Login
            </Link>
            <Link to="/admin/login" className="font-semibold text-[#172B3A] hover:underline">
              Admin Login →
            </Link>
          </div>
        </div>

        <p className="text-center text-[11px] text-[#64748B] flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
          Operational &amp; Administrative Support Only – Non-Clinical System.
        </p>
      </div>
    </div>
  );
}
