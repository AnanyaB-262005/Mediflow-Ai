import React from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { CLINIC_BANNER_IMAGE } from '../../data/mockClinicData';
import { formatDisplayDate, getClinicTodayIST } from '../../utils/clinicHelpers';

export default function PortalLanding() {
  const navigate = useNavigate();
  const { isAuthenticated, role, authLoading } = useAuth();

  if (!authLoading && isAuthenticated) {
    const dest =
      role === 'admin'
        ? '/admin/dashboard'
        : role === 'doctor'
        ? '/doctor/dashboard'
        : '/patient/dashboard';
    return <Navigate to={dest} replace />;
  }

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex flex-col justify-between">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#E2E8F0] px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0D9488] text-white flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-[#172B3A]">
                MediFlow AI
              </h1>
              <p className="text-xs text-[#64748B]">
                Outpatient Clinic Operations &amp; Appointment Portal • Bengaluru (IST)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block text-xs font-medium text-[#64748B] tabular-nums">
              {formatDisplayDate(getClinicTodayIST())}
            </span>
            <button
              type="button"
              onClick={() => navigate('/patient/login')}
              className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
            >
              Patient Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/doctor/login')}
              className="px-3.5 py-2 rounded-xl border border-[#0D9488]/40 bg-[#CCFBF1]/40 hover:bg-[#CCFBF1]/70 text-xs font-semibold text-[#115E59]"
            >
              Doctor Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/login')}
              className="px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm"
            >
              Admin Portal
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-5xl w-full space-y-8">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#CCFBF1]/70 text-[#115E59] text-xs font-semibold w-fit">
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                Operational &amp; Administrative Support Only – Non-Clinical System.
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#172B3A] leading-tight">
                Seamless Outpatient Scheduling &amp; Clinic Operations
              </h2>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Choose your dedicated portal below. Patients can register, book real-time available IST slots, and manage upcoming visits. Clinic administrators can coordinate schedules, attendance intelligence, demand forecasting, and operational reports.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                {/* Patient Card */}
                <div
                  onClick={() => navigate('/patient/login')}
                  className="rounded-xl border border-[#E2E8F0] hover:border-[#0D9488]/60 hover:shadow-sm bg-[#F7FAFA] p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all text-left"
                >
                  <div>
                    <div className="w-9 h-9 rounded-xl bg-[#CCFBF1] text-[#0D9488] flex items-center justify-center mb-3">
                      <CalendarClock className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-bold text-base text-[#172B3A]">
                      Patient Portal
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">
                      Book appointments, check doctor availability, receive reminders, and manage your profile.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('/patient/login');
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      Patient Login <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('/patient/register');
                      }}
                      className="w-full py-2 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#172B3A] text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#0D9488]" />
                      New Registration
                    </button>
                  </div>
                </div>

                {/* Doctor Card */}
                <div
                  onClick={() => navigate('/doctor/login')}
                  className="rounded-xl border border-[#E2E8F0] hover:border-[#0D9488]/60 hover:shadow-sm bg-[#F7FAFA] p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all text-left"
                >
                  <div>
                    <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#0F766E] border border-[#0D9488]/20 flex items-center justify-center mb-3">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-bold text-base text-[#172B3A]">
                      Doctor Portal
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">
                      View assigned appointments, manage daily attendance statuses, and submit schedule requests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate('/doctor/login');
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    Doctor Sign In <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Admin Card */}
                <div
                  onClick={() => navigate('/admin/login')}
                  className="rounded-xl border border-[#E2E8F0] hover:border-[#0D9488]/60 hover:shadow-sm bg-[#F7FAFA] p-5 flex flex-col justify-between gap-4 cursor-pointer transition-all text-left"
                >
                  <div>
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center mb-3">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-bold text-base text-[#172B3A]">
                      Admin Portal
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">
                      Manage patients, doctors, calendar matrix, ML no-show analytics, CSV ingestion, and reports.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate('/admin/login');
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#172B3A] hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    Admin Operations Login <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[240px] bg-teal-900">
              <img
                src={CLINIC_BANNER_IMAGE}
                alt="MediFlow AI Bengaluru clinic reception"
                className="absolute inset-0 w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172B3A]/80 via-[#172B3A]/20 to-transparent flex items-end p-6">
                <div className="text-white">
                  <p className="text-xs font-semibold uppercase tracking-wider text-teal-200">
                    Indiranagar, Bengaluru
                  </p>
                  <p className="text-sm font-bold mt-0.5">
                    Mon – Fri: 09:00 AM – 05:30 PM IST
                  </p>
                  <p className="text-xs text-slate-200">
                    Sat: 09:00 AM – 02:00 PM IST
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-[#64748B]">
        MediFlow AI • Operational &amp; Administrative Support Only – Non-Clinical System.
      </footer>
    </div>
  );
}
