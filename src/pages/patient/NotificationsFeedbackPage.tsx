import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/common/Avatar';
import { PatientHeader } from '../../components/layout/PatientHeader';
import { api, formatShortDate, formatTimeAgo } from '../../services/api';
import { Doctor, MedicalHistoryItem, NotificationItem } from '../../types';

export function NotificationsFeedbackPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [history, setHistory] = useState<MedicalHistoryItem[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [rating, setRating] = useState(4);
  const [waitingExperience, setWaitingExperience] = useState('Accurate (Within 5 minutes)');
  const [comments, setComments] = useState('');
  const [feedbackSuccess, setFeedbackSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    const [nRes, hRes, dRes] = await Promise.all([
      api.get<{ notifications: NotificationItem[] }>('/notifications'),
      api.get<{ history: MedicalHistoryItem[] }>('/patients/history'),
      api.get<{ doctors: Doctor[] }>('/doctors'),
    ]);
    setNotifications(nRes.data.notifications);
    setHistory(hRes.data.history);
    setDoctors(dRes.data.doctors);
    if (!selectedDoctorId && dRes.data.doctors.length > 0) {
      setSelectedDoctorId(dRes.data.doctors[0].id);
    }
  }, [selectedDoctorId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function markRead(id: string) {
    await api.patch(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  async function markAllRead() {
    await api.patch('/notifications/mark-all-read');
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  async function handleSubmitFeedback(e: FormEvent) {
    e.preventDefault();
    if (!selectedDoctorId) return;
    setSubmitting(true);
    setFeedbackSuccess('');
    try {
      await api.post('/feedback', {
        doctorId: selectedDoctorId,
        rating,
        doctorExperience: rating,
        staffExperience: rating,
        waitingExperience,
        comments,
      });
      setComments('');
      setFeedbackSuccess('Thank you! Your consultation feedback has been saved.');
    } finally {
      setSubmitting(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeDoctor = doctors.find((d) => d.id === selectedDoctorId) || doctors[0];

  const iconForType = (t: string) => {
    if (t === 'CHECK_IN') return { icon: 'how_to_reg', cls: 'text-light-secondary' };
    if (t === 'PRESCRIPTION') return { icon: 'prescriptions', cls: 'text-success' };
    if (t === 'DELAY') return { icon: 'schedule', cls: 'text-warning' };
    return { icon: 'notifications_active', cls: 'text-light-primary' };
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <PatientHeader unreadCount={unreadCount} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            In-App Notifications, History &amp; Feedback
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            All updates are delivered directly inside ClinicNova without external SMS or WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: In-App Notification Center + Medical History */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  In-App Notifications
                </h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllRead()}
                    className="font-label text-label-lg text-light-primary hover:underline"
                  >
                    Mark all as read
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  You have no notifications yet.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {notifications.map((n) => {
                    const ic = iconForType(n.type);
                    return (
                      <article
                        key={n.id}
                        onClick={() => !n.read && void markRead(n.id)}
                        className={`p-4 rounded flex items-start gap-3 border cursor-pointer ${
                          n.read
                            ? 'bg-light-surface border-light-outline-variant'
                            : 'bg-light-primary-container/40 border-light-primary'
                        }`}
                      >
                        <span className={`material-symbols-outlined text-[20px] mt-0.5 shrink-0 ${ic.cls}`}>
                          {ic.icon}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-title text-title-md text-light-on-surface">
                              {n.title}
                            </p>
                            <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                              {formatTimeAgo(n.createdAt)}
                            </span>
                          </div>
                          <p className="font-body text-body-md text-light-on-surface-variant mt-0.5">
                            {n.message}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Medical History Timeline */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
              <h2 className="font-title text-title-lg text-light-on-surface">
                Medical History Timeline
              </h2>
              {history.length === 0 ? (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Your past consultations will appear here after your visits.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {history.map((h) => (
                    <article
                      key={h.id}
                      className="p-4 rounded bg-light-surface border border-light-outline-variant flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                          {formatShortDate(h.consultationDate)}
                          {h.prescriptionCode ? ` · ${h.prescriptionCode}` : ''}
                        </span>
                        <p className="font-title text-title-md text-light-on-surface">
                          {h.title} — {h.doctorName}
                        </p>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          {h.notes}
                        </p>
                      </div>
                      <Link
                        to="/patient/prescriptions"
                        className="px-3.5 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-lg text-light-primary shrink-0 hover:border-light-primary"
                      >
                        View Rx
                      </Link>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Post-Consultation Feedback Form */}
          <section
            id="feedback"
            className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-5"
          >
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">
                Share Consultation Feedback
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Help ClinicNova Care Centre improve waiting times and care quality.
              </p>
            </div>

            {feedbackSuccess && (
              <div className="p-3 rounded bg-success-container text-on-success-container font-body text-body-md">
                {feedbackSuccess}
              </div>
            )}

            <form className="flex flex-col gap-4" onSubmit={handleSubmitFeedback}>
              {activeDoctor && (
                <div className="p-4 rounded bg-light-surface border border-light-outline-variant flex items-center gap-3">
                  <Avatar
                    src={activeDoctor.profileImage}
                    name={activeDoctor.name}
                    rounded="md"
                    className="w-12 h-12"
                  />
                  <div className="min-w-0 flex-1">
                    <select
                      value={selectedDoctorId}
                      onChange={(e) => setSelectedDoctorId(e.target.value)}
                      className="font-title text-title-md text-light-on-surface bg-transparent border-0 p-0 focus:ring-0 w-full cursor-pointer"
                    >
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {activeDoctor.specialization} · Room {activeDoctor.roomNumber}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Overall Experience
                </span>
                <div className="flex items-center gap-1.5 text-warning">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5`}
                      className="p-0.5 hover:scale-110 transition-transform"
                    >
                      <span
                        className={`material-symbols-outlined text-[28px] ${
                          star <= rating ? 'material-symbols-filled text-warning' : 'text-light-outline'
                        }`}
                      >
                        star
                      </span>
                    </button>
                  ))}
                  <span className="font-label text-label-sm text-light-on-surface-variant ml-2 tabular-nums">
                    {rating} / 5
                  </span>
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Waiting Time Accuracy
                </span>
                <select
                  value={waitingExperience}
                  onChange={(e) => setWaitingExperience(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  <option>Accurate (Within 5 minutes)</option>
                  <option>Slightly longer than predicted</option>
                  <option>Faster than predicted</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Comments (Optional)
                </span>
                <textarea
                  rows={3}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Share how your check-in and consultation went..."
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
