import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClinic } from '../../context/ClinicContext';
import { formatDisplayDate, getClinicTodayIST } from '../../utils/clinicHelpers';
import AvatarWithFallback from '../ui/AvatarWithFallback';

const DOCTOR_NAV = [
  { path: '/doctor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/doctor/appointments', label: 'My Appointments', icon: CalendarDays },
  { path: '/doctor/schedule', label: 'My Schedule', icon: CalendarClock },
  { path: '/doctor/notifications', label: 'Notifications', icon: Bell },
  { path: '/doctor/profile', label: 'My Profile', icon: User },
];

export default function DoctorLayout() {
  const navigate = useNavigate();
  const { user, doctorProfile, logout } = useAuth();
  const { clinicToday } = useClinic();
  const [mobileOpen, setMobileOpen] = useState(false);

  const displayName = doctorProfile?.name || user?.fullName || 'Doctor';
  const subtitle = doctorProfile
    ? `${doctorProfile.department} • ${doctorProfile.room}`
    : 'Outpatient Operations';

  const handleLogout = () => {
    logout();
    navigate('/doctor/login', { replace: true });
  };

  const renderSidebar = (isMobile = false) => (
    <aside className="w-[252px] h-full bg-white border-r border-[#E2E8F0] flex flex-col justify-between select-none">
      <div>
        <div className="h-16 px-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0D9488] text-white flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display font-bold text-[#172B3A] text-[15px] block leading-tight">
                MediFlow AI
              </span>
              <span className="text-[11px] text-[#0D9488] font-semibold">
                Doctor Portal
              </span>
            </div>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="p-3 space-y-1">
          {DOCTOR_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] transition-all ${
                    isActive
                      ? 'bg-[#CCFBF1]/70 text-[#115E59] font-semibold ring-1 ring-[#0D9488]/20'
                      : 'text-[#64748B] hover:bg-[#F7FAFA] hover:text-[#172B3A] font-medium'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-100 bg-[#F7FAFA] space-y-2.5">
        <div className="rounded-xl bg-white border border-[#E2E8F0] p-3">
          <p className="text-[11px] font-semibold text-[#172B3A] flex items-start gap-2 leading-snug">
            <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
            <span>Operational &amp; Administrative Support Only – Non-Clinical System.</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-2 px-3 rounded-xl border border-[#E2E8F0] bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs font-semibold text-[#64748B] flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex text-[#172B3A]">
      <div className="hidden lg:block shrink-0 h-screen sticky top-0">
        {renderSidebar(false)}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172B3A]/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full">{renderSidebar(true)}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#E2E8F0] text-[#64748B]"
              aria-label="Open doctor navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#0D9488] truncate">
                MediFlow AI • Doctor Portal • {subtitle}
              </p>
              <h1 className="font-display font-bold text-base text-[#172B3A] truncate">
                {displayName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] text-xs font-medium text-[#64748B] tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>{formatDisplayDate(clinicToday || getClinicTodayIST())} (IST)</span>
            </div>
            <AvatarWithFallback
              src={doctorProfile?.photo}
              name={displayName}
              size="sm"
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1280px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
