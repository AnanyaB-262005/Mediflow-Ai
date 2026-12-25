import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Filter,
  Search,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { DEPARTMENTS } from '../data/mockClinicData';
import {
  downloadCsvFile,
  formatShortDate,
  formatTime12h,
} from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';

const PAGE_SIZE = 8;

export default function AppointmentHistory() {
  const [searchParams] = useSearchParams();
  const { appointments, patients, doctors, openAppointmentDrawer } = useClinic();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortField, setSortField] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    if (paramStatus) setStatusFilter(paramStatus);
  }, [searchParams]);

  const summary = useMemo(() => {
    return {
      total: appointments.length,
      completed: appointments.filter((a) => a.status === 'Completed').length,
      cancelled: appointments.filter((a) => a.status === 'Cancelled').length,
      missed: appointments.filter((a) => a.status === 'Missed').length,
      upcoming: appointments.filter((a) =>
        ['Booked', 'Confirmed', 'Pending'].includes(a.status)
      ).length,
    };
  }, [appointments]);

  const enriched = useMemo(() => {
    return appointments.map((apt) => {
      const pat = patients.find((p) => p.id === apt.patientId);
      const doc = doctors.find((d) => d.id === apt.doctorId);
      return {
        ...apt,
        patientName: pat?.fullName || 'Patient',
        patientCode: pat?.code || apt.patientId,
        patientAvatar: pat?.avatar || '',
        doctorName: doc?.name || apt.doctorId,
      };
    });
  }, [appointments, patients, doctors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((row) => {
        if (statusFilter !== 'All' && row.status !== statusFilter) return false;
        if (deptFilter !== 'All' && row.department !== deptFilter) return false;
        if (doctorFilter !== 'All' && row.doctorId !== doctorFilter) return false;
        if (fromDate && row.date < fromDate) return false;
        if (toDate && row.date > toDate) return false;
        if (q) {
          return (
            row.patientName.toLowerCase().includes(q) ||
            row.patientCode.toLowerCase().includes(q) ||
            row.doctorName.toLowerCase().includes(q) ||
            row.department.toLowerCase().includes(q) ||
            row.id.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'date') cmp = `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
        else if (sortField === 'patient') cmp = a.patientName.localeCompare(b.patientName);
        else if (sortField === 'department') cmp = a.department.localeCompare(b.department);
        else if (sortField === 'status') cmp = a.status.localeCompare(b.status);
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [enriched, search, statusFilter, deptFilter, doctorFilter, fromDate, toDate, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (field) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setDeptFilter('All');
    setDoctorFilter('All');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleExportCsv = () => {
    downloadCsvFile(
      'mediflow_appointment_history.csv',
      ['Appointment ID', 'Date', 'Time', 'Patient', 'Doctor', 'Department', 'Status'],
      filtered.map((r) => [
        r.id,
        r.date,
        r.time,
        r.patientName,
        r.doctorName,
        r.department,
        r.status,
      ])
    );
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Top Summary Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Appointments', val: summary.total, filter: 'All', cls: 'text-[#172B3A]' },
          { label: 'Completed', val: summary.completed, filter: 'Completed', cls: 'text-emerald-700' },
          { label: 'Cancelled', val: summary.cancelled, filter: 'Cancelled', cls: 'text-rose-700' },
          { label: 'Missed', val: summary.missed, filter: 'Missed', cls: 'text-rose-700' },
          { label: 'Upcoming', val: summary.upcoming, filter: 'Confirmed', cls: 'text-blue-700' },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              setStatusFilter(item.filter);
              setPage(1);
            }}
            className="bg-white rounded-xl border border-[#E2E8F0] p-4 shadow-card text-left hover:border-[#0D9488] transition-colors"
          >
            <p className="text-[11px] font-semibold text-[#64748B]">{item.label}</p>
            <p className={`text-xl font-bold tabular-nums mt-1 ${item.cls}`}>{item.val}</p>
          </button>
        ))}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-[#0D9488]" />
            <h2 className="text-sm font-bold text-[#172B3A]">
              Appointment Ledger ({filtered.length} matching)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:bg-[#F7FAFA]"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search patient, doctor, or ID..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A]"
          >
            <option value="All">All Statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Booked">Booked</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Missed">Missed</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A]"
          >
            <option value="All">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={doctorFilter}
            onChange={(e) => {
              setDoctorFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A]"
          >
            <option value="All">All Doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              title="From Date"
              className="px-2 py-2 text-[11px] rounded-xl border border-[#E2E8F0] bg-white tabular-nums"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              title="To Date"
              className="px-2 py-2 text-[11px] rounded-xl border border-[#E2E8F0] bg-white tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        {paginatedRows.length === 0 ? (
          <EmptyState
            title="No matching appointments"
            description="Adjust your date range, status, or department filters to inspect historical records."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Appointment ID</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Date &amp; Time <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('patient')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Patient <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('department')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Department <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Status <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {paginatedRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => openAppointmentDrawer(row.id)}
                      className="hover:bg-[#F7FAFA] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-[#0D9488] tabular-nums whitespace-nowrap">
                        {row.id}
                      </td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#172B3A]">
                          {formatShortDate(row.date)}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {formatTime12h(row.time)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarWithFallback
                            src={row.patientAvatar}
                            name={row.patientName}
                            size="xs"
                          />
                          <div>
                            <p className="font-semibold text-[#172B3A]">{row.patientName}</p>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {row.patientCode}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#172B3A] whitespace-nowrap">
                        {row.doctorName}
                      </td>
                      <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">
                        {row.department}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={row.status} />
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openAppointmentDrawer(row.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] hover:border-[#0D9488] text-[11px] font-semibold text-[#172B3A] hover:text-[#0D9488]"
                        >
                          <Eye className="w-3 h-3" />
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 bg-[#F7FAFA] border-t border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="text-[#64748B] tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 font-semibold text-[#172B3A] tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
