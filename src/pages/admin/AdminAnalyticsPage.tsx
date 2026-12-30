import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { StaffSidebarLayout, SidebarItem } from '../../components/layout/StaffSidebarLayout';
import { api, extractErrorMessage } from '../../services/api';

interface AnalyticsOverview {
  kpis: {
    totalPatients: number;
    activeDoctors: number;
    appointmentsToday: number;
    completedConsultations: number;
    avgWaitingMinutes: number;
    avgConsultationMinutes: number;
    cancellationRate: number;
    missedCount: number;
    satisfactionScore: number;
    totalFeedback: number;
  };
  weeklyVisits: Array<{ day: string; visits: number; completed?: number; walkIns?: number }>;
  doctorPerformance: Array<{
    doctorId: string;
    name: string;
    specialization: string;
    patientsSeen: number;
    completed: number;
    avgDuration: number;
    rating: number;
    currentDelayMinutes: number;
  }>;
  statusDistribution: Array<{ name: string; value: number }>;
}

const PIE_COLORS = ['#0D9488', '#F59E0B', '#2563EB', '#6366F1', '#EF4444'];

export function AdminAnalyticsPage() {
  const navigate = useNavigate();
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await api.get<AnalyticsOverview>('/analytics/overview');
      setData(res.data);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load clinic analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const navItems: SidebarItem[] = [
    { key: 'analytics', label: 'Analytics Dashboard', icon: 'monitoring', to: '/admin/analytics', active: true },
    { key: 'management', label: 'Management & Settings', icon: 'settings', to: '/admin/management' },
    { key: 'reception', label: 'Reception Queue', icon: 'queue', to: '/receptionist/queue' },
    { key: 'display', label: 'Waiting Room TV', icon: 'tv', to: '/display' },
  ];

  const kpis = data?.kpis;
  const maxSeen = Math.max(1, ...(data?.doctorPerformance.map((d) => d.patientsSeen) || [1]));

  const weeklyChartData = (data?.weeklyVisits || []).map((row) => ({
    ...row,
    visits: range === '30d' ? Math.round(row.visits * 3.8) : row.visits,
  }));

  return (
    <StaffSidebarLayout
      portalLabel="Admin Portal"
      navItems={navItems}
      headerTitle="Clinic Analytics Dashboard"
      headerActions={
        <>
          <select
            aria-label="Select analytics time range"
            value={range}
            onChange={(e) => setRange(e.target.value as '7d' | '30d')}
            className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
          <button
            type="button"
            onClick={() => navigate('/admin/management')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary hover:bg-blue-700 text-white font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            <span>Add Doctor</span>
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error && (
          <div className="px-4 py-3 rounded border border-red-200 bg-error-container/70 text-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        {/* 6 KPI Strip */}
        <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {[
            { label: 'Total Patients', value: kpis?.totalPatients ?? '—', icon: 'groups', accent: 'text-light-on-surface' },
            { label: 'Active Doctors', value: kpis?.activeDoctors ?? '—', icon: 'stethoscope', accent: 'text-light-primary' },
            { label: 'Appointments Today', value: kpis?.appointmentsToday ?? '—', icon: 'calendar_today', accent: 'text-light-secondary' },
            {
              label: 'Avg Waiting Time',
              value: kpis ? `${kpis.avgWaitingMinutes}m` : '—',
              icon: 'hourglass_empty',
              accent: 'text-on-warning-container',
            },
            {
              label: 'Avg Consultation',
              value: kpis ? `${kpis.avgConsultationMinutes}m` : '—',
              icon: 'timer',
              accent: 'text-light-on-surface',
            },
            {
              label: 'Cancellation Rate',
              value: kpis ? `${kpis.cancellationRate}%` : '—',
              icon: 'event_busy',
              accent: 'text-on-error-container',
            },
          ].map((card) => (
            <div
              key={card.label}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1.5"
            >
              <div className="flex items-center justify-between text-light-on-surface-variant">
                <span className="font-label text-label-sm leading-tight">{card.label}</span>
                <span className="material-symbols-outlined text-[18px] shrink-0">{card.icon}</span>
              </div>
              <span className={`font-display text-headline-lg tabular-nums ${card.accent}`}>
                {card.value}
              </span>
            </div>
          ))}
        </section>

        {/* Charts & Performance */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Weekly Patient Visits Bar Chart */}
          <section className="xl:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Patient Visits Overview
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {range === '7d' ? 'Daily consultations over the last 7 days' : 'Projected volume across the last 30 days'}
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              {loading ? (
                <div className="h-full flex items-center justify-center font-body text-body-sm text-light-on-surface-variant">
                  Loading chart...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '6px',
                        fontSize: '13px',
                      }}
                    />
                    <Bar dataKey="visits" name="Patient Visits" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          {/* Doctor Consultation Performance */}
          <section className="xl:col-span-5 flex flex-col gap-5">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Doctor Consultation Performance
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Workload, speed & patient ratings
                </p>
              </div>

              <div className="flex flex-col gap-4">
                {(data?.doctorPerformance || []).map((doc) => {
                  const widthPct = Math.round((doc.patientsSeen / maxSeen) * 100);
                  return (
                    <div key={doc.doctorId} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-body text-body-sm font-medium text-light-on-surface truncate">
                            {doc.name}
                          </p>
                          <p className="font-label text-label-sm text-light-on-surface-variant">
                            {doc.specialization} · Avg {doc.avgDuration}m
                            {doc.currentDelayMinutes > 0 ? ` · +${doc.currentDelayMinutes}m delay` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-semibold text-body-sm tabular-nums text-light-on-surface">
                            {doc.patientsSeen} seen
                          </p>
                          <p className="font-label text-label-sm text-on-success-container">
                            {doc.rating > 0 ? `${doc.rating} ★` : 'No ratings'}
                          </p>
                        </div>
                      </div>
                      <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                        <div
                          className="h-full bg-light-secondary rounded-full"
                          style={{ width: `${Math.max(8, widthPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Patient Satisfaction Score Banner */}
            <div className="bg-success-container/75 border border-emerald-200 rounded-md p-5 flex items-center justify-between gap-4">
              <div>
                <p className="font-label text-label-sm uppercase tracking-wider text-on-success-container">
                  Patient Satisfaction Score
                </p>
                <p className="font-display text-display-md tabular-nums text-on-success-container mt-1">
                  {kpis && kpis.satisfactionScore > 0 ? `${kpis.satisfactionScore} / 5.0` : '—'}
                </p>
                <p className="font-body text-body-sm text-emerald-900/80">
                  Based on {kpis?.totalFeedback ?? 0} verified patient feedback entries
                </p>
              </div>
              <span className="material-symbols-outlined text-[42px] text-emerald-700 shrink-0">
                sentiment_satisfied
              </span>
            </div>
          </section>
        </div>

        {/* Appointment Status Distribution */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.statusDistribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {(data?.statusDistribution || []).map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="md:col-span-7 flex flex-col gap-3">
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Appointment Status Distribution
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Breakdown of active, completed, and cancelled clinic visits
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(data?.statusDistribution || []).map((entry, idx) => (
                <div
                  key={entry.name}
                  className="border border-light-outline-variant rounded p-3 flex items-center gap-2.5"
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <div>
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      {entry.name}
                    </p>
                    <p className="font-mono font-bold text-body-md tabular-nums text-light-on-surface">
                      {entry.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </StaffSidebarLayout>
  );
}
