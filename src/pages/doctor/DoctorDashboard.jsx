import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  Stethoscope,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { clinicApi } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { useClinic } from '../../context/ClinicContext';
import { formatShortDate, formatTime12h, getClinicGreetingIST } from '../../utils/clinicHelpers';
import AvatarWithFallback from '../../components/ui/AvatarWithFallback';
import StatusBadge from '../../components/ui/StatusBadge';
import EmptyState from '../../components/ui/EmptyState';

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const { setDoctorProfile } = useAuth();
  const { addToast } = useClinic();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await clinicApi.getDoctorDashboard();
      setData(res);
      if (res.doctor) setDoctorProfile(res.doctor);
    } catch (err) {
      addToast(err.message || 'Unable to load doctor dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleStatusUpdate = async (aptId, status) => {
    setUpdatingId(aptId);
    try {
      await clinicApi.updateDoctorAppointmentStatus(aptId, status);
      addToast(`Appointment ${aptId} marked as ${status === 'Missed' ? 'No-Show' : status}.`, 'success');
      await loadDashboard();
    } catch (err) {
      addToast(err.message || 'Unable to update status.', 'error');
    } finally {
      setUpdatingId('');
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-10 text-center text-xs text-[#64748B]">
        Loading your doctor schedule and live metrics...
      </div>
    );
  }

  const doctor = data?.doctor || {};
  const kpis = data?.kpis || {};
  const nextApt = data?.nextAppointment;
  const todayQueue = data?.todayQueue || [];
  const weeklyOverview = data?.weeklyOverview || [];
  const statusBreakdown = (data?.statusBreakdown || []).filter((d) => d.value > 0);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Doctor Welcome & Status Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <AvatarWithFallback src={doctor.photo} name={doctor.name} size="xl" />
          <div>
            <p className="text-xs font-semibold text-[#0D9488] uppercase tracking-wider">
              {getClinicGreetingIST()}, {doctor.name}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#172B3A] mt-0.5">
              {doctor.department}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">{doctor.specialization}</p>
            <div className="flex flex-wrap items-center gap-2.5 mt-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A] font-medium">
                <Building2 className="w-3.5 h-3.5 text-[#0D9488]" />
                {doctor.room}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A] font-medium tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                {doctor.shiftStart} – {doctor.shiftEnd} IST
              </span>
              <StatusBadge
                status={doctor.available ? 'Available' : 'Cancelled'}
                label={doctor.available ? 'Accepting Bookings' : 'Marked Unavailable'}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/doctor/schedule')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
          >
            <CalendarClock className="w-4 h-4 text-[#0D9488]" />
            Manage Schedule ({data?.pendingScheduleRequests || 0} Pending)
          </button>
          <button
            type="button"
            onClick={() => navigate('/doctor/appointments')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm"
          >
            My Appointments <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => navigate('/doctor/appointments?scope=today')}
          className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 cursor-pointer hover:border-[#0D9488]/60 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Today&apos;s Appointments</span>
            <div className="w-8 h-8 rounded-lg bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center">
              <Stethoscope className="w-4 h-4" />
            </div>
          </div>
          <p className="font-display text-2xl font-bold text-[#172B3A] mt-2 tabular-nums">
            {kpis.todayCount ?? 0}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Assigned for {data?.clinicToday}</p>
        </div>

        <div
          onClick={() => navigate('/doctor/appointments?scope=upcoming')}
          className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 cursor-pointer hover:border-[#0D9488]/60 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Upcoming</span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <p className="font-display text-2xl font-bold text-[#172B3A] mt-2 tabular-nums">
            {kpis.upcomingCount ?? 0}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Active booked / confirmed</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Completed</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="font-display text-2xl font-bold text-[#172B3A] mt-2 tabular-nums">
            {kpis.completedCount ?? 0}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Verified check-in visits</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#64748B]">Cancelled / No-Show</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="font-display text-2xl font-bold text-[#172B3A] mt-2 tabular-nums">
            {kpis.cancelledCount ?? 0}{' '}
            <span className="text-sm font-semibold text-amber-700">
              / {kpis.missedCount ?? 0}
            </span>
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Cancelled vs No-Show (Missed)</p>
        </div>
      </div>

      {/* Next Appointment + Weekly Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Next Scheduled Appointment Card */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
                <CalendarCheck2 className="w-4 h-4 text-[#0D9488]" />
                Next Scheduled Appointment
              </h3>
              {nextApt && <StatusBadge status={nextApt.status} />}
            </div>

            {nextApt ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-3">
                  <AvatarWithFallback src={nextApt.patientAvatar} name={nextApt.patientName} size="md" />
                  <div>
                    <p className="text-sm font-bold text-[#172B3A]">{nextApt.patientName}</p>
                    <p className="text-xs text-[#64748B] tabular-nums">
                      {nextApt.patientCode} • {nextApt.id}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Date &amp; Time</span>
                    <span className="font-bold text-[#172B3A] tabular-nums">
                      {formatShortDate(nextApt.date)} • {formatTime12h(nextApt.time)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Visit Purpose</span>
                    <span className="font-medium text-[#172B3A] text-right max-w-[170px] truncate">
                      {nextApt.visitReason}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Contact</span>
                    <span className="font-medium text-[#172B3A] tabular-nums">
                      {nextApt.patientPhone || 'On File'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8">
                <EmptyState
                  title="No upcoming appointments"
                  description="All current assigned slots have been completed or no future bookings are queued."
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/doctor/notifications')}
            className="w-full py-2 px-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] hover:border-[#0D9488]/40 text-xs font-semibold text-[#172B3A] flex items-center justify-between"
          >
            <span className="flex items-center gap-2">
              <Bell className="w-3.5 h-3.5 text-[#0D9488]" />
              Unread Notifications
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#CCFBF1] text-[#115E59] tabular-nums">
              {data?.unreadNotifications ?? 0}
            </span>
          </button>
        </div>

        {/* Weekly Appointment Overview BarChart */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[#172B3A]">Weekly Appointment Overview</h3>
            <p className="text-xs text-[#64748B]">
              7-day IST volume across your assigned schedule
            </p>
          </div>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyOverview} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="scheduled" name="Upcoming / Active" stackId="a" fill="#0D9488" radius={[0, 0, 0, 0]} />
                <Bar dataKey="completed" name="Completed" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="cancelledOrMissed" name="Cancelled / No-Show" stackId="a" fill="#F43F5E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution Donut */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">Status Distribution</h3>
            <p className="text-xs text-[#64748B]">All assigned appointments</p>
          </div>
          {statusBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">No appointments assigned yet.</div>
          ) : (
            <>
              <div className="h-[175px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={3}
                    >
                      {statusBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 text-xs">
                {statusBreakdown.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[#64748B]">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      {item.name}
                    </span>
                    <span className="font-bold text-[#172B3A] tabular-nums">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Today's Appointment Queue */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">Today&apos;s Assigned Schedule ({data?.clinicToday})</h3>
            <p className="text-xs text-[#64748B]">
              Administrative check-in overview for your active slots today.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/doctor/appointments')}
            className="text-xs font-semibold text-[#0D9488] hover:underline"
          >
            View All Assigned Appointments →
          </button>
        </div>

        {todayQueue.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No appointments scheduled today"
              description="Check My Appointments for upcoming dates or review your schedule."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F7FAFA] text-[#64748B] uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">IST Time</th>
                  <th className="py-3 px-4 font-semibold">Appointment ID</th>
                  <th className="py-3 px-4 font-semibold">Patient</th>
                  <th className="py-3 px-4 font-semibold">Visit Purpose</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {todayQueue.map((apt) => {
                  const canUpdate = ['Booked', 'Confirmed', 'Pending'].includes(apt.status);
                  return (
                    <tr key={apt.id} className="hover:bg-[#F7FAFA]/70">
                      <td className="py-3 px-4 font-bold text-[#172B3A] tabular-nums">
                        {formatTime12h(apt.time)}
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[#64748B]">{apt.id}</td>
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
                                disabled={updatingId === apt.id}
                                onClick={() => handleStatusUpdate(apt.id, 'Completed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold border border-emerald-200 disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Complete
                              </button>
                              <button
                                type="button"
                                disabled={updatingId === apt.id}
                                onClick={() => handleStatusUpdate(apt.id, 'Missed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold border border-amber-200 disabled:opacity-50"
                              >
                                <UserX className="w-3 h-3" />
                                No-Show
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/doctor/appointments?apt=${encodeURIComponent(apt.id)}`)}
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
    </div>
  );
}
