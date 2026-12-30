import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../../components/common/StatusBadge';
import { StaffSidebarLayout, SidebarItem } from '../../components/layout/StaffSidebarLayout';
import { api, extractErrorMessage, getClinicSocket, getTodayYmd } from '../../services/api';
import { Doctor, PriorityLevel, QueueEntry, QueueStatus, WaitingListItem } from '../../types';

interface QueueMetrics {
  totalToday: number;
  checkedIn: number;
  waiting: number;
  inConsultation: number;
  completed: number;
}

const DEFAULT_METRICS: QueueMetrics = {
  totalToday: 0,
  checkedIn: 0,
  waiting: 0,
  inConsultation: 0,
  completed: 0,
};

export function ReceptionistQueuePage() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [metrics, setMetrics] = useState<QueueMetrics>(DEFAULT_METRICS);
  const [waitingList, setWaitingList] = useState<WaitingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Delay modal / inline state
  const [delayMinutes, setDelayMinutes] = useState<number>(0);
  const [delayReason, setDelayReason] = useState('');
  const [showDelayPanel, setShowDelayPanel] = useState(false);

  // Priority modal state
  const [priorityTarget, setPriorityTarget] = useState<QueueEntry | null>(null);
  const [priorityChoice, setPriorityChoice] = useState<PriorityLevel>('SENIOR_CITIZEN');
  const [priorityReason, setPriorityReason] = useState('');

  // Status filter
  const [filterMode, setFilterMode] = useState<'ALL' | 'ACTIVE' | 'DONE'>('ALL');

  const fetchDoctors = useCallback(async () => {
    try {
      const res = await api.get<{ doctors: Doctor[] }>('/doctors');
      const list = res.data.doctors || [];
      setDoctors(list);
      setSelectedDoctorId((prev) => {
        if (prev && list.some((d) => d.id === prev)) return prev;
        return list[0]?.id || '';
      });
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err, 'Unable to load clinic doctors.') });
    }
  }, []);

  const fetchQueueAndWaitlist = useCallback(async (docId: string) => {
    try {
      const [qRes, wlRes] = await Promise.all([
        api.get<{ queue: QueueEntry[]; metrics: QueueMetrics; doctor: Doctor | null }>('/queue', {
          params: { date: getTodayYmd(), ...(docId ? { doctorId: docId } : {}) },
        }),
        api.get<{ waitingList: WaitingListItem[] }>('/waiting-list'),
      ]);
      setQueue(qRes.data.queue || []);
      setMetrics(qRes.data.metrics || DEFAULT_METRICS);
      setWaitingList((wlRes.data.waitingList || []).filter((w) => w.status === 'WAITING'));
      if (qRes.data.doctor) {
        setDelayMinutes(qRes.data.doctor.currentDelayMinutes || 0);
        setDelayReason(qRes.data.doctor.delayReason || '');
      }
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err, 'Unable to load queue.') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  useEffect(() => {
    if (!selectedDoctorId) return;
    fetchQueueAndWaitlist(selectedDoctorId);
  }, [selectedDoctorId, fetchQueueAndWaitlist]);

  // Real-time Socket.IO subscription
  useEffect(() => {
    const socket = getClinicSocket();
    const events = [
      'queueUpdated',
      'patientCheckedIn',
      'consultationStarted',
      'consultationCompleted',
      'waitingTimeUpdated',
      'priorityChanged',
      'appointmentCancelled',
    ];
    const refresh = () => {
      if (selectedDoctorId) {
        fetchQueueAndWaitlist(selectedDoctorId);
      }
      fetchDoctors();
    };
    events.forEach((ev) => socket.on(ev, refresh));
    return () => {
      events.forEach((ev) => socket.off(ev, refresh));
    };
  }, [selectedDoctorId, fetchQueueAndWaitlist, fetchDoctors]);

  const activeDoctor = doctors.find((d) => d.id === selectedDoctorId) || null;
  const nowServing = queue.find((q) => q.status === 'IN_CONSULTATION') || null;
  const upNextEntries = queue.filter(
    (q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED'
  );

  const visibleQueue = queue.filter((q) => {
    if (filterMode === 'ACTIVE') {
      return (
        q.status === 'IN_CONSULTATION' ||
        q.status === 'CHECKED_IN' ||
        q.status === 'WAITING' ||
        q.status === 'BOOKED'
      );
    }
    if (filterMode === 'DONE') {
      return q.status === 'COMPLETED' || q.status === 'CANCELLED' || q.status === 'MISSED';
    }
    return true;
  });

  async function handleCallNext() {
    if (!selectedDoctorId) return;
    setBusyId('call-next');
    setBanner(null);
    try {
      const res = await api.post<{ queueEntry: QueueEntry }>('/queue/call-next', {
        doctorId: selectedDoctorId,
      });
      setBanner({
        type: 'success',
        text: `Now serving Token ${res.data.queueEntry.tokenNumber} (${res.data.queueEntry.patientName}).`,
      });
      await fetchQueueAndWaitlist(selectedDoctorId);
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusChange(entry: QueueEntry, nextStatus: QueueStatus) {
    setBusyId(entry.id);
    setBanner(null);
    try {
      await api.patch(`/queue/${entry.id}/status`, { status: nextStatus });
      setBanner({
        type: 'success',
        text: `Token ${entry.tokenNumber} moved to ${nextStatus.replace('_', ' ')}.`,
      });
      await fetchQueueAndWaitlist(selectedDoctorId);
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveDelay(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDoctorId) return;
    setBusyId('delay');
    setBanner(null);
    try {
      await api.patch(`/doctors/${selectedDoctorId}/delay`, {
        delayMinutes: Number(delayMinutes) || 0,
        reason: delayReason,
      });
      setBanner({
        type: 'success',
        text:
          delayMinutes > 0
            ? `Schedule delay set to +${delayMinutes} min. Waiting times recalculated and patients notified.`
            : 'Doctor schedule reset to on-time.',
      });
      setShowDelayPanel(false);
      await Promise.all([fetchDoctors(), fetchQueueAndWaitlist(selectedDoctorId)]);
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSavePriority(e: React.FormEvent) {
    e.preventDefault();
    if (!priorityTarget) return;
    setBusyId(priorityTarget.id);
    setBanner(null);
    try {
      await api.patch(`/queue/${priorityTarget.id}/priority`, {
        priority: priorityChoice,
        reason: priorityReason || 'Updated per clinic triage policy',
      });
      setBanner({
        type: 'success',
        text: `Priority updated for ${priorityTarget.patientName} (${priorityTarget.tokenNumber}).`,
      });
      setPriorityTarget(null);
      setPriorityReason('');
      await fetchQueueAndWaitlist(selectedDoctorId);
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickAssignWaitlist(item: WaitingListItem) {
    setBusyId(item.id);
    setBanner(null);
    try {
      const res = await api.post<{ appointment: { tokenNumber: string } }>(
        `/waiting-list/${item.id}/assign`,
        { appointmentTime: 'Next Open Slot' }
      );
      setBanner({
        type: 'success',
        text: `Assigned ${item.patientName} from waiting list — Token ${res.data.appointment.tokenNumber}.`,
      });
      await fetchQueueAndWaitlist(selectedDoctorId);
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  const navItems: SidebarItem[] = [
    { key: 'queue', label: 'Live Queue', icon: 'queue', to: '/receptionist/queue', active: true },
    {
      key: 'appointments',
      label: 'Appointments',
      icon: 'calendar_month',
      to: '/receptionist/appointments',
    },
    {
      key: 'walkin',
      label: 'Walk-in Registration',
      icon: 'person_add',
      to: '/receptionist/appointments#walkin',
    },
    {
      key: 'waitlist',
      label: 'Waiting List',
      icon: 'hourglass_top',
      to: '/receptionist/appointments#waitlist',
    },
    { key: 'display', label: 'Waiting Room TV', icon: 'tv', to: '/display' },
  ];

  const kpiCards = [
    { label: 'Total Today', value: metrics.totalToday, icon: 'groups', color: 'text-light-on-surface' },
    { label: 'Checked In', value: metrics.checkedIn, icon: 'fact_check', color: 'text-light-secondary' },
    { label: 'Waiting', value: metrics.waiting, icon: 'hourglass_empty', color: 'text-on-warning-container' },
    {
      label: 'In Consultation',
      value: metrics.inConsultation,
      icon: 'stethoscope',
      color: 'text-light-primary',
    },
    { label: 'Completed', value: metrics.completed, icon: 'task_alt', color: 'text-on-success-container' },
  ];

  return (
    <StaffSidebarLayout
      portalLabel="Reception Desk"
      navItems={navItems}
      headerTitle="Live Queue Management"
      headerActions={
        <>
          <button
            type="button"
            onClick={() => navigate('/receptionist/appointments#walkin')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            <span>Add Walk-in Token</span>
          </button>
          <button
            type="button"
            onClick={handleCallNext}
            disabled={busyId === 'call-next' || !selectedDoctorId}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-light-primary hover:bg-blue-700 disabled:opacity-60 text-white font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-[18px]">campaign</span>
            <span>{busyId === 'call-next' ? 'Calling...' : 'Call Next Patient'}</span>
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {banner && (
          <div
            role="status"
            className={`px-4 py-3 rounded border font-body text-body-sm flex items-center justify-between gap-3 ${
              banner.type === 'success'
                ? 'bg-success-container/60 border-emerald-200 text-on-success-container'
                : 'bg-error-container/70 border-red-200 text-on-error-container'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-current opacity-80 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {/* 5 KPI Summary Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between text-light-on-surface-variant">
                <span className="font-label text-label-sm">{card.label}</span>
                <span className="material-symbols-outlined text-[18px]">{card.icon}</span>
              </div>
              <span className={`font-display text-headline-lg tabular-nums ${card.color}`}>
                {card.value}
              </span>
            </div>
          ))}
        </section>

        {/* Doctor selector & delay control */}
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="queue-doctor-select"
                className="font-label text-label-sm text-light-on-surface-variant"
              >
                Doctor Queue
              </label>
              <select
                id="queue-doctor-select"
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
              >
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — {doc.specialization} (Room {doc.roomNumber})
                  </option>
                ))}
              </select>
              {activeDoctor && activeDoctor.currentDelayMinutes > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                  <span className="material-symbols-outlined text-[15px]">schedule</span>
                  Delayed +{activeDoctor.currentDelayMinutes} min
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDelayPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]">timer</span>
                <span>Adjust Delay</span>
              </button>
              <div className="flex rounded border border-light-outline-variant overflow-hidden">
                {(['ALL', 'ACTIVE', 'DONE'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilterMode(mode)}
                    className={`px-3 py-1.5 font-label text-label-sm ${
                      filterMode === mode
                        ? 'bg-light-primary text-white'
                        : 'bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    {mode === 'ALL' ? 'All' : mode === 'ACTIVE' ? 'Active' : 'Completed'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {showDelayPanel && activeDoctor && (
            <form
              onSubmit={handleSaveDelay}
              className="pt-4 border-t border-light-outline-variant grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                  Delay (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded border border-light-outline-variant font-mono text-body-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                  Reason (shown to waiting patients)
                </label>
                <input
                  type="text"
                  value={delayReason}
                  onChange={(e) => setDelayReason(e.target.value)}
                  placeholder="e.g., Extended emergency consultation"
                  className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busyId === 'delay'}
                  className="flex-1 px-3 py-2 rounded bg-light-secondary hover:bg-teal-800 text-white font-label text-label-sm"
                >
                  Apply Delay
                </button>
                <button
                  type="button"
                  onClick={() => setShowDelayPanel(false)}
                  className="px-3 py-2 rounded border border-light-outline-variant font-label text-label-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Main 2-column grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Live Queue Table */}
          <section className="xl:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="px-5 py-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  {activeDoctor ? `${activeDoctor.name}'s Queue` : 'Queue'}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {activeDoctor
                    ? `Room ${activeDoctor.roomNumber} · Avg consult ${activeDoctor.avgDurationMinutes || activeDoctor.averageConsultationDuration} min`
                    : 'Select a doctor to manage tokens'}
                </p>
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                {visibleQueue.length} entries
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Token</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Est. Wait</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center font-body text-body-sm text-light-on-surface-variant">
                        Loading live queue...
                      </td>
                    </tr>
                  ) : visibleQueue.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center font-body text-body-sm text-light-on-surface-variant">
                        No queue entries match this filter.
                      </td>
                    </tr>
                  ) : (
                    visibleQueue.map((entry) => {
                      const isDone =
                        entry.status === 'COMPLETED' ||
                        entry.status === 'CANCELLED' ||
                        entry.status === 'MISSED';
                      return (
                        <tr
                          key={entry.id}
                          className={`hover:bg-light-surface-container-low/60 ${
                            entry.status === 'IN_CONSULTATION' ? 'bg-light-primary-container/30' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-body-md text-light-on-surface tabular-nums">
                              {entry.tokenNumber}
                            </span>
                            {entry.bookingType === 'WALK_IN' && (
                              <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-light-surface-container text-light-on-surface-variant font-label text-[10px]">
                                Walk-in
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-body text-body-sm font-medium text-light-on-surface">
                              {entry.patientName}
                            </p>
                            <p className="font-mono text-label-sm text-light-on-surface-variant">
                              {entry.appointmentId}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <PriorityBadge priority={entry.priority} />
                          </td>
                          <td className="py-3.5 px-4 font-mono text-body-sm tabular-nums text-light-on-surface">
                            {isDone
                              ? '—'
                              : entry.status === 'IN_CONSULTATION'
                              ? 'Serving'
                              : `~${entry.estimatedWaitMinutes} min`}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge status={entry.status} />
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {entry.status === 'BOOKED' && (
                                <button
                                  type="button"
                                  disabled={busyId === entry.id}
                                  onClick={() => handleStatusChange(entry, 'CHECKED_IN')}
                                  className="px-2.5 py-1 rounded bg-light-secondary text-white font-label text-label-sm hover:bg-teal-800 disabled:opacity-50"
                                >
                                  Check In
                                </button>
                              )}
                              {(entry.status === 'CHECKED_IN' || entry.status === 'WAITING') && (
                                <button
                                  type="button"
                                  disabled={busyId === entry.id || Boolean(nowServing)}
                                  title={
                                    nowServing
                                      ? `Complete ${nowServing.tokenNumber} first`
                                      : 'Start consultation'
                                  }
                                  onClick={() => handleStatusChange(entry, 'IN_CONSULTATION')}
                                  className="px-2.5 py-1 rounded bg-light-primary text-white font-label text-label-sm hover:bg-blue-700 disabled:opacity-40"
                                >
                                  Start
                                </button>
                              )}
                              {entry.status === 'IN_CONSULTATION' && (
                                <button
                                  type="button"
                                  disabled={busyId === entry.id}
                                  onClick={() => handleStatusChange(entry, 'COMPLETED')}
                                  className="px-2.5 py-1 rounded bg-emerald-700 text-white font-label text-label-sm hover:bg-emerald-800 disabled:opacity-50"
                                >
                                  Mark Done
                                </button>
                              )}
                              {!isDone && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPriorityTarget(entry);
                                      setPriorityChoice(entry.priority);
                                      setPriorityReason(entry.priorityReason || '');
                                    }}
                                    className="px-2 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant"
                                  >
                                    Priority
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === entry.id}
                                    onClick={() => handleStatusChange(entry, 'CANCELLED')}
                                    className="px-2 py-1 rounded border border-red-200 hover:bg-error-container/50 font-label text-label-sm text-on-error-container disabled:opacity-50"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Right Aside: Dark TV Display Preview + Waiting List */}
          <aside className="xl:col-span-4 flex flex-col gap-6">
            {/* Dark Waiting-Room Display Preview */}
            <div className="bg-slate-900 text-white rounded-md p-5 border border-slate-800 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-label text-label-sm uppercase tracking-wider text-teal-300">
                    Now Serving · अभी बुलाया जा रहा है
                  </p>
                  <p className="font-body text-body-sm text-slate-400">
                    {activeDoctor ? `Room ${activeDoctor.roomNumber} · ${activeDoctor.name}` : 'Waiting Room Board'}
                  </p>
                </div>
                <Link
                  to="/display"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-label text-label-sm text-slate-100 whitespace-nowrap"
                >
                  <span>Full TV</span>
                  <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                </Link>
              </div>

              <div className="bg-slate-800/80 border border-slate-700 rounded p-4 text-center">
                <p className="font-display text-[48px] leading-none font-bold font-mono tabular-nums text-white">
                  {nowServing ? nowServing.tokenNumber : '—'}
                </p>
                <p className="font-body text-body-md text-slate-200 mt-2">
                  {nowServing ? nowServing.patientName : 'No patient in consultation'}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <p className="font-label text-label-sm uppercase tracking-wider text-slate-400">
                  Up Next · अगला क्रम
                </p>
                {upNextEntries.slice(0, 3).length === 0 ? (
                  <p className="font-body text-body-sm text-slate-400">Queue is currently clear.</p>
                ) : (
                  upNextEntries.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-3 py-2 rounded bg-slate-800/60 border border-slate-700/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono font-bold text-title-lg text-teal-300 tabular-nums">
                          {item.tokenNumber}
                        </span>
                        <span className="font-body text-body-sm text-slate-100 truncate">
                          {item.patientName}
                        </span>
                      </div>
                      <span className="font-mono text-label-sm text-slate-300 tabular-nums whitespace-nowrap">
                        ~{item.estimatedWaitMinutes}m
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Waiting List Quick Assign */}
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Slot Waiting List
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Quickly fill cancelled slots
                  </p>
                </div>
                <Link
                  to="/receptionist/appointments#waitlist"
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  View all
                </Link>
              </div>

              {waitingList.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No patients waiting for an earlier slot.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {waitingList.slice(0, 4).map((wl) => (
                    <div
                      key={wl.id}
                      className="border border-light-outline-variant rounded p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-body text-body-sm font-medium text-light-on-surface truncate">
                          {wl.patientName}
                        </p>
                        <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                          {wl.doctorName} · {wl.preferredWindow}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === wl.id}
                        onClick={() => handleQuickAssignWaitlist(wl)}
                        className="px-2.5 py-1.5 rounded bg-light-primary-container text-light-on-primary-container hover:bg-blue-100 font-label text-label-sm whitespace-nowrap disabled:opacity-50"
                      >
                        Assign Slot
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Priority Update Modal */}
      {priorityTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePriority}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  Assign Queue Priority
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Token {priorityTarget.tokenNumber} · {priorityTarget.patientName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriorityTarget(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface"
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant mb-1.5">
                Priority Level
              </label>
              <select
                value={priorityChoice}
                onChange={(e) => setPriorityChoice(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              >
                <option value="NORMAL">Normal</option>
                <option value="SENIOR_CITIZEN">Senior Citizen (65+)</option>
                <option value="URGENT">Urgent / Triage</option>
              </select>
            </div>

            <div>
              <label className="block font-label text-label-sm text-light-on-surface-variant mb-1.5">
                Reason
              </label>
              <input
                type="text"
                value={priorityReason}
                onChange={(e) => setPriorityReason(e.target.value)}
                placeholder="e.g., High fever or wheelchair assistance"
                className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPriorityTarget(null)}
                className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === priorityTarget.id}
                className="px-4 py-2 rounded bg-light-primary text-white font-label text-label-sm hover:bg-blue-700 disabled:opacity-50"
              >
                Save Priority
              </button>
            </div>
          </form>
        </div>
      )}
    </StaffSidebarLayout>
  );
}
