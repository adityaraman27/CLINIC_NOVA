import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BrandMark } from '../../components/common/BrandMark';
import { StatusBadge } from '../../components/common/StatusBadge';
import { api, formatShortDate } from '../../services/api';
import { Appointment, Doctor } from '../../types';

export function BookingConfirmationPage() {
  const { appointmentId } = useParams<{ appointmentId: string }>();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!appointmentId) return;
    api
      .get<{ appointment: Appointment; doctor: Doctor }>(`/appointments/${appointmentId}`)
      .then((res) => {
        setAppointment(res.data.appointment);
        setDoctor(res.data.doctor);
      })
      .finally(() => setLoading(false));
  }, [appointmentId]);

  async function handleCancel() {
    if (!appointment || cancelling) return;
    setCancelling(true);
    try {
      const res = await api.patch<{ appointment: Appointment }>(
        `/appointments/${appointment.appointmentId}/cancel`
      );
      setAppointment(res.data.appointment);
    } finally {
      setCancelling(false);
    }
  }

  function downloadDetails() {
    if (!appointment) return;
    const text = [
      'ClinicNova Care Centre — Appointment Confirmation',
      '100 Feet Road, Indiranagar, Bengaluru',
      '----------------------------------------------',
      `Token Number:   ${appointment.tokenNumber}`,
      `Appointment ID: ${appointment.appointmentId}`,
      `Patient Name:   ${appointment.patientName}`,
      `Doctor:         ${appointment.doctorName}${doctor ? ` (${doctor.specialization}, Room ${doctor.roomNumber})` : ''}`,
      `Date:           ${formatShortDate(appointment.appointmentDate)}`,
      `Time Slot:      ${appointment.appointmentTime}`,
      `Status:         ${appointment.status}`,
      `Reason:         ${appointment.reasonForVisit}`,
      '----------------------------------------------',
      'Note: Please share your Token Number or Appointment ID at reception for manual check-in.',
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ClinicNova-${appointment.appointmentId}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-4 sm:px-6 h-16 flex items-center justify-between no-print">
        <BrandMark to="/patient/dashboard" />
        <Link to="/patient/dashboard" className="font-label text-label-lg text-light-primary hover:underline">
          Back to Dashboard
        </Link>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 flex flex-col items-center">
        {loading ? (
          <div className="w-full h-96 rounded-lg bg-light-surface-container-low animate-pulse" />
        ) : !appointment ? (
          <div className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-8 text-center">
            <h1 className="font-headline text-headline-md mb-2">Appointment Not Found</h1>
            <Link to="/patient/dashboard" className="font-label text-label-lg text-light-primary hover:underline">
              Return to Dashboard
            </Link>
          </div>
        ) : (
          <article className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-6 sm:p-8 shadow-sm flex flex-col items-center text-center gap-6">
            <div className="w-16 h-16 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
              <span className="material-symbols-outlined text-[36px]">
                {appointment.status === 'CANCELLED' ? 'cancel' : 'check_circle'}
              </span>
            </div>

            <div>
              <h1 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface mb-1">
                {appointment.status === 'CANCELLED' ? 'Appointment Cancelled' : 'Booking Successful'}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Your sequential token has been generated. Please share your Token Number or Appointment ID at reception.
              </p>
            </div>

            {/* Most Prominent Element: Token Number (NO QR Codes) */}
            <div className="w-full bg-light-primary text-light-on-primary rounded-md p-6 flex flex-col items-center gap-2">
              <span className="font-label text-label-lg">Patient Token Number</span>
              <span className="font-mono text-display-lg tracking-tight tabular-nums">
                {appointment.tokenNumber}
              </span>
              <span className="px-3 py-1 rounded-full bg-light-primary-container text-light-on-primary-container font-mono text-mono-md tabular-nums">
                Appointment ID: {appointment.appointmentId}
              </span>
            </div>

            <dl className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 text-left p-5 rounded bg-light-surface border border-light-outline-variant">
              <div>
                <dt className="font-label text-label-sm text-light-on-surface-variant">Doctor Name</dt>
                <dd className="font-title text-title-md text-light-on-surface mt-0.5">
                  {appointment.doctorName}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-light-on-surface-variant">Booking Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={appointment.status} />
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-light-on-surface-variant">Appointment Date</dt>
                <dd className="font-title text-title-md text-light-on-surface tabular-nums mt-0.5">
                  {formatShortDate(appointment.appointmentDate)}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-light-on-surface-variant">Appointment Time</dt>
                <dd className="font-title text-title-md text-light-on-surface tabular-nums mt-0.5">
                  {appointment.appointmentTime}
                </dd>
              </div>
            </dl>

            <div className="w-full flex flex-col sm:flex-row gap-3 pt-2 no-print">
              <Link
                to="/patient/queue"
                className="flex-1 py-3 px-5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 text-center"
              >
                View Live Queue
              </Link>
              <button
                type="button"
                onClick={downloadDetails}
                className="flex-1 py-3 px-5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low"
              >
                Download Appointment Details
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 no-print">
              <Link
                to="/patient/dashboard"
                className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface"
              >
                Back to Dashboard
              </Link>
              {appointment.status !== 'CANCELLED' && appointment.status !== 'COMPLETED' && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancel()}
                  className="font-label text-label-lg text-error hover:underline disabled:opacity-50"
                >
                  {cancelling ? 'Cancelling...' : 'Cancel Appointment'}
                </button>
              )}
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
