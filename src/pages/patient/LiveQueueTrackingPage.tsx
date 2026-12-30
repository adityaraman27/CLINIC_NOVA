import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../components/common/StatusBadge';
import { PatientHeader } from '../../components/layout/PatientHeader';
import { api, getClinicSocket } from '../../services/api';
import { Doctor, LabTestItem, Prescription, QueueEntry, WaitPredictionBreakdown } from '../../types';

interface QueueTrackingResponse {
  activeEntry: QueueEntry | null;
  doctor: Doctor | null;
  summary: {
    currentlyServingToken: string;
    completedTokens: string[];
    waitingTokens: { tokenNumber: string; status: string; priority: string; isYou: boolean }[];
    totalForDay: number;
  } | null;
  breakdown: WaitPredictionBreakdown | null;
  labTests: LabTestItem[];
  prescription: Prescription | null;
}

export function LiveQueueTrackingPage() {
  const [data, setData] = useState<QueueTrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const loadQueue = useCallback(async () => {
    try {
      const res = await api.get<QueueTrackingResponse>('/queue');
      setData(res.data);
      setLastUpdated(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      );
      if (res.data.activeEntry) {
        getClinicSocket().emit('join:doctorQueue', res.data.activeEntry.doctorId);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
    const socket = getClinicSocket();
    const refresh = () => void loadQueue();
    socket.on('queueUpdated', refresh);
    socket.on('patientCheckedIn', refresh);
    socket.on('consultationStarted', refresh);
    socket.on('consultationCompleted', refresh);
    socket.on('waitingTimeUpdated', refresh);
    socket.on('priorityChanged', refresh);
    socket.on('appointmentCancelled', refresh);
    return () => {
      socket.off('queueUpdated', refresh);
      socket.off('patientCheckedIn', refresh);
      socket.off('consultationStarted', refresh);
      socket.off('consultationCompleted', refresh);
      socket.off('waitingTimeUpdated', refresh);
      socket.off('priorityChanged', refresh);
      socket.off('appointmentCancelled', refresh);
    };
  }, [loadQueue]);

  const entry = data?.activeEntry;
  const doc = data?.doctor;
  const summary = data?.summary;
  const breakdown = data?.breakdown;

  const progressPct = (() => {
    if (!entry || !summary) return 0;
    if (entry.status === 'COMPLETED') return 100;
    if (entry.status === 'IN_CONSULTATION') return 92;
    const total = Math.max(1, summary.totalForDay);
    const ahead = breakdown?.patientsAhead ?? 0;
    return Math.min(88, Math.max(18, Math.round(((total - ahead) / total) * 100)));
  })();

  const isStageDone = (stage: number) => {
    if (!entry) return false;
    const s = entry.status;
    if (stage === 1) return true;
    if (stage === 2) return ['CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'COMPLETED'].includes(s);
    if (stage === 3) return ['IN_CONSULTATION', 'COMPLETED'].includes(s);
    if (stage === 4) return s === 'COMPLETED';
    if (stage === 5) return s === 'COMPLETED';
    if (stage === 6) return Boolean(data?.prescription) || (data?.labTests?.some((l) => l.status === 'COMPLETED') ?? false);
    if (stage === 7) return s === 'COMPLETED' && Boolean(data?.prescription);
    return false;
  };

  const currentStage = (() => {
    if (!entry) return 0;
    if (entry.status === 'BOOKED') return 2;
    if (entry.status === 'CHECKED_IN' || entry.status === 'WAITING') return 3;
    if (entry.status === 'IN_CONSULTATION') return 4;
    if (entry.status === 'COMPLETED') return data?.prescription ? 7 : 6;
    return 1;
  })();

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <PatientHeader
        rightSlot={
          <div className="hidden sm:flex items-center gap-3">
            {lastUpdated && (
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                Last Updated: {lastUpdated}
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadQueue()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        {loading ? (
          <div className="h-64 rounded-md bg-light-surface-container-low animate-pulse" />
        ) : !entry ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-4">
            <span className="material-symbols-outlined text-[48px] text-light-outline">groups</span>
            <h1 className="font-headline text-headline-md">No Active Queue Token</h1>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Book an appointment to receive a sequential token and track your live queue position in real time.
            </p>
            <Link
              to="/patient/doctors"
              className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Find a Doctor
            </Link>
          </div>
        ) : (
          <>
            {/* Doctor Delay Notice */}
            {doc && doc.currentDelayMinutes > 0 && (
              <div
                role="status"
                className="bg-warning-container text-on-warning-container border border-warning/20 rounded-md px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[22px] shrink-0">schedule</span>
                  <p className="font-body text-body-md">
                    <strong>Doctor Delay Notice:</strong> {doc.name} is running ~
                    {doc.currentDelayMinutes} minutes behind schedule
                    {doc.delayReason ? ` (${doc.delayReason})` : ''}. Estimated times have been
                    adjusted automatically.
                  </p>
                </div>
                <span className="font-label text-label-sm shrink-0">Room {doc.roomNumber}</span>
              </div>
            )}

            {/* Top 4 Live Queue KPIs */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
              <article className="bg-light-primary text-light-on-primary rounded-md p-6 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm">Your Patient Token</span>
                <p className="font-mono text-display-lg tabular-nums">{entry.tokenNumber}</p>
                <span className="font-mono text-mono-md">{entry.appointmentId}</span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Currently Serving
                </span>
                <p className="font-mono text-display-lg text-light-secondary tabular-nums">
                  {summary?.currentlyServingToken || '—'}
                </p>
                <StatusBadge status={entry.status} />
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Patients Ahead
                </span>
                <p className="font-mono text-display-lg text-light-on-surface tabular-nums">
                  {entry.status === 'IN_CONSULTATION' || entry.status === 'COMPLETED'
                    ? 0
                    : breakdown?.patientsAhead ?? 0}
                </p>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  {doc?.name} · Room {doc?.roomNumber}
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border-2 border-light-secondary rounded-md p-6 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-secondary">
                  Estimated Waiting Time
                </span>
                <p className="font-mono text-display-lg text-light-on-surface tabular-nums">
                  {entry.status === 'IN_CONSULTATION'
                    ? 'Now'
                    : entry.status === 'COMPLETED'
                    ? 'Done'
                    : `~${breakdown?.estimatedMinutes ?? 0} min`}
                </p>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Estimate only, not guaranteed
                </span>
              </article>
            </section>

            {/* Queue Progress Visualization + 7-Stage Timeline */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 flex flex-col gap-6">
                <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h1 className="font-title text-title-lg text-light-on-surface">
                      Live Queue Progress
                    </h1>
                    <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                      {progressPct}% to completion
                    </span>
                  </div>

                  <div className="w-full h-3 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full bg-light-secondary rounded-full transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded border border-light-secondary bg-light-secondary-container flex flex-col gap-1">
                      <span className="font-mono text-mono-md text-light-on-secondary-container tabular-nums">
                        {summary?.currentlyServingToken || '—'}
                      </span>
                      <span className="font-label text-label-sm text-light-on-secondary-container">
                        Currently Serving
                      </span>
                    </div>
                    <div className="p-3 rounded border border-light-outline-variant bg-success-container flex flex-col gap-1">
                      <span className="font-mono text-mono-md text-on-success-container tabular-nums truncate">
                        {summary && summary.completedTokens.length > 0
                          ? `${summary.completedTokens.length} Done`
                          : '0 Done'}
                      </span>
                      <span className="font-label text-label-sm text-on-success-container">
                        Completed
                      </span>
                    </div>
                    <div className="p-3 rounded border border-light-outline-variant bg-light-surface flex flex-col gap-1">
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                        {summary ? `${summary.waitingTokens.length} Queued` : '0 Queued'}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Active Waiting
                      </span>
                    </div>
                    <div className="p-3 rounded border-2 border-light-primary bg-light-primary-container flex flex-col gap-1">
                      <span className="font-mono text-mono-md text-light-on-primary-container tabular-nums">
                        {entry.tokenNumber}
                      </span>
                      <span className="font-label text-label-sm text-light-on-primary-container">
                        Your Token
                      </span>
                    </div>
                  </div>

                  {summary && summary.waitingTokens.length > 0 && (
                    <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-2">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Queue Sequence (Room {doc?.roomNumber})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {summary.waitingTokens.map((wt) => (
                          <span
                            key={wt.tokenNumber}
                            className={`px-3 py-1 rounded font-mono text-mono-md tabular-nums border ${
                              wt.isYou
                                ? 'bg-light-primary text-light-on-primary border-light-primary font-bold'
                                : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                            }`}
                          >
                            {wt.tokenNumber}
                            {wt.isYou ? ' (You)' : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </article>

                {/* Smart Waiting-Time Prediction & Clinic Arrival */}
                <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-light-primary">
                      <span className="material-symbols-outlined text-[20px]">analytics</span>
                      <h2 className="font-title text-title-md text-light-on-surface">
                        How Your Wait Time Is Calculated
                      </h2>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {breakdown?.formulaText}
                    </p>
                  </div>
                  <div className="p-4 rounded bg-light-surface border border-light-outline-variant flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-secondary">
                      Clinic Arrival Recommendation
                    </span>
                    <p className="font-title text-title-md text-light-on-surface">
                      {entry.status === 'CHECKED_IN' || entry.status === 'WAITING'
                        ? `Ready in waiting area · est. turn ~${breakdown?.recommendedArrivalTime}`
                        : `Arrive by ${breakdown?.recommendedArrivalTime}`}
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {entry.checkInTime
                        ? 'You are checked in at Reception.'
                        : 'Share your Token Number at Reception to check in.'}
                    </p>
                  </div>
                </article>

                {/* Optional Lab & Pharmacy Stage Status */}
                {(data?.labTests?.length || data?.prescription) && (
                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded bg-light-surface border border-light-outline-variant flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Laboratory Stage
                      </span>
                      {data?.labTests && data.labTests.length > 0 ? (
                        data.labTests.map((l) => (
                          <div key={l.id} className="flex items-center justify-between gap-2 mt-1">
                            <span className="font-body text-body-md truncate">{l.testName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                                l.status === 'COMPLETED'
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-warning-container text-on-warning-container'
                              }`}
                            >
                              {l.status}
                            </span>
                          </div>
                        ))
                      ) : (
                        <span className="font-body text-body-md text-light-on-surface-variant mt-1">
                          No lab tests ordered
                        </span>
                      )}
                    </div>
                    <div className="p-4 rounded bg-light-surface border border-light-outline-variant flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Pharmacy Collection
                      </span>
                      {data?.prescription ? (
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="font-mono text-mono-md">
                            {data.prescription.prescriptionCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                              data.prescription.pharmacyStatus === 'COLLECTED'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {data.prescription.pharmacyStatus}
                          </span>
                        </div>
                      ) : (
                        <span className="font-body text-body-md text-light-on-surface-variant mt-1">
                          Awaiting consultation
                        </span>
                      )}
                    </div>
                  </article>
                )}
              </div>

              {/* Right: 7-Stage Patient Journey Timeline */}
              <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Patient Journey Timeline
                </h2>
                <ol className="flex flex-col gap-4">
                  {[
                    { num: 1, title: '1. Appointment Booked', sub: entry.appointmentId },
                    { num: 2, title: '2. Checked In', sub: entry.checkInTime ? 'Reception Desk Verified' : 'Pending arrival' },
                    { num: 3, title: '3. Waiting in Queue', sub: `${breakdown?.patientsAhead ?? 0} ahead` },
                    { num: 4, title: '4. Consultation in Progress', sub: `Room ${doc?.roomNumber || '—'}` },
                    { num: 5, title: '5. Consultation Completed', sub: 'Doctor summary recorded' },
                    { num: 6, title: '6. Prescription / Lab', sub: data?.prescription ? data.prescription.prescriptionCode : 'Optional stage' },
                    { num: 7, title: '7. Visit Completed', sub: 'Ready for feedback' },
                  ].map((stage) => {
                    const done = isStageDone(stage.num);
                    const active = currentStage === stage.num && !done;
                    return (
                      <li key={stage.num} className="flex items-center gap-3">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-label text-label-sm ${
                            done
                              ? 'bg-success-container text-on-success-container'
                              : active
                              ? 'bg-light-primary text-light-on-primary'
                              : 'bg-light-surface-container text-light-on-surface'
                          }`}
                        >
                          {done ? (
                            <span className="material-symbols-outlined text-[16px]">check</span>
                          ) : active ? (
                            <span className="material-symbols-outlined text-[16px]">hourglass_top</span>
                          ) : (
                            stage.num
                          )}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`font-title text-title-md leading-tight ${
                              active
                                ? 'text-light-primary'
                                : done
                                ? 'text-light-on-surface'
                                : 'text-light-on-surface-variant'
                            }`}
                          >
                            {stage.title}
                          </p>
                          <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                            {stage.sub}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
