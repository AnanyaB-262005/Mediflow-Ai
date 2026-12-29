import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { DEPARTMENTS } from '../data/mockClinicData';
import { formatShortDate } from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import EmptyState from '../components/ui/EmptyState';

const PAGE_SIZE = 8;

export default function PatientsDirectory() {
  const navigate = useNavigate();
  const { patients, appointments, setBookingContext, updatePatientDetails } = useClinic();

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [sortField, setSortField] = useState('name');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(1);

  const enrichedPatients = useMemo(() => {
    return patients.map((pat) => {
      const patAppts = appointments
        .filter((a) => a.patientId === pat.id)
        .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
      return {
        ...pat,
        totalAppointments: patAppts.length,
        lastAppointmentDate: patAppts[0]?.date || null,
      };
    });
  }, [patients, appointments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedPatients
      .filter((p) => {
        if (deptFilter !== 'All' && p.preferredDepartment !== deptFilter) return false;
        if (q) {
          return (
            p.fullName.toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q) ||
            p.phone.toLowerCase().includes(q) ||
            p.email.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortField === 'name') cmp = a.fullName.localeCompare(b.fullName);
        else if (sortField === 'age') cmp = Number(a.age) - Number(b.age);
        else if (sortField === 'total') cmp = a.totalAppointments - b.totalAppointments;
        else if (sortField === 'last') {
          cmp = (a.lastAppointmentDate || '').localeCompare(b.lastAppointmentDate || '');
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [enrichedPatients, search, deptFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(1);
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header & Controls */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-[#172B3A]">
                Patients
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] text-[11px] font-bold text-[#0D9488] tabular-nums">
                {patients.length} Total
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              Search directory records or click any patient to inspect attendance reliability and history.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-2xl lg:justify-end">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, or phone..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E8F0] bg-white text-[#172B3A] focus:outline-none focus:border-[#0D9488]"
          >
            <option value="All">All Preferred Desks</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => navigate('/admin/patients/register')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm shrink-0 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Register Patient
          </button>
        </div>
      </div>

      {/* Patient Directory Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            title="No matching patients found"
            description="Try clearing your search or preferred department filter, or register a new patient."
            action={
              <button
                type="button"
                onClick={() => navigate('/admin/patients/register')}
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold"
              >
                Register Patient
              </button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Patient ID</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Patient Name <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('age')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Age <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">Contact Number</th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('last')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Last Appointment <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('total')}
                        className="inline-flex items-center gap-1 hover:text-[#172B3A]"
                      >
                        Total Visits <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {rows.map((pat) => (
                    <tr
                      key={pat.id}
                      onClick={() => navigate(`/admin/patients/${pat.id}`)}
                      className="hover:bg-[#F7FAFA] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-semibold text-[#0D9488] tabular-nums whitespace-nowrap">
                        {pat.code}
                        {pat.isActive === false && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px]">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <AvatarWithFallback src={pat.avatar} name={pat.fullName} size="sm" />
                          <div>
                            <p className="font-bold text-[#172B3A]">{pat.fullName}</p>
                            <p className="text-[11px] text-[#64748B]">{pat.preferredDepartment}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[#172B3A]">
                        {pat.age} yrs
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[#64748B] whitespace-nowrap">
                        {pat.phone}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[#172B3A] whitespace-nowrap">
                        {pat.lastAppointmentDate ? formatShortDate(pat.lastAppointmentDate) : '—'}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[#172B3A] font-semibold">
                          {pat.totalAppointments}
                        </span>
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/patients/${pat.id}`)}
                            className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] hover:border-[#0D9488] text-[#172B3A] hover:text-[#0D9488] text-[11px] font-semibold"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBookingContext({
                                patientId: pat.id,
                                department: pat.preferredDepartment,
                              });
                              navigate('/admin/book');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#CCFBF1]/70 text-[#115E59] hover:bg-[#CCFBF1] text-[11px] font-semibold"
                          >
                            Book
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updatePatientDetails(pat.id, { isActive: pat.isActive === false })
                            }
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                              pat.isActive === false
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {pat.isActive === false ? 'Activate' : 'Deactivate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 bg-[#F7FAFA] border-t border-[#E2E8F0] flex items-center justify-between text-xs">
              <span className="text-[#64748B] tabular-nums">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} patients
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

