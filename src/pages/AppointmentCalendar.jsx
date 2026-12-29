import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import {
  DEPARTMENTS,
  STANDARD_TIME_SLOTS,
} from '../data/mockClinicData';
import {
  addDaysToDate,
  formatDisplayDate,
  formatShortDate,
  formatTime12h,
  getClinicTodayIST,
  getDayShortName,
  isSlotInPastIST,
} from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';

export default function AppointmentCalendar() {
  const navigate = useNavigate();
  const {
    clinicToday,
    doctors,
    patients,
    appointments,
    openAppointmentDrawer,
    setBookingContext,
  } = useClinic();
  const todayDate = clinicToday || getClinicTodayIST();

  const [viewMode, setViewMode] = useState('day'); // 'day' | 'week'
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [deptFilter, setDeptFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const visibleDoctors = useMemo(() => {
    return doctors.filter((doc) => {
      const matchDept = deptFilter === 'All' || doc.department === deptFilter;
      const matchDoc = doctorFilter === 'All' || doc.id === doctorFilter;
      return matchDept && matchDoc;
    });
  }, [doctors, deptFilter, doctorFilter]);

  const weekDates = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => addDaysToDate(selectedDate, i));
  }, [selectedDate]);

  const getSlotAppointment = (doctorId, date, time) => {
    const matching = appointments.filter(
      (a) =>
        a.doctorId === doctorId &&
        a.date === date &&
        a.time === time &&
        (statusFilter === 'All' || a.status === statusFilter)
    );
    return (
      matching.find((a) =>
        ['Booked', 'Confirmed', 'Pending', 'Completed'].includes(a.status)
      ) ||
      matching[0] ||
      null
    );
  };

  const getBlockStyle = (status) => {
    switch (status) {
      case 'Confirmed':
        return {
          card: 'bg-blue-50/90 border-blue-200 text-blue-900 hover:bg-blue-100/80',
          dot: 'bg-blue-600',
        };
      case 'Booked':
        return {
          card: 'bg-sky-50/90 border-sky-200 text-sky-900 hover:bg-sky-100/80',
          dot: 'bg-sky-500',
        };
      case 'Completed':
        return {
          card: 'bg-emerald-50/90 border-emerald-200 text-emerald-900 hover:bg-emerald-100/80',
          dot: 'bg-emerald-600',
        };
      case 'Pending':
        return {
          card: 'bg-amber-50/90 border-amber-200 text-amber-900 hover:bg-amber-100/80',
          dot: 'bg-amber-500',
        };
      case 'Cancelled':
      case 'Missed':
        return {
          card: 'bg-rose-50/90 border-rose-200 text-rose-900 hover:bg-rose-100/80',
          dot: 'bg-rose-600',
        };
      default:
        return {
          card: 'bg-slate-50 border-slate-200 text-slate-800',
          dot: 'bg-slate-400',
        };
    }
  };

  const handleOpenSlotClick = (doc, date, time) => {
    if (!doc.available) return;
    setBookingContext({
      mode: 'book',
      doctorId: doc.id,
      department: doc.department,
      date,
      time,
    });
    navigate('/admin/book');
  };

  const mobileAgendaAppointments = useMemo(() => {
    const targetDates = viewMode === 'day' ? [selectedDate] : weekDates;
    return appointments
      .filter((a) => {
        if (!targetDates.includes(a.date)) return false;
        if (deptFilter !== 'All' && a.department !== deptFilter) return false;
        if (doctorFilter !== 'All' && a.doctorId !== doctorFilter) return false;
        if (statusFilter !== 'All' && a.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, viewMode, selectedDate, weekDates, deptFilter, doctorFilter, statusFilter]);

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Controls Toolbar */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-[#F7FAFA] p-1 border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'day'
                  ? 'bg-[#0D9488] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#172B3A]'
              }`}
            >
              Day View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'week'
                  ? 'bg-[#0D9488] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#172B3A]'
              }`}
            >
              Week View
            </button>
          </div>

          <div className="flex items-center gap-1 bg-[#F7FAFA] border border-[#E2E8F0] rounded-xl px-2 py-1">
            <button
              type="button"
              onClick={() =>
                setSelectedDate((d) => addDaysToDate(d, viewMode === 'day' ? -1 : -6))
              }
              className="p-1.5 rounded-lg hover:bg-white text-[#64748B]"
              aria-label="Previous date"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[#172B3A] tabular-nums focus:outline-none px-1"
            />
            <button
              type="button"
              onClick={() =>
                setSelectedDate((d) => addDaysToDate(d, viewMode === 'day' ? 1 : 6))
              }
              className="p-1.5 rounded-lg hover:bg-white text-[#64748B]"
              aria-label="Next date"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(todayDate)}
            className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172B3A] hover:bg-[#F7FAFA]"
          >
            Today
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setDoctorFilter('All');
            }}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="All">All Doctors</option>
            {doctors
              .filter((d) => deptFilter === 'All' || d.department === deptFilter)
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="All">All Statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Booked">Booked</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Compact Color Legend */}
      <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold px-1">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
          <span className="w-2 h-2 rounded-full bg-blue-600" /> Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
          <span className="w-2 h-2 rounded-full bg-sky-500" /> Booked
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-emerald-600" /> Completed
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          <span className="w-2 h-2 rounded-full bg-amber-500" /> Pending
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-2 h-2 rounded-full bg-rose-600" /> Cancelled
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#CCFBF1]/70 text-[#115E59] border border-teal-300">
          + Available Slot (Click to Book)
        </span>
      </div>

      {/* MOBILE AGENDA LIST (< md) */}
      <div className="md:hidden bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-[#F7FAFA]">
          <span className="text-xs font-bold text-[#172B3A]">
            {viewMode === 'day' ? formatDisplayDate(selectedDate) : '6-Day Agenda'}
          </span>
          <button
            type="button"
            onClick={() => {
              setBookingContext({ date: selectedDate });
              navigate('/admin/book');
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488]"
          >
            <Plus className="w-3.5 h-3.5" />
            Book Slot
          </button>
        </div>

        {mobileAgendaAppointments.length === 0 ? (
          <EmptyState
            title="No scheduled appointments"
            description="Tap Book Slot above to assign a patient to an open slot."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {mobileAgendaAppointments.map((apt) => {
              const pat = patients.find((p) => p.id === apt.patientId);
              const doc = doctors.find((d) => d.id === apt.doctorId);
              return (
                <button
                  key={apt.id}
                  type="button"
                  onClick={() => openAppointmentDrawer(apt.id)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7FAFA]"
                >
                  <div>
                    <p className="text-xs font-bold text-[#172B3A] tabular-nums">
                      {formatShortDate(apt.date)} • {formatTime12h(apt.time)}
                    </p>
                    <p className="text-sm font-semibold text-[#172B3A] mt-0.5">
                      {pat?.fullName || 'Patient'}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {doc?.name} • {apt.department}
                    </p>
                  </div>
                  <StatusBadge status={apt.status} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* DESKTOP / TABLET SCHEDULING GRID (>= md) */}
      <div className="hidden md:block">
        {viewMode === 'day' ? (
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-[#F7FAFA]">
              <span className="text-xs font-bold text-[#172B3A] flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#0D9488]" />
                Daily Scheduling Grid — {formatDisplayDate(selectedDate)}
              </span>
              <span className="text-[11px] text-[#64748B]">
                Click any appointment block to manage, or click an open slot to book
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F7FAFA]">
                    <th className="w-24 py-3.5 px-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#64748B] sticky left-0 bg-[#F7FAFA] z-10 border-r border-[#E2E8F0]">
                      Time
                    </th>
                    {visibleDoctors.map((doc) => (
                      <th
                        key={doc.id}
                        className="py-3.5 px-3 text-left min-w-[185px] border-r border-slate-100 last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/doctors/${doc.id}`)}
                          className="flex items-center gap-2.5 text-left group"
                        >
                          <AvatarWithFallback src={doc.photo} name={doc.name} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#172B3A] group-hover:text-[#0D9488] truncate">
                              {doc.name}
                            </p>
                            <p className="text-[10px] font-medium text-[#64748B] truncate">
                              {doc.department} • {doc.room}
                            </p>
                          </div>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STANDARD_TIME_SLOTS.map((slot) => (
                    <tr key={slot}>
                      <td className="py-3 px-3 text-xs font-semibold text-[#64748B] tabular-nums sticky left-0 bg-white border-r border-[#E2E8F0]">
                        {formatTime12h(slot)}
                      </td>
                      {visibleDoctors.map((doc) => {
                        const apt = getSlotAppointment(doc.id, selectedDate, slot);
                        const pat = apt ? patients.find((p) => p.id === apt.patientId) : null;

                        if (apt) {
                          const sty = getBlockStyle(apt.status);
                          return (
                            <td
                              key={`${doc.id}-${slot}`}
                              className="p-2 border-r border-slate-100 last:border-r-0 align-top"
                            >
                              <button
                                type="button"
                                onClick={() => openAppointmentDrawer(apt.id)}
                                className={`w-full text-left px-3 py-2.5 rounded-xl border text-[11px] transition-all shadow-sm ${sty.card}`}
                              >
                                <div className="flex items-center justify-between gap-1.5 font-bold">
                                  <span className="truncate">{pat?.fullName || 'Patient'}</span>
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${sty.dot}`}
                                    title={apt.status}
                                  />
                                </div>
                                <div className="flex items-center justify-between mt-1 text-[10px] opacity-85 tabular-nums">
                                  <span>{formatTime12h(apt.time)}</span>
                                  <span className="font-semibold">{apt.status}</span>
                                </div>
                              </button>
                            </td>
                          );
                        }

                        const pastSlot = isSlotInPastIST(selectedDate, slot);
                        return (
                          <td
                            key={`${doc.id}-${slot}`}
                            className="p-2 border-r border-slate-100 last:border-r-0"
                          >
                            {!doc.available ? (
                              <div className="w-full py-2.5 px-2 rounded-xl bg-slate-50 text-[10px] text-center text-slate-400">
                                Off Roster
                              </div>
                            ) : pastSlot ? (
                              <div className="w-full py-2.5 px-2 rounded-xl bg-slate-50 text-[10px] text-center text-slate-400">
                                Past Slot
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenSlotClick(doc, selectedDate, slot)}
                                className="group w-full py-2.5 px-2.5 rounded-xl border border-dashed border-slate-200 hover:border-[#0D9488] hover:bg-[#CCFBF1]/35 text-[11px] font-medium flex items-center justify-center gap-1 transition-all"
                                title={`Book ${formatTime12h(slot)} with ${doc.name}`}
                              >
                                <Plus className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#0D9488]" />
                                <span className="text-[#64748B]/70 group-hover:text-[#115E59]">
                                  Available
                                </span>
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* WEEK VIEW */
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-[#F7FAFA]">
              <span className="text-xs font-bold text-[#172B3A] flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[#0D9488]" />
                6-Day Week Schedule ({formatShortDate(weekDates[0])} –{' '}
                {formatShortDate(weekDates[weekDates.length - 1])})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0]">
              {weekDates.map((dateStr) => {
                const dayAppts = appointments
                  .filter((a) => {
                    if (a.date !== dateStr) return false;
                    if (deptFilter !== 'All' && a.department !== deptFilter) return false;
                    if (doctorFilter !== 'All' && a.doctorId !== doctorFilter) return false;
                    if (statusFilter !== 'All' && a.status !== statusFilter) return false;
                    return true;
                  })
                  .sort((a, b) => a.time.localeCompare(b.time));

                const isToday = dateStr === todayDate;

                return (
                  <div key={dateStr} className="p-3.5 min-h-[360px] flex flex-col">
                    <div
                      className={`pb-2.5 mb-3 border-b flex items-center justify-between ${
                        isToday ? 'border-[#0D9488]' : 'border-slate-100'
                      }`}
                    >
                      <div>
                        <p className="text-[11px] font-bold uppercase text-[#64748B]">
                          {getDayShortName(dateStr)}
                        </p>
                        <p
                          className={`text-xs font-bold tabular-nums ${
                            isToday ? 'text-[#0D9488]' : 'text-[#172B3A]'
                          }`}
                        >
                          {formatShortDate(dateStr)}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A] tabular-nums">
                        {dayAppts.length}
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1">
                      {dayAppts.length === 0 ? (
                        <p className="text-[11px] text-[#64748B] text-center py-8">
                          No bookings
                        </p>
                      ) : (
                        dayAppts.map((apt) => {
                          const pat = patients.find((p) => p.id === apt.patientId);
                          const doc = doctors.find((d) => d.id === apt.doctorId);
                          const sty = getBlockStyle(apt.status);
                          return (
                            <button
                              key={apt.id}
                              type="button"
                              onClick={() => openAppointmentDrawer(apt.id)}
                              className={`w-full text-left p-2.5 rounded-xl border text-[11px] transition-all ${sty.card}`}
                            >
                              <div className="flex items-center justify-between font-bold tabular-nums">
                                <span>{formatTime12h(apt.time)}</span>
                                <span className={`w-2 h-2 rounded-full ${sty.dot}`} />
                              </div>
                              <p className="font-semibold truncate mt-1">
                                {pat?.fullName || 'Patient'}
                              </p>
                              <p className="text-[10px] opacity-80 truncate">{doc?.name}</p>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBookingContext({
                          mode: 'book',
                          date: dateStr,
                          doctorId: doctorFilter !== 'All' ? doctorFilter : undefined,
                        });
                        navigate('/admin/book');
                      }}
                      className="mt-3 w-full py-1.5 rounded-xl border border-dashed border-[#E2E8F0] hover:border-[#0D9488] text-[11px] font-semibold text-[#64748B] hover:text-[#0D9488] transition-colors"
                    >
                      + Book Day Slot
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
