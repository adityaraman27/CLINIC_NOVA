import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar } from '../../components/common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage, formatShortDate, getTodayYmd } from '../../services/api';
import { Appointment, Doctor } from '../../types';

export function BookAppointmentPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialDocId = searchParams.get('doctorId') || '';
  const initialSlot = searchParams.get('slot') || '';

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState(initialDocId);
  const [date, setDate] = useState(getTodayYmd());
  const [selectedSlot, setSelectedSlot] = useState(initialSlot);
  const [reasonForVisit, setReasonForVisit] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<{ doctors: Doctor[] }>('/doctors', { params: { date } })
      .then((res) => {
        setDoctors(res.data.doctors);
        const chosen =
          res.data.doctors.find((d) => d.id === (selectedDoctorId || initialDocId)) ||
          res.data.doctors[0];
        if (chosen) {
          setSelectedDoctorId(chosen.id);
          setBookedSlots(chosen.bookedSlots || []);
          const booked = new Set(chosen.bookedSlots || []);
          if (!selectedSlot || booked.has(selectedSlot)) {
            const firstOpen = chosen.slots.find((s) => !booked.has(s)) || '';
            setSelectedSlot(firstOpen);
          }
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const activeDoctor = doctors.find((d) => d.id === selectedDoctorId) || doctors[0];

  function handleDoctorChange(docId: string) {
    setSelectedDoctorId(docId);
    const doc = doctors.find((d) => d.id === docId);
    if (doc) {
      setBookedSlots(doc.bookedSlots || []);
      const booked = new Set(doc.bookedSlots || []);
      setSelectedSlot(doc.slots.find((s) => !booked.has(s)) || '');
    }
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!activeDoctor) {
      setError('Please select a doctor.');
      return;
    }
    if (!selectedSlot) {
      setError('Please select an available time slot.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ appointment: Appointment }>('/appointments', {
        doctorId: activeDoctor.id,
        appointmentDate: date,
        appointmentTime: selectedSlot,
        reasonForVisit: reasonForVisit || 'General Consultation',
        symptoms,
        additionalNotes,
        bookingType: 'ONLINE',
      });
      navigate(`/patient/confirmation/${res.data.appointment.appointmentId}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not complete booking.'));
    } finally {
      setSubmitting(false);
    }
  }

  const steps = [
    { num: 1, label: 'Select Doctor', done: Boolean(activeDoctor) },
    { num: 2, label: 'Select Date', done: Boolean(date) },
    { num: 3, label: 'Time Slot', done: Boolean(selectedSlot) },
    { num: 4, label: 'Visit Details', done: Boolean(reasonForVisit.trim()) },
    { num: 5, label: 'Review & Confirm', active: true },
  ];

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/patient/dashboard"
            className="inline-flex items-center gap-2 font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            <span>Back to Dashboard</span>
          </Link>
          <span className="font-headline text-title-md text-light-on-surface whitespace-nowrap">
            Book Appointment
          </span>
          <span className="hidden sm:inline font-label text-label-sm text-light-on-surface-variant">
            Online Booking
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
        {/* 5-Step Progress Indicator */}
        <nav
          aria-label="Booking Steps"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4 shadow-sm overflow-x-auto"
        >
          <ol className="grid grid-cols-5 gap-2 text-center min-w-[460px]">
            {steps.map((s) => (
              <li key={s.num} className="flex flex-col items-center gap-1">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-label text-label-sm ${
                    s.active
                      ? 'bg-light-primary text-light-on-primary'
                      : s.done
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-surface-container text-light-on-surface-variant'
                  }`}
                >
                  {s.num}
                </span>
                <span
                  className={`font-label text-label-sm ${
                    s.active ? 'text-light-primary' : 'text-light-on-surface'
                  }`}
                >
                  {s.label}
                </span>
              </li>
            ))}
          </ol>
        </nav>

        {loading ? (
          <div className="h-80 rounded-md bg-light-surface-container-low animate-pulse" />
        ) : (
          <form
            onSubmit={handleConfirm}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            <div className="lg:col-span-7 flex flex-col gap-6">
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  1. Selected Doctor &amp; Slot
                </h2>

                {activeDoctor && (
                  <div className="flex flex-wrap items-center gap-4 p-4 rounded bg-light-surface border border-light-outline-variant">
                    <Avatar
                      src={activeDoctor.profileImage}
                      name={activeDoctor.name}
                      rounded="md"
                      className="w-14 h-14"
                    />
                    <div className="flex-1 min-w-0">
                      <select
                        value={activeDoctor.id}
                        onChange={(e) => handleDoctorChange(e.target.value)}
                        aria-label="Select Doctor"
                        className="font-title text-title-md text-light-on-surface bg-transparent border-0 p-0 focus:ring-0 cursor-pointer"
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        {activeDoctor.specialization} · Room {activeDoctor.roomNumber} · ₹
                        {activeDoctor.consultationFee}
                      </p>
                    </div>
                    <Link
                      to="/patient/doctors"
                      className="font-label text-label-lg text-light-primary hover:underline"
                    >
                      Change
                    </Link>
                  </div>
                )}

                <label className="flex flex-col gap-1.5 max-w-xs">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Appointment Date
                  </span>
                  <input
                    type="date"
                    min={getTodayYmd()}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md"
                  />
                </label>

                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Available Time Slots
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {activeDoctor?.slots.map((slot) => {
                      const isBooked = bookedSlots.includes(slot);
                      const isSelected = selectedSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setSelectedSlot(slot)}
                          className={`px-3.5 py-2 rounded font-label text-label-sm tabular-nums ${
                            isBooked
                              ? 'bg-light-surface-container text-light-outline line-through cursor-not-allowed'
                              : isSelected
                              ? 'bg-light-primary text-light-on-primary'
                              : 'border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary'
                          }`}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
                <h2 className="font-title text-title-lg text-light-on-surface">2. Visit Details</h2>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Reason for Visit
                  </span>
                  <input
                    type="text"
                    required
                    value={reasonForVisit}
                    onChange={(e) => setReasonForVisit(e.target.value)}
                    placeholder="e.g., Persistent mild fever and throat irritation"
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-light-on-surface">Symptoms</span>
                  <input
                    type="text"
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="e.g., Low-grade fever (100.2°F) for 2 days, dry cough"
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Additional Notes
                  </span>
                  <textarea
                    rows={2}
                    value={additionalNotes}
                    onChange={(e) => setAdditionalNotes(e.target.value)}
                    placeholder="Any allergies or timing preferences..."
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md"
                  />
                </label>
              </section>
            </div>

            {/* Right: Review & Confirm */}
            <aside className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-5 sticky top-24">
              <h2 className="font-title text-title-lg text-light-on-surface">
                Review Appointment
              </h2>

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded bg-error-container text-on-error-container font-body text-body-md"
                >
                  {error}
                </div>
              )}

              <dl className="flex flex-col gap-3 text-body-md">
                <div className="flex justify-between gap-2 py-2 border-b border-light-outline-variant">
                  <dt className="text-light-on-surface-variant">Patient</dt>
                  <dd className="font-title text-title-md text-light-on-surface text-right">
                    {user?.name}
                    {user?.age ? ` (${user.age}${user.gender ? ` ${user.gender[0]}` : ''})` : ''}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2 border-b border-light-outline-variant">
                  <dt className="text-light-on-surface-variant">Doctor</dt>
                  <dd className="font-title text-title-md text-light-on-surface text-right">
                    {activeDoctor?.name || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2 border-b border-light-outline-variant">
                  <dt className="text-light-on-surface-variant">Date &amp; Time</dt>
                  <dd className="font-title text-title-md text-light-on-surface tabular-nums text-right">
                    {formatShortDate(date)} · {selectedSlot || 'Pick slot'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 py-2 border-b border-light-outline-variant">
                  <dt className="text-light-on-surface-variant">Consultation Fee</dt>
                  <dd className="font-title text-title-md text-light-on-surface tabular-nums text-right">
                    ₹{activeDoctor?.consultationFee ?? 0} (Pay at clinic)
                  </dd>
                </div>
              </dl>

              <div className="p-3.5 rounded bg-light-secondary-container text-light-on-secondary-container flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[20px] shrink-0">info</span>
                <p className="font-body text-body-md">
                  A sequential Token Number and Appointment ID will be generated immediately upon confirmation. No online payment required.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedSlot}
                className="w-full py-3 rounded bg-light-primary text-light-on-primary text-center font-label text-label-lg hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? 'Confirming...' : 'Confirm Appointment'}
              </button>
            </aside>
          </form>
        )}
      </main>
    </div>
  );
}
