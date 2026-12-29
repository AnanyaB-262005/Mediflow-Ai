import React, { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  Activity,
  HeartPulse,
  Layers,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { CLUSTERING_DATA } from '../data/mockClinicData';
import { analyticsService } from '../services/analyticsService';
import { clinicApi } from '../services/apiClient';

export default function Analytics() {
  const { appointments, backendStatus } = useClinic();
  const [forecastTab, setForecastTab] = useState('daily'); // 'daily' | 'weekly' | 'department'
  const [horizonDays, setHorizonDays] = useState(6);
  const [selectedClusterId, setSelectedClusterId] = useState(null);

  const [forecastApiData, setForecastApiData] = useState(null);
  const [clusterApiData, setClusterApiData] = useState(null);

  useEffect(() => {
    if (backendStatus !== 'connected') return;
    let active = true;
    Promise.all([clinicApi.getForecast(horizonDays), clinicApi.getClusters()])
      .then(([fc, cl]) => {
        if (!active) return;
        setForecastApiData(fc);
        setClusterApiData(cl);
      })
      .catch(() => {
        // Fallback to client analytics
      });
    return () => {
      active = false;
    };
  }, [backendStatus, horizonDays, appointments]);

  const dailySeries = useMemo(() => {
    if (backendStatus === 'connected' && forecastApiData?.daily) {
      return forecastApiData.daily;
    }
    return analyticsService.getDailyForecast(appointments, horizonDays, 5);
  }, [backendStatus, forecastApiData, appointments, horizonDays]);

  const weeklySeries = useMemo(() => {
    if (backendStatus === 'connected' && forecastApiData?.weekly) {
      return forecastApiData.weekly;
    }
    const total = appointments.length;
    return [
      { label: 'Dec W1', actual: 26, predicted: 25 },
      { label: 'Dec W2', actual: 31, predicted: 29 },
      { label: 'Dec W3', actual: Math.max(18, Math.round(total * 0.45)), predicted: 33 },
      { label: 'Dec W4 (Cur)', actual: Math.max(14, Math.round(total * 0.55)), predicted: 36 },
      { label: 'Jan W1 (Est)', actual: null, predicted: 39 },
      { label: 'Jan W2 (Est)', actual: null, predicted: 41 },
    ];
  }, [backendStatus, forecastApiData, appointments.length]);

  const departmentSeries = useMemo(() => {
    if (backendStatus === 'connected' && forecastApiData?.department) {
      return forecastApiData.department;
    }
    return analyticsService.getDepartmentDemand(appointments);
  }, [backendStatus, forecastApiData, appointments]);

  const activeSeries =
    forecastTab === 'daily'
      ? dailySeries
      : forecastTab === 'weekly'
      ? weeklySeries
      : departmentSeries;

  const clusters = useMemo(() => {
    if (backendStatus === 'connected' && clusterApiData?.clusters?.length) {
      return clusterApiData.clusters;
    }
    return CLUSTERING_DATA;
  }, [backendStatus, clusterApiData]);

  const visibleClusters = useMemo(() => {
    if (!selectedClusterId) return clusters;
    return clusters.filter((c) => c.id === selectedClusterId);
  }, [clusters, selectedClusterId]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Appointment Demand Forecasting */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#6366F1] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
                  Appointment Demand Forecasting
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200">
                  <Sparkles className="w-3 h-3" />
                  {backendStatus === 'connected' && forecastApiData?.method
                    ? forecastApiData.method
                    : 'Historical Actual vs. Forecast'}
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                {forecastApiData?.dataNote ||
                  'Capacity planning trends separating observed historical volume (solid teal) from predicted demand (dashed indigo).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {forecastTab === 'daily' && (
              <select
                value={horizonDays}
                onChange={(e) => setHorizonDays(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] text-[#172B3A]"
              >
                <option value={6}>Last 6 + Next 5 Days</option>
                <option value={10}>Last 10 + Next 5 Days</option>
              </select>
            )}

            <div className="inline-flex rounded-xl bg-[#F7FAFA] p-1 border border-[#E2E8F0]">
              {[
                { id: 'daily', label: 'Daily Volume' },
                { id: 'weekly', label: 'Weekly Volume' },
                { id: 'department', label: 'Department Demand' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setForecastTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    forecastTab === tab.id
                      ? 'bg-[#0D9488] text-white shadow-sm'
                      : 'text-[#64748B] hover:text-[#172B3A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h-[310px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {forecastTab === 'department' ? (
              <BarChart
                data={activeSeries}
                margin={{ top: 10, right: 16, left: -16, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="actual"
                  name="Observed Booked"
                  fill="#0D9488"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="predicted"
                  name="Forecasted Demand"
                  fill="#6366F1"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            ) : (
              <AreaChart
                data={activeSeries}
                margin={{ top: 10, right: 16, left: -16, bottom: 10 }}
              >
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="predGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.16} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="actual"
                  name="Historical Actual"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  fill="url(#actualGrad)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Predicted Demand"
                  stroke="#6366F1"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  fill="url(#predGrad)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Appointment Clustering */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#172B3A]">
                  Appointment Clustering{' '}
                  {clusterApiData?.algorithm ? `(${clusterApiData.algorithm})` : ''}
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {clusterApiData?.dataNote ||
                    'Slot Hour vs. Cancellation % across operational scheduling cohorts'}
                </p>
              </div>
            </div>
            {selectedClusterId && (
              <button
                type="button"
                onClick={() => setSelectedClusterId(null)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#CCFBF1]/70 text-[#115E59]"
              >
                Show All Clusters
              </button>
            )}
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 16, bottom: 16, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Hour of Day"
                  domain={[8.5, 17.5]}
                  tickFormatter={(v) => `${Math.floor(v)}:00`}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Cancellation %"
                  unit="%"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <ZAxis type="number" dataKey="z" range={[100, 500]} name="Volume" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {visibleClusters.map((cluster) => (
                  <Scatter
                    key={cluster.id}
                    name={cluster.name}
                    data={cluster.points}
                    fill={cluster.color}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-4">
          {clusters.map((cluster) => {
            const active = selectedClusterId === cluster.id;
            return (
              <button
                key={cluster.id}
                type="button"
                onClick={() =>
                  setSelectedClusterId((prev) =>
                    prev === cluster.id ? null : cluster.id
                  )
                }
                className={`w-full text-left bg-white rounded-xl border p-5 shadow-card transition-all ${
                  active ? 'border-[#0D9488] ring-1 ring-[#0D9488]' : 'border-[#E2E8F0] hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: cluster.color }}
                    />
                    <div>
                      <h4 className="text-sm font-bold text-[#172B3A]">{cluster.name}</h4>
                      <p className="text-[11px] font-medium text-[#64748B] tabular-nums">
                        Time Pattern: {cluster.timeWindow}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F7FAFA] border border-[#E2E8F0] text-[#172B3A] text-[11px] font-bold tabular-nums">
                    {cluster.appointmentCount} visits ({cluster.sharePct}%)
                  </span>
                </div>

                <p className="text-xs text-[#64748B] mt-2.5 leading-relaxed">
                  {cluster.description}
                </p>

                <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="flex items-center justify-between bg-[#F7FAFA] px-3 py-1.5 rounded-lg">
                    <span className="text-[#64748B] flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5" />
                      Cancel Rate
                    </span>
                    <span className="font-bold text-[#172B3A]">{cluster.noShowRate}%</span>
                  </div>
                  <div className="flex items-center justify-between bg-[#F7FAFA] px-3 py-1.5 rounded-lg">
                    <span className="text-[#64748B] flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5" />
                      Avg Lead
                    </span>
                    <span className="font-bold text-[#172B3A]">{cluster.avgLeadDays}d</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
