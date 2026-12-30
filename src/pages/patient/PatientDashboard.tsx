import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/common/Avatar';
import { ClinicAssistantWidget } from '../../components/common/ClinicAssistantWidget';
import { StatusBadge } from '../../components/common/StatusBadge';
import { PatientHeader } from '../../components/layout/PatientHeader';
import { useAuth } from '../../context/AuthContext';
import { api, formatShortDate, getClinicSocket } from '../../services/api';
import {
  Appointment,
  ClinicSettings,
  Doctor,
  LabTestItem,
  QueueEntry,
  WaitPredictionBreakdown,
} from '../../types';

interface DashboardPayload {
  clinic: ClinicSettings;
  upcomingAppointment: Appointment | null;
  activeQueue: QueueEntry | null;
  activeDoctor: Doctor | null;
  servingToken: string;
  breakdown: WaitPredictionBreakdown | null;
  completedCount: number;
  upcomingCount: number;
  unreadNotificationsCount: number;
  labTests: LabTestItem[];
}

export function PatientDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await api.get<DashboardPayload>('/patients/dashboard');
      setData(res.data);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const socket = getClinicSocket();
    const handleRefresh = () => void loadDashboard();
    socket.on('queueUpdated', handleRefresh);
    socket.on('patientCheckedIn', handleRefresh);
    socket.on('consultationStarted', handleRefresh);
    socket.on('consultationCompleted', handleRefresh);
    socket.on('waitingTimeUpdated', handleRefresh);
    socket.on('priorityChanged', handleRefresh);
    socket.on('appointmentCancelled', handleRefresh);
    return () => {
      socket.off('queueUpdated', handleRefresh);
      socket.off('patientCheckedIn', handleRefresh);
      socket.off('consultationStarted', handleRefresh);
      socket.off('consultationCompleted', handleRefresh);
      socket.off('waitingTimeUpdated', handleRefresh);
      socket.off('priorityChanged', handleRefresh);
      socket.off('appointmentCancelled', handleRefresh);
    };
  }, [loadDashboard]);

  const appt = data?.upcomingAppointment;
  const activeQ = data?.activeQueue;
  const doc = data?.activeDoctor;
  const ahead = data?.breakdown?.patientsAhead ?? 0;
  const firstName = user?.name.split(' ')[0] || 'Patient';

  // Journey progression
  const isCheckedIn =
    activeQ &&
    ['CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'COMPLETED'].includes(activeQ.status);
  const isWaiting = activeQ && ['CHECKED_IN', 'WAITING'].includes(activeQ.status);
  const isConsulting = activeQ && activeQ.status === 'IN_CONSULTATION';
  const isCompleted = activeQ && activeQ.status === 'COMPLETED';

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <PatientHeader unreadCount={data?.unreadNotificationsCount || 0} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
        {/* Greeting & Primary CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
              Good Morning, {firstName}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {data?.clinic.name || 'ClinicNova Care Centre'} · Indiranagar, Bengaluru
            </p>
          </div>
          <Link
            to="/patient/doctors"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 self-start whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              calendar_add_on
            </span>
            <span>Book New Appointment</span>
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-md bg-light-surface-container-low animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* 4 Summary KPIs */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Upcoming Appointment
                </span>
                <p className="font-title text-title-lg text-light-on-surface tabular-nums">
                  {appt ? `${formatShortDate(appt.appointmentDate)}, ${appt.appointmentTime}` : 'None scheduled'}
                </p>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  {appt ? appt.doctorName : 'Book a specialist anytime'}
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Current Token
                </span>
                <p className="font-mono text-mono-token text-light-primary tabular-nums">
                  {appt ? appt.tokenNumber : '—'}
                </p>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  {appt ? `Serving ${data?.servingToken || '—'} now` : 'No active queue token'}
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Appointment Status
                </span>
                <div>
                  {appt ? (
                    <StatusBadge status={appt.status} />
                  ) : (
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
                      Ready to Book
                    </span>
                  )}
                </div>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  {appt
                    ? isConsulting
                      ? 'Please enter Room ' + (doc?.roomNumber || '')
                      : `${ahead} patient${ahead === 1 ? '' : 's'} ahead`
                    : `${data?.completedCount || 0} completed visits`}
                </span>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 shadow-sm flex flex-col justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Estimated Waiting Time
                </span>
                <p className="font-mono text-mono-token text-light-secondary tabular-nums">
                  {appt ? (isConsulting ? 'Now' : `~${data?.breakdown?.estimatedMinutes ?? 0} min`) : '—'}
                </p>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Rule-based approximate estimate
                </span>
              </article>
            </section>

            {/* Prominent Appointment Card + Healthcare Journey */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {appt ? (
                <article className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col justify-between gap-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <Avatar
                        src={doc?.profileImage}
                        name={appt.doctorName}
                        rounded="md"
                        className="w-16 h-16"
                      />
                      <div>
                        <span className="font-mono text-mono-md text-light-on-surface-variant">
                          {appt.appointmentId}
                        </span>
                        <h2 className="font-headline text-headline-md text-light-on-surface">
                          {appt.doctorName}
                        </h2>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          {doc?.specialization || 'Specialist'} · Room {doc?.roomNumber || '—'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        Your Token
                      </span>
                      <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-light-primary text-light-on-primary font-mono text-mono-token tabular-nums mt-1">
                        {appt.tokenNumber}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded bg-light-surface border border-light-outline-variant">
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        Date
                      </span>
                      <span className="font-title text-title-md text-light-on-surface tabular-nums">
                        {formatShortDate(appt.appointmentDate)}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        Time Slot
                      </span>
                      <span className="font-title text-title-md text-light-on-surface tabular-nums">
                        {appt.appointmentTime}
                      </span>
                    </div>
                    <div>
                      <span className="font-label text-label-sm text-light-on-surface-variant block">
                        Booking Status
                      </span>
                      <div className="mt-0.5">
                        <StatusBadge status={appt.status} />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to="/patient/queue"
                      className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95"
                    >
                      View Live Queue
                    </Link>
                    <Link
                      to={`/patient/confirmation/${appt.appointmentId}`}
                      className="px-5 py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low"
                    >
                      View Appointment
                    </Link>
                  </div>
                </article>
              ) : (
                <article className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-8 shadow-sm flex flex-col items-start justify-center gap-4">
                  <div className="w-12 h-12 rounded bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
                    <span className="material-symbols-outlined text-[26px]">event_available</span>
                  </div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    No Upcoming Appointment
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                    Browse available doctors at ClinicNova Care Centre, pick your preferred slot, and receive a sequential digital token right away.
                  </p>
                  <Link
                    to="/patient/doctors"
                    className="px-5 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95"
                  >
                    Find a Doctor
                  </Link>
                </article>
              )}

              {/* Healthcare Journey */}
              <article className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Your Healthcare Journey
                </h2>
                <ol className="flex flex-col gap-3">
                  <li className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        appt
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {appt ? 'check' : 'radio_button_unchecked'}
                      </span>
                    </span>
                    <span className="font-body text-body-md text-light-on-surface">
                      {appt ? `Appointment Booked (${appt.appointmentId})` : 'Book an Appointment'}
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isCheckedIn
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isCheckedIn ? 'check' : 'how_to_reg'}
                      </span>
                    </span>
                    <span
                      className={`font-body text-body-md ${
                        isCheckedIn ? 'text-light-on-surface' : 'text-light-on-surface-variant'
                      }`}
                    >
                      Checked In at Reception
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isWaiting
                          ? 'bg-light-primary text-light-on-primary'
                          : isConsulting || isCompleted
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isConsulting || isCompleted ? 'check' : 'hourglass_top'}
                      </span>
                    </span>
                    <span
                      className={
                        isWaiting
                          ? 'font-title text-title-md text-light-primary'
                          : 'font-body text-body-md text-light-on-surface-variant'
                      }
                    >
                      {isWaiting ? `Waiting in Queue (${ahead} ahead)` : 'Waiting in Queue'}
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isConsulting
                          ? 'bg-light-secondary text-light-on-secondary'
                          : isCompleted
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">stethoscope</span>
                    </span>
                    <span
                      className={
                        isConsulting
                          ? 'font-title text-title-md text-light-secondary'
                          : 'font-body text-body-md text-light-on-surface-variant'
                      }
                    >
                      Consultation with {appt?.doctorName || 'Doctor'}
                    </span>
                  </li>
                  <li className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isCompleted
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">prescriptions</span>
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant">
                      Digital Prescription &amp; Follow-up
                    </span>
                  </li>
                </ol>
              </article>
            </section>

            {/* Quick Actions Grid (6 tiles) */}
            <section className="flex flex-col gap-4">
              <h2 className="font-title text-title-lg text-light-on-surface">Quick Actions</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Link
                  to="/patient/doctors"
                  className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-5 flex items-center gap-4"
                >
                  <div className="w-11 h-11 rounded bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">calendar_add_on</span>
                  </div>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">
                      Book New Appointment
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Choose doctor &amp; time slot
                    </p>
                  </div>
                </Link>

                <Link
                  to="/patient/queue"
                  className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-5 flex items-center gap-4"
                >
                  <div className="w-11 h-11 rounded bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">event_note</span>
                  </div>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">My Appointments</p>
                    <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                      {data?.upcomingCount || 0} upcoming · {data?.completedCount || 0} completed
                    </p>
                  </div>
                </Link>

                <Link
                  to="/patient/prescriptions"
                  className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-5 flex items-center gap-4"
                >
                  <div className="w-11 h-11 rounded bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">history</span>
                  </div>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">Medical History</p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Past diagnoses &amp; lab notes
                    </p>
                  </div>
                </Link>

                <Link
                  to="/patient/prescriptions"
                  className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-5 flex items-center gap-4"
                >
                  <div className="w-11 h-11 rounded bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">medication</span>
                  </div>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">Prescriptions</p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Download digital Rx
                    </p>
                  </div>
                </Link>

                <Link
                  to="/patient/notifications"
                  className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-5 flex items-center gap-4"
                >
                  <div className="w-11 h-11 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">
                      notifications_active
                    </span>
                  </div>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">Notifications</p>
                    <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                      {data?.unreadNotificationsCount || 0} unread queue alerts
                    </p>
                  </div>
                </Link>

                <Link
                  to="/patient/notifications#feedback"
                  className="bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary rounded-md p-5 flex items-center gap-4"
                >
                  <div className="w-11 h-11 rounded bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">rate_review</span>
                  </div>
                  <div>
                    <p className="font-title text-title-md text-light-on-surface">Feedback</p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Rate your clinic experience
                    </p>
                  </div>
                </Link>
              </div>
            </section>
          </>
        )}
      </main>

      <ClinicAssistantWidget />
    </div>
  );
}
