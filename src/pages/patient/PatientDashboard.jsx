import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { clinicApi } from '../../services/apiClient';
import {
  formatDisplayDate,
  formatShortDate,
  formatTime12h,
  getClinicGreetingIST,
  getClinicTodayIST,
} from '../../utils/clinicHelpers';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';

export default function PatientDashboard() {
  const navigate = useNavigate();
  const { user, patientProfile } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    clinicApi
      .getPatientDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const displayName = data?.patient?.fullName || patientProfile?.fullName || user?.fullName || 'Patient';
  const greeting = getClinicGreetingIST();
  const today = data?.clinicToday || getClinicTodayIST();
  const nextApt = data?.nextAppointment;
  const recentHistory = data?.recentHistory || [];
  const notifications = data?.notifications || [];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Welcome Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0D9488] tabular-nums">
            {formatDisplayDate(today)} • Bengaluru (IST)
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#172B3A] mt-0.5">
            {greeting}, {displayName}
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Manage your upcoming outpatient visits, book open slots, and view appointment reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/patient/book')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold shadow-sm shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Quick Book Appointment
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-10 text-center text-xs text-[#64748B]">
          Loading your appointment dashboard...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Next Upcoming Appointment Card */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#0D9488]" />
                Next Upcoming Appointment
              </h3>
              <button
                type="button"
                onClick={() => navigate('/patient/appointments')}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                View All ({data?.upcomingCount || 0}) →
              </button>
            </div>

            {!nextApt ? (
              <EmptyState
                title="No upcoming appointments scheduled"
                description="Book an outpatient slot with an available Bengaluru specialist."
                action={
                  <button
                    type="button"
                    onClick={() => navigate('/patient/book')}
                    className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
                  >
                    Book Appointment
                  </button>
                }
              />
            ) : (
              <div className="py-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      {nextApt.department}
                    </span>
                    <h4 className="font-display text-lg font-bold text-[#172B3A] mt-0.5 flex items-center gap-2">
                      <Stethoscope className="w-4 h-4 text-[#0D9488]" />
                      {nextApt.doctorName}
                    </h4>
                  </div>
                  <StatusBadge status={nextApt.status} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Date</p>
                    <p className="font-bold text-[#172B3A] mt-0.5 tabular-nums flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-[#0D9488]" />
                      {formatShortDate(nextApt.date)}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Time (IST)</p>
                    <p className="font-bold text-[#172B3A] mt-0.5 tabular-nums flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                      {formatTime12h(nextApt.time)} IST
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Location</p>
                    <p className="font-bold text-[#172B3A] mt-0.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0D9488]" />
                      {nextApt.doctorRoom || 'Bengaluru Clinic'}
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span>Reason: {nextApt.visitReason}</span>
                  <button
                    type="button"
                    onClick={() => navigate('/patient/appointments')}
                    className="px-3.5 py-1.5 rounded-xl border border-[#E2E8F0] hover:border-[#0D9488] text-[#172B3A] font-semibold"
                  >
                    Manage / Reschedule
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Notifications & Reminders */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-6 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0D9488]" />
                Notifications &amp; Reminders
              </h3>
              <button
                type="button"
                onClick={() => navigate('/patient/notifications')}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                View All →
              </button>
            </div>

            <div className="divide-y divide-slate-100 flex-1 mt-2">
              {notifications.length === 0 ? (
                <p className="text-xs text-[#64748B] py-8 text-center">
                  No notifications yet.
                </p>
              ) : (
                notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#172B3A] flex items-center gap-1.5">
                        {n.unread && (
                          <span className="w-2 h-2 rounded-full bg-[#0D9488] shrink-0" />
                        )}
                        {n.title}
                      </p>
                      <span className="text-[10px] text-[#64748B] shrink-0">{n.time}</span>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed">
                      {n.detail}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Recent Appointment History */}
          <div className="lg:col-span-12 bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
                Recent Appointment History
              </h3>
              <button
                type="button"
                onClick={() => navigate('/patient/appointments')}
                className="text-xs font-semibold text-[#0D9488] hover:underline"
              >
                Full Appointment History →
              </button>
            </div>

            {recentHistory.length === 0 ? (
              <EmptyState
                title="No past appointments yet"
                description="Completed or cancelled outpatient visits will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                      <th className="py-3 px-4">Date &amp; Time (IST)</th>
                      <th className="py-3 px-4">Doctor</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Visit Reason</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentHistory.map((apt) => (
                      <tr key={apt.id} className="hover:bg-[#F7FAFA]">
                        <td className="py-3 px-4 tabular-nums font-semibold text-[#172B3A]">
                          {formatShortDate(apt.date)} • {formatTime12h(apt.time)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#172B3A]">
                          {apt.doctorName}
                        </td>
                        <td className="py-3 px-4 text-[#64748B]">{apt.department}</td>
                        <td className="py-3 px-4 text-[#64748B]">{apt.visitReason}</td>
                        <td className="py-3 px-4">
                          <StatusBadge status={apt.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
