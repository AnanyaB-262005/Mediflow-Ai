import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  Plus,
  Stethoscope,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { CLINIC_BANNER_IMAGE, DEPARTMENTS } from '../data/mockClinicData';
import {
  formatDisplayDate,
  formatShortDate,
  formatTime12h,
  getClinicGreetingIST,
  getClinicTodayIST,
} from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const {
    clinicToday,
    patients,
    doctors,
    appointments,
    kpis,
    openAppointmentDrawer,
    setBookingContext,
  } = useClinic();

  const today = clinicToday || getClinicTodayIST();
  const greeting = getClinicGreetingIST();

  const [queueFilter, setQueueFilter] = useState('All');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState(null);
  const [bannerError, setBannerError] = useState(false);

  const todaysQueue = useMemo(() => {
    return appointments
      .filter((a) => {
        if (a.date !== today) return false;
        if (selectedDeptFilter && a.department !== selectedDeptFilter) return false;
        if (queueFilter !== 'All' && a.status !== queueFilter) return false;
        return true;
      })
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments, today, queueFilter, selectedDeptFilter]);

  const upcomingList = useMemo(() => {
    return appointments
      .filter((a) => a.date >= today && ['Booked', 'Confirmed', 'Pending'].includes(a.status))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 5);
  }, [appointments, today]);

  const recentRegistrations = useMemo(() => {
    return [...patients]
      .sort((a, b) => (b.registeredAt || '').localeCompare(a.registeredAt || ''))
      .slice(0, 4);
  }, [patients]);

  const recentCancellations = useMemo(() => {
    return appointments
      .filter((a) => a.status === 'Cancelled')
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
      .slice(0, 4);
  }, [appointments]);

  const deptStats = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const deptAppts = appointments.filter((a) => a.department === dept);
      return {
        name: dept.replace('Outpatient ', '').replace(' & Audiology', ''),
        fullName: dept,
        completed: deptAppts.filter((a) => a.status === 'Completed').length,
        upcoming: deptAppts.filter((a) =>
          ['Booked', 'Confirmed', 'Pending'].includes(a.status)
        ).length,
        cancelled: deptAppts.filter((a) =>
          ['Cancelled', 'Missed'].includes(a.status)
        ).length,
        total: deptAppts.length,
      };
    });
  }, [appointments]);

  const todayActivityData = useMemo(() => {
    const todayAll = appointments.filter((a) => a.date === today);
    const completed = todayAll.filter((a) => a.status === 'Completed').length;
    const confirmedBooked = todayAll.filter((a) =>
      ['Confirmed', 'Booked'].includes(a.status)
    ).length;
    const pending = todayAll.filter((a) => a.status === 'Pending').length;
    const cancelled = todayAll.filter((a) =>
      ['Cancelled', 'Missed'].includes(a.status)
    ).length;

    return [
      { name: 'Completed', value: completed, color: '#10B981' },
      { name: 'Confirmed / Booked', value: confirmedBooked, color: '#3B82F6' },
      { name: 'Pending', value: pending, color: '#F59E0B' },
      { name: 'Cancelled', value: cancelled, color: '#EF4444' },
    ];
  }, [appointments, today]);

  const kpiCards = [
    {
      label: "Today's Appointments",
      value: kpis.todayCount,
      trend: `${kpis.bookedSlotsToday} booked / ${kpis.availableSlotsToday} open`,
      description: 'Scheduled outpatient slots today',
      icon: CalendarClock,
      iconBg: 'bg-[#CCFBF1]/70 text-[#0D9488]',
      to: '/admin/calendar',
    },
    {
      label: 'Total Registered Patients',
      value: kpis.totalPatients,
      trend: 'Active directory',
      description: 'Verified outpatient profiles',
      icon: Users,
      iconBg: 'bg-sky-50 text-sky-700',
      to: '/admin/patients',
    },
    {
      label: 'Active Doctors',
      value: `${kpis.activeDoctors}/${kpis.totalDoctors}`,
      trend: `${kpis.totalDoctors} total specialists`,
      description: 'Open consultation desks today',
      icon: Stethoscope,
      iconBg: 'bg-emerald-50 text-emerald-700',
      to: '/admin/doctors',
    },
    {
      label: 'Completed / Cancelled',
      value: `${kpis.completedCount} / ${kpis.cancelledCount}`,
      trend: `${kpis.noShowRate}% no-show rate`,
      description: 'Live SQLite outcome totals',
      icon: XCircle,
      iconBg: 'bg-rose-50 text-rose-700',
      to: '/admin/history?status=Cancelled',
    },
    {
      label: 'Upcoming Appointments',
      value: kpis.upcomingCount,
      trend: 'Risk monitored',
      description: 'Confirmed, booked & pending',
      icon: ClipboardCheck,
      iconBg: 'bg-indigo-50 text-[#6366F1]',
      to: '/admin/no-show',
    },
    {
      label: 'Department Utilization',
      value: `${kpis.utilizationPct}%`,
      trend: `${kpis.availableSlotsToday} open slots today`,
      description: 'Daily slot capacity usage',
      icon: HeartPulse,
      iconBg: 'bg-amber-50 text-amber-700',
      to: '/admin/analytics',
    },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Compact Welcome Header */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            {!bannerError ? (
              <img
                src={CLINIC_BANNER_IMAGE}
                alt="MediFlow AI modern clinic reception"
                onError={() => setBannerError(true)}
                className="hidden sm:block w-20 h-16 rounded-xl object-cover border border-[#E2E8F0] shrink-0"
              />
            ) : (
              <div className="hidden sm:flex w-16 h-16 rounded-xl bg-[#CCFBF1]/60 text-[#0D9488] items-center justify-center shrink-0">
                <Activity className="w-7 h-7" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#64748B]">
                <span className="inline-flex items-center gap-1.5 text-[#0D9488] font-semibold">
                  <Calendar className="w-3.5 h-3.5" />
                  {formatDisplayDate(today)} (IST)
                </span>
                <span>•</span>
                <span>Bengaluru Outpatient Operations</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#172B3A] mt-0.5">
                {greeting}, Admin
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                Here&apos;s what&apos;s happening across your clinic today.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/patients/register')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-[#172B3A] text-xs font-semibold transition-colors"
            >
              <UserPlus className="w-4 h-4 text-[#0D9488]" />
              Register Patient
            </button>
            <button
              type="button"
              onClick={() => {
                setBookingContext(null);
                navigate('/admin/book');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Book Appointment
            </button>
          </div>
        </div>
      </div>

      {/* 6 Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="text-left bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-card hover:border-[#0D9488]/50 hover:shadow-md transition-all group"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#64748B]">{kpi.label}</p>
                  <p className="text-2xl font-bold text-[#172B3A] mt-1.5 tabular-nums font-display">
                    {kpi.value}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-1">{kpi.description}</p>
                </div>
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.iconBg}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] tabular-nums">
                  <TrendingUp className="w-3 h-3" />
                  {kpi.trend}
                </span>
                <span className="text-[11px] font-semibold text-[#64748B] group-hover:text-[#0D9488] flex items-center gap-1 transition-colors">
                  Open <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Department-wise Appointment Statistics
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Click any department bar to filter Today&apos;s Appointment Queue below
              </p>
            </div>
            {selectedDeptFilter && (
              <button
                type="button"
                onClick={() => setSelectedDeptFilter(null)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#CCFBF1]/70 text-[#115E59] hover:bg-[#CCFBF1]"
              >
                Clear Filter: {selectedDeptFilter} ×
              </button>
            )}
          </div>

          <div className="h-[275px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deptStats}
                margin={{ top: 8, right: 12, left: -12, bottom: 24 }}
                onClick={(state) => {
                  const clickedName = state?.activePayload?.[0]?.payload?.fullName;
                  if (clickedName) {
                    setSelectedDeptFilter((prev) =>
                      prev === clickedName ? null : clickedName
                    );
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  height={48}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  angle={-15}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="completed" name="Completed" stackId="a" fill="#0D9488" cursor="pointer" />
                <Bar dataKey="upcoming" name="Upcoming" stackId="a" fill="#3B82F6" cursor="pointer" />
                <Bar
                  dataKey="cancelled"
                  name="Cancelled/Missed"
                  stackId="a"
                  fill="#EF4444"
                  radius={[4, 4, 0, 0]}
                  cursor="pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">
              Today&apos;s Appointment Activity
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Live status distribution for {formatDisplayDate(today)}
            </p>
          </div>

          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={todayActivityData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {todayActivityData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            {todayActivityData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F7FAFA] text-xs"
              >
                <span className="flex items-center gap-1.5 text-[#64748B] truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="font-bold text-[#172B3A] tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Operational Snapshots: Upcoming, Recent Registrations, Recent Cancellations, Doctor Availability */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Recent Registrations */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Recent Registrations
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin/patients')}
              className="text-[11px] font-semibold text-[#0D9488]"
            >
              All →
            </button>
          </div>
          <div className="space-y-2.5">
            {recentRegistrations.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => navigate(`/admin/patients/${p.id}`)}
                className="w-full flex items-center justify-between gap-2 text-left hover:bg-[#F7FAFA] p-1.5 rounded-lg transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarWithFallback src={p.avatar} name={p.fullName} size="xs" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#172B3A] truncate">{p.fullName}</p>
                    <p className="text-[10px] text-[#64748B] truncate">{p.preferredDepartment}</p>
                  </div>
                </div>
                <span className="text-[10px] text-[#64748B] tabular-nums shrink-0">
                  {formatShortDate(p.registeredAt)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Cancellations */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Recent Cancellations
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin/history?status=Cancelled')}
              className="text-[11px] font-semibold text-[#0D9488]"
            >
              All →
            </button>
          </div>
          <div className="space-y-2.5">
            {recentCancellations.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4 text-center">No cancellations</p>
            ) : (
              recentCancellations.map((a) => {
                const pat = patients.find((p) => p.id === a.patientId);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openAppointmentDrawer(a.id)}
                    className="w-full flex items-center justify-between gap-2 text-left hover:bg-[#F7FAFA] p-1.5 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#172B3A] truncate">
                        {pat?.fullName || a.patientId}
                      </p>
                      <p className="text-[10px] text-[#64748B] truncate">{a.department}</p>
                    </div>
                    <span className="text-[10px] font-semibold text-rose-700 tabular-nums shrink-0">
                      {formatShortDate(a.date)} {formatTime12h(a.time)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Doctor Availability Overview */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Doctor Availability
            </h3>
            <button
              type="button"
              onClick={() => navigate('/admin/doctors')}
              className="text-[11px] font-semibold text-[#0D9488]"
            >
              Manage →
            </button>
          </div>
          <div className="space-y-2">
            {doctors.slice(0, 4).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => navigate(`/admin/doctors/${d.id}`)}
                className="w-full flex items-center justify-between gap-2 text-left hover:bg-[#F7FAFA] p-1.5 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#172B3A] truncate">{d.name}</p>
                  <p className="text-[10px] text-[#64748B] truncate">{d.department}</p>
                </div>
                <StatusBadge
                  status={d.available ? 'Available' : 'Cancelled'}
                  label={d.available ? 'Available' : 'Off'}
                />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Today's Appointment Queue */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">
              Today&apos;s Appointment Queue
              {selectedDeptFilter ? ` — ${selectedDeptFilter}` : ''}
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              {upcomingList.length} upcoming visits queued across departments • Click a row to manage
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {['All', 'Confirmed', 'Booked', 'Pending', 'Completed', 'Cancelled'].map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setQueueFilter(status)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    queueFilter === status
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-[#F7FAFA] text-[#64748B] hover:text-[#172B3A] border border-[#E2E8F0]'
                  }`}
                >
                  {status}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => navigate('/admin/history')}
              className="ml-1 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#CCFBF1]/60 text-[#115E59] hover:bg-[#CCFBF1] text-[11px] font-semibold"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {todaysQueue.length === 0 ? (
          <EmptyState
            title="No appointments match the current filter"
            description="Adjust the status or department filter to inspect today's queue."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Time (IST)</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Doctor</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Appointment Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {todaysQueue.map((apt) => {
                  const pat = patients.find((p) => p.id === apt.patientId);
                  const doc = doctors.find((d) => d.id === apt.doctorId);
                  return (
                    <tr
                      key={apt.id}
                      onClick={() => openAppointmentDrawer(apt.id)}
                      className="hover:bg-[#F7FAFA] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-[#172B3A] tabular-nums whitespace-nowrap">
                        {formatTime12h(apt.time)} IST
                      </td>
                      <td
                        className="py-3 px-4"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (pat) navigate(`/admin/patients/${pat.id}`);
                        }}
                      >
                        <div className="flex items-center gap-2.5 group">
                          <AvatarWithFallback
                            src={pat?.avatar}
                            name={pat?.fullName || 'Patient'}
                            size="xs"
                          />
                          <div>
                            <p className="font-semibold text-[#172B3A] group-hover:text-[#0D9488] transition-colors">
                              {pat?.fullName || 'Patient'}
                            </p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {pat?.code || apt.patientId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#172B3A] whitespace-nowrap">
                        {doc?.name || apt.doctorId}
                      </td>
                      <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">
                        {apt.department}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={apt.status} />
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openAppointmentDrawer(apt.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#0D9488] text-[#172B3A] hover:text-[#0D9488] text-[11px] font-semibold transition-colors"
                        >
                          <CheckCircle2 className="w-3 h-3 text-[#0D9488]" />
                          Manage
                        </button>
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
