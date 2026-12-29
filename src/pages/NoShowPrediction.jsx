import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Database,
  Eye,
  HelpCircle,
  Info,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useClinic } from '../context/ClinicContext';
import { ML_MODEL_METRICS } from '../data/mockClinicData';
import { analyticsService } from '../services/analyticsService';
import { clinicApi } from '../services/apiClient';
import { formatShortDate, formatTime12h } from '../utils/clinicHelpers';
import AvatarWithFallback from '../components/ui/AvatarWithFallback';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';

export default function NoShowPrediction() {
  const navigate = useNavigate();
  const {
    appointments,
    patients,
    doctors,
    sendReminder,
    openAppointmentDrawer,
    setBookingContext,
    backendStatus,
    addToast,
  } = useClinic();

  const [riskFilter, setRiskFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [mlPayload, setMlPayload] = useState(null);
  const [loadingMl, setLoadingMl] = useState(false);
  const [retraining, setRetraining] = useState(false);
  const [remindingId, setRemindingId] = useState(null);
  const [selectedModelName, setSelectedModelName] = useState('');
  const [explainTarget, setExplainTarget] = useState(null);

  const loadPredictions = useCallback(async () => {
    if (backendStatus !== 'connected') return;
    setLoadingMl(true);
    try {
      const data = await clinicApi.getNoShowPredictions();
      setMlPayload(data);
    } catch {
      // Fallback handled cleanly below
    } finally {
      setLoadingMl(false);
    }
  }, [backendStatus]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions, appointments]);

  const handleRetrain = async () => {
    if (backendStatus !== 'connected') {
      addToast('Start the Flask backend to run live scikit-learn retraining.', 'info');
      return;
    }
    setRetraining(true);
    try {
      await clinicApi.retrainMlModels();
      await loadPredictions();
      addToast('Models retrained on held-out split using latest SQLite records.', 'success');
    } catch (err) {
      addToast(err.message || 'Retraining failed.', 'error');
    } finally {
      setRetraining(false);
    }
  };

  const handleSendReminder = async (item) => {
    setRemindingId(item.id);
    try {
      const res = await sendReminder(item.id);
      if (res?.ok) {
        await loadPredictions();
        if (explainTarget?.id === item.id) {
          setExplainTarget((prev) =>
            prev
              ? {
                ...prev,
                reminderSent: true,
                lastReminderSentAt: res.appointment?.lastReminderSentAt || new Date().toISOString(),
              }
              : null
          );
        }
      }
    } finally {
      setRemindingId(null);
    }
  };

  const scoredUpcoming = useMemo(() => {
    const base =
      backendStatus === 'connected' && mlPayload?.appointments
        ? mlPayload.appointments
        : analyticsService.getUpcomingRiskQueue(appointments, patients, doctors);
    return sortAsc ? [...base].reverse() : base;
  }, [backendStatus, mlPayload, appointments, patients, doctors, sortAsc]);

  const modelMetrics = useMemo(() => {
    if (backendStatus === 'connected' && mlPayload?.modelMetrics?.length) {
      return mlPayload.modelMetrics;
    }
    return ML_MODEL_METRICS;
  }, [backendStatus, mlPayload]);

  const activeModelObj = useMemo(() => {
    if (!modelMetrics.length) return null;
    return (
      modelMetrics.find((m) => m.name === selectedModelName) ||
      modelMetrics.find((m) => m.recommended) ||
      modelMetrics[0]
    );
  }, [modelMetrics, selectedModelName]);

  const counts = useMemo(
    () => ({
      total: scoredUpcoming.length,
      High: scoredUpcoming.filter((i) => i.risk.tier === 'High').length,
      Medium: scoredUpcoming.filter((i) => i.risk.tier === 'Medium').length,
      Low: scoredUpcoming.filter((i) => i.risk.tier === 'Low').length,
    }),
    [scoredUpcoming]
  );

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scoredUpcoming.filter((item) => {
      if (riskFilter !== 'All' && item.risk.tier !== riskFilter) return false;
      if (!q) return true;
      const pName = (item.patient?.fullName || '').toLowerCase();
      const dName = (item.doctor?.name || '').toLowerCase();
      const dept = (item.department || '').toLowerCase();
      const idStr = (item.id || '').toLowerCase();
      return pName.includes(q) || dName.includes(q) || dept.includes(q) || idStr.includes(q);
    });
  }, [scoredUpcoming, riskFilter, searchQuery]);

  // Fallback local real-DB analytics if offline
  const dbAnalytics = useMemo(() => {
    if (backendStatus === 'connected' && mlPayload?.analytics) {
      return mlPayload.analytics;
    }
    const terminal = appointments.filter((a) => ['Completed', 'Cancelled', 'Missed'].includes(a.status));
    const attended = terminal.filter((a) => a.status === 'Completed').length;
    const missed = terminal.filter((a) => a.status === 'Missed').length;
    const cancelled = terminal.filter((a) => a.status === 'Cancelled').length;
    const upc = appointments.filter((a) => ['Booked', 'Confirmed', 'Pending'].includes(a.status)).length;
    return {
      dataSource: 'Local State Records (No Synthetic Records)',
      historicalSummary: {
        totalAppointments: appointments.length,
        totalHistorical: terminal.length,
        attendedCount: attended,
        noShowCount: missed,
        cancelledCount: cancelled,
        attendanceRatePct: terminal.length ? Math.round((attended / terminal.length) * 1000) / 10 : 100,
        noShowRatePct: terminal.length ? Math.round((missed / terminal.length) * 1000) / 10 : 0,
      },
      attendanceComparison: [
        { name: 'Attended (Completed)', count: attended, fill: '#15803D' },
        { name: 'Missed (No-Show)', count: missed, fill: '#B91C1C' },
        { name: 'Cancelled', count: cancelled, fill: '#D97706' },
        { name: 'Scheduled Upcoming', count: upc, fill: '#0369A1' },
      ],
      monthlyTrends: [],
      departmentAttendance: [],
      riskDistribution: [
        { tier: 'High', label: 'High Risk (>=60%)', count: counts.High, fill: '#B91C1C' },
        { tier: 'Medium', label: 'Medium Risk (30–59%)', count: counts.Medium, fill: '#B45309' },
        { tier: 'Low', label: 'Low Risk (<30%)', count: counts.Low, fill: '#15803D' },
      ],
    };
  }, [backendStatus, mlPayload, appointments, counts]);

  const globalImportances = mlPayload?.globalFeatureImportance || [];
  const evalSplit = mlPayload?.evaluationSplit || {};
  const recentReminderLogs = mlPayload?.recentReminderLogs || [];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner + Governance */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-lg font-bold text-[#172B3A]">
                  Appointment Attendance Intelligence
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-[#6366F1] border border-indigo-200">
                  {backendStatus === 'connected'
                    ? `scikit-learn ${mlPayload?.primaryModel || 'Evaluating...'} Active`
                    : 'Local Heuristic Fallback'}
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-1 max-w-3xl leading-relaxed">
                Predicts appointment attendance risk using strictly non-clinical scheduling and administrative patterns (lead time, historical attendance, time slot, weekday, reminder status). Risk scores support reception planning and in-app reminders only — they are estimates, not guarantees.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetrain}
              disabled={retraining}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[#6366F1] text-xs font-semibold disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
              {retraining ? 'Training...' : 'Retrain & Re-evaluate'}
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span className="flex items-center gap-1.5 font-medium text-[#172B3A]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
            Operational &amp; Administrative Support Only – Non-Clinical System. Zero medical records used.
          </span>
          {mlPayload?.trainedAt && (
            <span className="tabular-nums">
              Last evaluated: {mlPayload.trainedAt.replace('T', ' ')} IST
            </span>
          )}
        </div>
      </div>

      {/* Feature 1: 4 Risk KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Upcoming Analysed', value: counts.total, tier: 'All', color: 'text-[#172B3A]', sub: 'Active SQLite future slots' },
          { label: 'High-Risk (>=60%)', value: counts.High, tier: 'High', color: 'text-[#B91C1C]', sub: 'Priority in-app outreach' },
          { label: 'Medium-Risk (30–59%)', value: counts.Medium, tier: 'Medium', color: 'text-[#B45309]', sub: 'Monitor & confirm slot' },
          { label: 'Low-Risk (<30%)', value: counts.Low, tier: 'Low', color: 'text-[#15803D]', sub: 'Strong attendance profile' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setRiskFilter(card.tier)}
            className={`bg-white rounded-xl border p-4 text-left shadow-card transition-all ${riskFilter === card.tier ? 'border-[#6366F1] ring-1 ring-indigo-200' : 'border-[#E2E8F0] hover:border-[#6366F1]/60'
              }`}
          >
            <p className="text-xs font-semibold text-[#64748B]">{card.label}</p>
            <p className={`text-2xl font-bold tabular-nums mt-1 ${card.color}`}>
              {card.value}
            </p>
            <p className="text-[11px] text-[#64748B] mt-1">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* Risk Distribution Chart + Global Model Feature Weights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[#172B3A]">
              Upcoming Risk Category Distribution
            </h3>
            <p className="text-xs text-[#64748B]">
              Share of upcoming SQLite appointments across Low, Medium &amp; High risk
            </p>
          </div>
          {counts.total === 0 ? (
            <EmptyState title="No upcoming slots" description="Book an upcoming appointment to inspect risk scoring." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={dbAnalytics.riskDistribution}
                      dataKey="count"
                      nameKey="tier"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {dbAnalytics.riskDistribution.map((entry) => (
                        <Cell key={entry.tier} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val, name) => [`${val} appointments`, `${name} Risk`]}
                      contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 text-xs">
                {dbAnalytics.riskDistribution.map((r) => (
                  <button
                    key={r.tier}
                    type="button"
                    onClick={() => setRiskFilter(r.tier)}
                    className="w-full flex items-center justify-between p-2 rounded-lg bg-[#F7FAFA] hover:bg-slate-100 transition-colors"
                  >
                    <span className="flex items-center gap-2 font-semibold text-[#172B3A]">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.fill }} />
                      {r.tier} Risk
                    </span>
                    <span className="tabular-nums font-bold text-[#172B3A]">
                      {r.count} ({r.pct ?? 0}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Model-Computed Feature Importance (Non-Clinical)
              </h3>
              <p className="text-xs text-[#64748B]">
                Relative administrative weight computed directly from the trained {mlPayload?.primaryModel || 'primary'} classifier
              </p>
            </div>
          </div>

          {globalImportances.length === 0 ? (
            <p className="text-xs text-[#64748B] py-8 text-center">
              Connect Flask ML backend to inspect live scikit-learn feature weights.
            </p>
          ) : (
            <div className="space-y-3 pt-1">
              {globalImportances.map((f) => (
                <div key={f.feature} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#172B3A]">{f.label}</span>
                    <span className="font-bold tabular-nums text-[#6366F1]">
                      {f.importancePct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#6366F1]"
                      style={{ width: `${Math.min(100, f.importancePct * 1.4)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Feature 1 + 3 + 4: Prediction Risk Table + Explanations + In-App Reminders */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">
              Upcoming Appointments Risk Queue ({filteredList.length})
              {loadingMl && <span className="ml-2 text-xs font-normal text-[#64748B]">Scoring...</span>}
            </h3>
            <p className="text-xs text-[#64748B]">
              Click &quot;Why?&quot; on any row for model-supported explanation, or dispatch an audited in-app reminder.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter patient, doctor, dept..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] focus:bg-white focus:outline-none focus:border-[#6366F1]"
              />
            </div>

            {['All', 'High', 'Medium', 'Low'].map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setRiskFilter(tier)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${riskFilter === tier
                  ? 'bg-[#6366F1] text-white border-[#6366F1]'
                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F7FAFA]'
                  }`}
              >
                {tier}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setSortAsc((s) => !s)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:text-[#172B3A]"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {sortAsc ? 'Low → High' : 'High → Low'}
            </button>
          </div>
        </div>

        {filteredList.length === 0 ? (
          <EmptyState
            title="No upcoming appointments in this filter"
            description="Adjust the search or select All to inspect every upcoming appointment."
          />
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredList.map((item) => (
                <div key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <AvatarWithFallback
                        src={item.patient?.avatar}
                        name={item.patient?.fullName || 'Patient'}
                        size="sm"
                      />
                      <div>
                        <p className="text-sm font-bold text-[#172B3A]">
                          {item.patient?.fullName || 'Patient'}
                        </p>
                        <p className="text-[11px] text-[#64748B] tabular-nums">
                          {formatShortDate(item.date)} • {formatTime12h(item.time)} IST
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={item.risk.tier} label={`${item.risk.tier} (${item.risk.probability}%)`} />
                  </div>

                  <p className="text-xs text-[#64748B]">
                    {item.doctor?.name} • {item.department}
                  </p>
                  <p className="text-[11px] text-[#172B3A] bg-[#F7FAFA] p-2.5 rounded-lg border border-slate-100">
                    {item.risk.explanationSummary || `${item.leadTimeDays}d lead time • ${item.risk.attendanceRate}% prior attendance`}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExplainTarget(item)}
                      className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-[#6366F1] text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <HelpCircle className="w-3 h-3" />
                      Why?
                    </button>
                    {item.lastReminderSentAt ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        Sent (In-App)
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={remindingId === item.id}
                        onClick={() => handleSendReminder(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6366F1] text-white text-[11px] font-semibold"
                      >
                        <BellRing className="w-3 h-3" />
                        Send Reminder
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openAppointmentDrawer(item.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[11px] font-semibold text-[#172B3A]"
                    >
                      Details
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Date &amp; Time (IST)</th>
                    <th className="py-3 px-4">Doctor &amp; Dept</th>
                    <th className="py-3 px-4">Operational Drivers &amp; History</th>
                    <th className="py-3 px-4">No-Show Probability</th>
                    <th className="py-3 px-4">Risk</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredList.map((item) => {
                    const barColor =
                      item.risk.tier === 'High'
                        ? 'bg-[#B91C1C]'
                        : item.risk.tier === 'Medium'
                          ? 'bg-[#B45309]'
                          : 'bg-[#15803D]';
                    const hasRecentCooldown = Boolean(item.lastReminderSentAt);

                    return (
                      <tr key={item.id} className="hover:bg-[#F7FAFA] transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <AvatarWithFallback
                              src={item.patient?.avatar}
                              name={item.patient?.fullName || 'Patient'}
                              size="xs"
                            />
                            <div>
                              <p className="font-semibold text-[#172B3A]">
                                {item.patient?.fullName || 'Patient'}
                              </p>
                              <p className="text-[11px] text-[#64748B] tabular-nums">
                                {item.patient?.code}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          <p className="font-semibold text-[#172B3A]">
                            {formatShortDate(item.date)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {item.risk.dayOfWeek} • {formatTime12h(item.time)} IST
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="font-medium text-[#172B3A]">{item.doctor?.name}</p>
                          <p className="text-[11px] text-[#64748B]">{item.department}</p>
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <p className="text-[11px] font-medium text-[#172B3A] truncate" title={item.risk.explanationSummary}>
                            {item.leadTimeDays}d lead • {item.risk.attendanceRate}% prior attendance
                            {item.risk.priorMissedCount > 0 ? ` (${item.risk.priorMissedCount} missed)` : ''}
                          </p>
                          <button
                            type="button"
                            onClick={() => setExplainTarget(item)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6366F1] hover:underline"
                          >
                            <HelpCircle className="w-3 h-3" />
                            Why? Inspect drivers
                          </button>
                        </td>
                        <td className="py-3 px-4 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${item.risk.probability}%` }}
                              />
                            </div>
                            <span className="font-bold tabular-nums text-[#172B3A] w-9 text-right">
                              {item.risk.probability}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusBadge status={item.risk.tier} label={item.risk.tier} />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {hasRecentCooldown ? (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#15803D]"
                                title={`In-app reminder logged at ${item.lastReminderSentAt}. Duplicate blocked for 12h.`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Sent (12h lock)
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={remindingId === item.id}
                                onClick={() => handleSendReminder(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-[11px] font-semibold"
                                title="Create in-app reminder notification & audit log"
                              >
                                <BellRing className="w-3 h-3" />
                                {remindingId === item.id ? 'Sending...' : 'Remind'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openAppointmentDrawer(item.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#0D9488] text-[11px] font-semibold text-[#172B3A]"
                              title="View Appointment Drawer"
                            >
                              <Eye className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setBookingContext({
                                  mode: 'reschedule',
                                  appointmentId: item.id,
                                });
                                navigate('/admin/book');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#0D9488] text-[11px] font-semibold text-[#0D9488]"
                              title="Reschedule"
                            >
                              <RefreshCw className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Reminder Audit Trail Footer */}
        {recentReminderLogs.length > 0 && (
          <div className="px-5 py-3.5 border-t border-slate-100 bg-[#F7FAFA] space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-[#0D9488]" />
              Recent In-App Reminder Audit Log (12-Hour Duplicate Prevention)
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {recentReminderLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="text-[11px] bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[#172B3A] truncate">{log.details}</span>
                  <span className="text-[#64748B] tabular-nums shrink-0">
                    {log.createdAt?.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Feature 2: Classification Model Evaluation (Held-Out Test Split) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h3 className="text-sm font-bold text-[#172B3A]">
              Classification Model Evaluation (Held-Out Test Dataset)
            </h3>
            <p className="text-xs text-[#64748B]">
              Metrics computed strictly on unseen 25% held-out split ({evalSplit.testRows || 0} test rows; {evalSplit.trainRows || 0} training rows) from {evalSplit.dbRowsUsed || 0} realized DB outcomes (Completed vs. Missed; {evalSplit.excludedCancelledDbRows || 0} cancellations excluded) + {evalSplit.syntheticRowsUsed || 0} clearly labelled synthetic demo rows.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200">
            Zero Data Leakage Split
          </span>
        </div>

        {mlPayload?.primaryModelReason && (
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 flex items-start gap-2.5 text-xs text-[#172B3A]">
            <Info className="w-4 h-4 text-[#6366F1] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-[#6366F1]">Primary Model Selection Rationale: </span>
              {mlPayload.primaryModelReason}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {modelMetrics.map((model) => {
            const isSelected = activeModelObj?.name === model.name;
            return (
              <button
                key={model.name}
                type="button"
                onClick={() => setSelectedModelName(model.name)}
                className={`text-left rounded-xl border p-4 shadow-card bg-white transition-all ${isSelected
                  ? 'border-[#6366F1] ring-2 ring-indigo-200'
                  : model.recommended
                    ? 'border-[#6366F1]/50'
                    : 'border-[#E2E8F0] hover:border-[#6366F1]/50'
                  }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-[#172B3A] flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[#6366F1]" />
                    {model.name}
                  </span>
                  {model.recommended && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-[#6366F1]">
                      Primary
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#172B3A] tabular-nums font-display">
                    {model.accuracy}%
                  </span>
                  <span className="text-[11px] text-[#64748B]">Test Accuracy</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-slate-100 text-[11px] tabular-nums">
                  <div>
                    <p className="text-[#64748B]">Prec.</p>
                    <p className="font-semibold text-[#172B3A]">{model.precision}%</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">Recall</p>
                    <p className="font-semibold text-[#172B3A]">{model.recall}%</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">F1</p>
                    <p className="font-semibold text-[#172B3A]">{model.f1 ?? '—'}%</p>
                  </div>
                  <div>
                    <p className="text-[#64748B]">AUC</p>
                    <p className="font-semibold text-[#172B3A]">{model.rocAuc}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Confusion Matrix + Classification Report Detail Panel */}
        {activeModelObj?.confusionMatrix && activeModelObj?.classificationReport && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
            <div className="lg:col-span-5 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Held-Out Confusion Matrix — {activeModelObj.name}
                </h4>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Actual outcome vs. predicted classification on unseen test split
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">True Attended (TN)</p>
                  <p className="text-xl font-bold text-emerald-800 tabular-nums mt-0.5">
                    {activeModelObj.confusionMatrix.tn}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-[10px] font-bold uppercase text-amber-700">False Risk Flag (FP)</p>
                  <p className="text-xl font-bold text-amber-800 tabular-nums mt-0.5">
                    {activeModelObj.confusionMatrix.fp}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                  <p className="text-[10px] font-bold uppercase text-rose-700">Missed No-Show (FN)</p>
                  <p className="text-xl font-bold text-rose-800 tabular-nums mt-0.5">
                    {activeModelObj.confusionMatrix.fn}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                  <p className="text-[10px] font-bold uppercase text-sky-700">True No-Show (TP)</p>
                  <p className="text-xl font-bold text-sky-800 tabular-nums mt-0.5">
                    {activeModelObj.confusionMatrix.tp}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Classification Report — {activeModelObj.name}
                </h4>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Per-class precision, recall, F1-score &amp; support from `sklearn.metrics.classification_report`
                </p>
              </div>
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                      <th className="py-2.5 px-3">Class</th>
                      <th className="py-2.5 px-3">Precision</th>
                      <th className="py-2.5 px-3">Recall</th>
                      <th className="py-2.5 px-3">F1-Score</th>
                      <th className="py-2.5 px-3">Support</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-[#15803D]">Attended (0)</td>
                      <td className="py-2.5 px-3">{activeModelObj.classificationReport.attended.precision}%</td>
                      <td className="py-2.5 px-3">{activeModelObj.classificationReport.attended.recall}%</td>
                      <td className="py-2.5 px-3 font-bold">{activeModelObj.classificationReport.attended.f1}%</td>
                      <td className="py-2.5 px-3">{activeModelObj.classificationReport.attended.support}</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-[#B91C1C]">No-Show (Missed) (1)</td>
                      <td className="py-2.5 px-3">{activeModelObj.classificationReport.noShow.precision}%</td>
                      <td className="py-2.5 px-3">{activeModelObj.classificationReport.noShow.recall}%</td>
                      <td className="py-2.5 px-3 font-bold">{activeModelObj.classificationReport.noShow.f1}%</td>
                      <td className="py-2.5 px-3">{activeModelObj.classificationReport.noShow.support}</td>
                    </tr>
                    <tr className="bg-[#F7FAFA] font-semibold">
                      <td className="py-2.5 px-3 text-[#172B3A]">Macro / Weighted F1</td>
                      <td className="py-2.5 px-3 text-[#64748B]" colSpan={2}>
                        Macro: {activeModelObj.classificationReport.macroAvgF1}%
                      </td>
                      <td className="py-2.5 px-3 text-[#6366F1]" colSpan={2}>
                        Weighted: {activeModelObj.classificationReport.weightedAvgF1}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Feature 5: Real SQLite Historical No-Show Analytics */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0D9488]" />
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Historical No-Show &amp; Attendance Analytics
              </h3>
              <p className="text-xs text-[#64748B]">
                Charts calculated strictly from live SQLite appointment records (no synthetic data)
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#CCFBF1]/70 text-[#115E59] border border-teal-200">
            <Database className="w-3.5 h-3.5" />
            {dbAnalytics.dataSource}
          </span>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4">
            <p className="text-xs font-semibold text-[#64748B]">Historical No-Shows (Missed)</p>
            <p className="text-2xl font-bold tabular-nums text-[#B91C1C] mt-1">
              {dbAnalytics.historicalSummary?.noShowCount ?? 0}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              {dbAnalytics.historicalSummary?.noShowRatePct ?? 0}% of realized visits
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4">
            <p className="text-xs font-semibold text-[#64748B]">Historical Attended</p>
            <p className="text-2xl font-bold tabular-nums text-[#15803D] mt-1">
              {dbAnalytics.historicalSummary?.attendedCount ?? 0}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              {dbAnalytics.historicalSummary?.attendanceRatePct ?? 100}% realized completion rate
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4">
            <p className="text-xs font-semibold text-[#64748B]">Cancelled (Excluded from ML No-Show)</p>
            <p className="text-2xl font-bold tabular-nums text-[#B45309] mt-1">
              {dbAnalytics.historicalSummary?.cancelledCount ?? 0}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Tracked separately (slots reopened)</p>
          </div>
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-4">
            <p className="text-xs font-semibold text-[#64748B]">Total Ledger Terminal Outcomes</p>
            <p className="text-2xl font-bold tabular-nums text-[#172B3A] mt-1">
              {dbAnalytics.historicalSummary?.totalHistorical ?? 0}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              Out of {dbAnalytics.historicalSummary?.totalAppointments ?? 0} total DB records
            </p>
          </div>
        </div>

        {dbAnalytics.reconciliation && (
          <div className="rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] px-4 py-3 text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="font-semibold text-[#172B3A]">
              SQLite Reconciliation ({dbAnalytics.reconciliation.totalAppointments} total):
            </span>
            <span>
              {dbAnalytics.reconciliation.binaryTrainingDbOutcomes} realized past/today DB outcomes ({dbAnalytics.reconciliation.attendedCompleted} Attended + {dbAnalytics.reconciliation.noShowMissed} Missed) •{' '}
              {dbAnalytics.reconciliation.cancelledTotal} Cancelled ({dbAnalytics.reconciliation.cancelledPastOrToday} past/today + {dbAnalytics.reconciliation.cancelledUpcomingDates} future-dated) •{' '}
              {dbAnalytics.reconciliation.activeUpcomingScheduled} active upcoming
            </span>
          </div>
        )}

        {/* Analytics Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Attendance vs No-Show Comparison */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
            <h4 className="text-sm font-bold text-[#172B3A]">
              Attendance vs. No-Show Comparison
            </h4>
            <p className="text-xs text-[#64748B] mb-4">
              Actual SQLite appointment outcome totals
            </p>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dbAnalytics.attendanceComparison} margin={{ top: 8, right: 8, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748B' }} angle={-12} textAnchor="end" height={44} interval={0} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }} />
                  <Bar dataKey="count" name="Appointments" radius={[6, 6, 0, 0]}>
                    {(dbAnalytics.attendanceComparison || []).map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Monthly No-Show Trends */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
            <h4 className="text-sm font-bold text-[#172B3A]">
              Monthly Attendance &amp; No-Show Trend
            </h4>
            <p className="text-xs text-[#64748B] mb-4">
              Historical counts &amp; missed-visit percentage by calendar month
            </p>
            {(!dbAnalytics.monthlyTrends || dbAnalytics.monthlyTrends.length === 0) ? (
              <EmptyState title="No monthly terminal history yet" description="Completed, missed, or cancelled records appear here grouped by month." />
            ) : (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dbAnalytics.monthlyTrends} margin={{ top: 8, right: 16, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#B91C1C' }} unit="%" />
                    <Tooltip contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar yAxisId="left" dataKey="attended" name="Attended" stackId="m" fill="#0D9488" />
                    <Bar yAxisId="left" dataKey="cancelled" name="Cancelled" stackId="m" fill="#F59E0B" />
                    <Bar yAxisId="left" dataKey="missed" name="Missed (No-Show)" stackId="m" fill="#EF4444" radius={[4, 4, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="noShowRatePct" name="No-Show %" stroke="#B91C1C" strokeWidth={2} dot={{ r: 4 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Department-Wise Attendance Trends */}
          <div className="lg:col-span-12 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5">
            <h4 className="text-sm font-bold text-[#172B3A]">
              Department-Wise Attendance Breakdown
            </h4>
            <p className="text-xs text-[#64748B] mb-4">
              Completed, cancelled, missed &amp; upcoming volumes per outpatient clinic department (live DB records)
            </p>
            {(!dbAnalytics.departmentAttendance || dbAnalytics.departmentAttendance.length === 0) ? (
              <EmptyState title="No department attendance logs yet" description="Department metrics populate automatically from appointment records." />
            ) : (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dbAnalytics.departmentAttendance} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} angle={-12} textAnchor="end" height={44} interval={0} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                    <Tooltip contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="completed" name="Completed" stackId="d" fill="#0D9488" />
                    <Bar dataKey="upcoming" name="Upcoming" stackId="d" fill="#3B82F6" />
                    <Bar dataKey="cancelled" name="Cancelled" stackId="d" fill="#F59E0B" />
                    <Bar dataKey="missed" name="Missed (No-Show)" stackId="d" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feature 3: Model-Supported Prediction Explanation Modal */}
      <Modal
        open={Boolean(explainTarget)}
        onClose={() => setExplainTarget(null)}
        title="Model-Supported Prediction Explanation"
        subtitle={
          explainTarget
            ? `${explainTarget.patient?.fullName || 'Patient'} • ${formatShortDate(explainTarget.date)} ${formatTime12h(explainTarget.time)} IST (${explainTarget.department})`
            : ''
        }
        maxWidth="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setExplainTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B]"
            >
              Close
            </button>
            {explainTarget && !explainTarget.lastReminderSentAt && (
              <button
                type="button"
                onClick={() => handleSendReminder(explainTarget)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold"
              >
                <BellRing className="w-3.5 h-3.5" />
                Send In-App Reminder
              </button>
            )}
          </>
        }
      >
        {explainTarget && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#64748B]">
                  Predicted No-Show Probability
                </p>
                <p className="text-2xl font-bold tabular-nums text-[#172B3A] mt-0.5">
                  {explainTarget.risk.probability}%
                </p>
                {explainTarget.risk.baselineProbabilityPct !== undefined && (
                  <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                    Median-feature model baseline: {explainTarget.risk.baselineProbabilityPct}%
                  </p>
                )}
              </div>
              <StatusBadge status={explainTarget.risk.tier} label={`${explainTarget.risk.tier} Risk`} />
            </div>

            <div className="space-y-2">
              <p className="font-bold text-[#172B3A]">
                Feature Sensitivity Breakdown (vs. Training Median Baseline)
              </p>
              {(explainTarget.risk.contributions || []).map((c) => {
                const isUp = c.deltaPct > 0.5;
                const isDown = c.deltaPct < -0.5;
                return (
                  <div
                    key={c.feature}
                    className="p-3 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#172B3A]">{c.label}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{c.fact}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${isUp
                        ? 'bg-[#FEE2E2] text-[#B91C1C]'
                        : isDown
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-slate-100 text-[#64748B]'
                        }`}
                    >
                      {isUp ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : isDown ? (
                        <TrendingDown className="w-3 h-3" />
                      ) : null}
                      {c.deltaPct > 0 ? `+${c.deltaPct}%` : `${c.deltaPct}%`}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Operational &amp; Mathematical Notice: Values above show single-feature model sensitivity relative to the median training profile — they are classifier estimates rather than proven causal real-world effects. Dispatching an in-app reminder updates reminder status in the model, but does not guarantee attendance.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
