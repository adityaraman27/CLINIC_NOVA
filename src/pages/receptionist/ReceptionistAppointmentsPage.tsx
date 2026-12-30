import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../../components/common/StatusBadge';
import { StaffSidebarLayout, SidebarItem } from '../../components/layout/StaffSidebarLayout';
import { api, extractErrorMessage, formatShortDate, getTodayYmd } from '../../services/api';
import {
  Appointment,
  Doctor,
  LabTestItem,
  Prescription,
  PriorityLevel,
  WaitingListItem,
} from '../../types';

export function ReceptionistAppointmentsPage() {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<'appointments' | 'labs' | 'pharmacy'>('appointments');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [waitingList, setWaitingList] = useState<WaitingListItem[]>([]);
  const [labs, setLabs] = useState<LabTestItem[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [search, setSearch] = useState('');
  const [nextWalkInToken, setNextWalkInToken] = useState('W001');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Walk-in registration form
  const [walkInName, setWalkInName] = useState('');
  const [walkInAge, setWalkInAge] = useState('');
  const [walkInMobile, setWalkInMobile] = useState('');
  const [walkInPriority, setWalkInPriority] = useState<PriorityLevel>('NORMAL');
  const [walkInDoctorId, setWalkInDoctorId] = useState('');
  const [walkInReason, setWalkInReason] = useState('');

  // Add to waiting list form
  const [showWlForm, setShowWlForm] = useState(false);
  const [wlName, setWlName] = useState('');
  const [wlMobile, setWlMobile] = useState('');
  const [wlDoctorId, setWlDoctorId] = useState('');
  const [wlWindow, setWlWindow] = useState('Morning (9–12)');
  const [wlReason, setWlReason] = useState('');

  // Notify modal
  const [notifyTarget, setNotifyTarget] = useState<Appointment | null>(null);
  const [notifyMessage, setNotifyMessage] = useState('');

  const fetchAll = useCallback(async (q?: string) => {
    try {
      const [docRes, apptRes, wlRes, labRes, rxRes] = await Promise.all([
        api.get<{ doctors: Doctor[] }>('/doctors'),
        api.get<{ appointments: Appointment[] }>('/appointments', {
          params: q ? { search: q } : undefined,
        }),
        api.get<{ waitingList: WaitingListItem[] }>('/waiting-list'),
        api.get<{ labTests: LabTestItem[] }>('/labs'),
        api.get<{ prescriptions: Prescription[] }>('/prescriptions'),
      ]);
      const docs = docRes.data.doctors || [];
      setDoctors(docs);
      setAppointments(apptRes.data.appointments || []);
      setWaitingList(wlRes.data.waitingList || []);
      setLabs(labRes.data.labTests || []);
      setPrescriptions((rxRes.data.prescriptions || []).filter((p) => !p.isDraft));
      setWalkInDoctorId((prev) => prev || docs[0]?.id || '');
      setWlDoctorId((prev) => prev || docs[0]?.id || '');
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!walkInDoctorId) return;
    api
      .get<{ nextWalkInToken: string }>('/queue', {
        params: { date: getTodayYmd(), doctorId: walkInDoctorId },
      })
      .then((res) => setNextWalkInToken(res.data.nextWalkInToken || 'W001'))
      .catch(() => setNextWalkInToken('W001'));
  }, [walkInDoctorId, appointments.length]);

  useEffect(() => {
    if (location.hash === '#waitlist') {
      document.getElementById('waitlist')?.scrollIntoView({ behavior: 'smooth' });
    } else if (location.hash === '#walkin') {
      document.getElementById('walkin')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [location.hash]);

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetchAll(search.trim());
  }

  async function handleCheckIn(appt: Appointment) {
    setBusyId(appt.id);
    setBanner(null);
    try {
      await api.post('/queue/check-in', { appointmentId: appt.appointmentId });
      setBanner({
        type: 'success',
        text: `Checked in ${appt.patientName} (Token ${appt.tokenNumber}). Added to live queue.`,
      });
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(appt: Appointment) {
    setBusyId(appt.id);
    setBanner(null);
    try {
      await api.patch(`/appointments/${appt.id}/cancel`);
      setBanner({
        type: 'success',
        text: `Cancelled ${appt.appointmentId}. Any waiting-list patients can now claim this slot.`,
      });
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleWalkInSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!walkInName.trim() || !walkInDoctorId) return;
    setBusyId('walkin');
    setBanner(null);
    try {
      const res = await api.post<{ appointment: Appointment }>('/appointments', {
        doctorId: walkInDoctorId,
        appointmentDate: getTodayYmd(),
        bookingType: 'WALK_IN',
        walkInName: walkInName.trim(),
        walkInAge: walkInAge ? Number(walkInAge) : undefined,
        walkInMobile: walkInMobile.trim(),
        priority: walkInPriority,
        reasonForVisit: walkInReason.trim() || 'Walk-in Consultation',
      });
      setBanner({
        type: 'success',
        text: `Walk-in registered! Issued Token ${res.data.appointment.tokenNumber} (${res.data.appointment.appointmentId}) for ${res.data.appointment.patientName}.`,
      });
      setWalkInName('');
      setWalkInAge('');
      setWalkInMobile('');
      setWalkInReason('');
      setWalkInPriority('NORMAL');
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddWaitlist(e: React.FormEvent) {
    e.preventDefault();
    if (!wlName.trim() || !wlDoctorId) return;
    setBusyId('wl-add');
    setBanner(null);
    try {
      await api.post('/waiting-list', {
        patientName: wlName.trim(),
        mobile: wlMobile.trim(),
        doctorId: wlDoctorId,
        preferredWindow: wlWindow,
        reason: wlReason.trim() || 'Requested earlier slot',
      });
      setBanner({ type: 'success', text: `${wlName.trim()} added to the waiting list.` });
      setWlName('');
      setWlMobile('');
      setWlReason('');
      setShowWlForm(false);
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAssignSlot(item: WaitingListItem) {
    setBusyId(item.id);
    setBanner(null);
    try {
      const res = await api.post<{ appointment: Appointment }>(
        `/waiting-list/${item.id}/assign`,
        { appointmentTime: '11:30 AM' }
      );
      setBanner({
        type: 'success',
        text: `Assigned slot to ${item.patientName} — Token ${res.data.appointment.tokenNumber}.`,
      });
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!notifyTarget || !notifyMessage.trim()) return;
    setBusyId(notifyTarget.id);
    try {
      await api.post('/notifications/send', {
        userId: notifyTarget.patientId,
        title: `Desk Update — Token ${notifyTarget.tokenNumber}`,
        message: notifyMessage.trim(),
      });
      setBanner({
        type: 'success',
        text: `Notification sent to ${notifyTarget.patientName}.`,
      });
      setNotifyTarget(null);
      setNotifyMessage('');
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleLab(lab: LabTestItem) {
    setBusyId(lab.id);
    try {
      const next = lab.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
      await api.patch(`/labs/${lab.id}`, { status: next });
      setBanner({ type: 'success', text: `Lab test "${lab.testName}" marked ${next}.` });
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePharmacy(rx: Prescription) {
    setBusyId(rx.id);
    try {
      const next = rx.pharmacyStatus === 'COLLECTED' ? 'PENDING' : 'COLLECTED';
      await api.patch(`/prescriptions/${rx.id}/pharmacy`, { status: next });
      setBanner({
        type: 'success',
        text: `Prescription ${rx.prescriptionCode} pharmacy status set to ${next}.`,
      });
      await fetchAll(search.trim());
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  const navItems: SidebarItem[] = [
    { key: 'queue', label: 'Live Queue', icon: 'queue', to: '/receptionist/queue' },
    {
      key: 'appointments',
      label: 'Appointments',
      icon: 'calendar_month',
      to: '/receptionist/appointments',
      active: activeTab === 'appointments',
      onClick: () => setActiveTab('appointments'),
    },
    {
      key: 'labs',
      label: 'Lab Tests',
      icon: 'biotech',
      active: activeTab === 'labs',
      onClick: () => setActiveTab('labs'),
    },
    {
      key: 'pharmacy',
      label: 'Pharmacy Desk',
      icon: 'medication',
      active: activeTab === 'pharmacy',
      onClick: () => setActiveTab('pharmacy'),
    },
    { key: 'display', label: 'Waiting Room TV', icon: 'tv', to: '/display' },
  ];

  const activeWaitingList = waitingList.filter((w) => w.status === 'WAITING');

  return (
    <StaffSidebarLayout
      portalLabel="Reception Desk"
      navItems={navItems}
      headerTitle="Appointments, Walk-ins & Waiting List"
      headerActions={
        <div className="flex rounded border border-light-outline-variant overflow-hidden">
          {([
            ['appointments', 'Appointments'],
            ['labs', `Lab Tests (${labs.filter((l) => l.status === 'PENDING').length})`],
            ['pharmacy', 'Pharmacy'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 font-label text-label-sm whitespace-nowrap ${
                activeTab === key
                  ? 'bg-light-primary text-white'
                  : 'bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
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
            <button type="button" onClick={() => setBanner(null)} aria-label="Dismiss">
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {activeTab === 'appointments' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left column: Scheduled Appointments + Waiting List */}
            <div className="xl:col-span-8 flex flex-col gap-6">
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
                <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Scheduled & Walk-in Appointments
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Manual check-in using Appointment ID or token number
                    </p>
                  </div>
                  <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search ID, token, or patient..."
                      className="flex-1 sm:w-64 px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm"
                    >
                      Search
                    </button>
                  </form>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                        <th className="py-3 px-4">ID / Token</th>
                        <th className="py-3 px-4">Patient</th>
                        <th className="py-3 px-4">Doctor & Time</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {loading ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                            Loading appointments...
                          </td>
                        </tr>
                      ) : appointments.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                            No matching appointments found.
                          </td>
                        </tr>
                      ) : (
                        appointments.map((appt) => (
                          <tr key={appt.id} className="hover:bg-light-surface-container-low/50">
                            <td className="py-3.5 px-4">
                              <p className="font-mono font-bold text-body-sm text-light-on-surface tabular-nums">
                                {appt.tokenNumber}
                              </p>
                              <p className="font-mono text-label-sm text-light-on-surface-variant">
                                {appt.appointmentId}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-body text-body-sm font-medium text-light-on-surface">
                                {appt.patientName}
                              </p>
                              <div className="mt-0.5 flex items-center gap-2">
                                <PriorityBadge priority={appt.priority} />
                                {appt.bookingType === 'WALK_IN' && (
                                  <span className="font-label text-[11px] text-light-on-surface-variant">
                                    Walk-in
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-body text-body-sm text-light-on-surface">{appt.doctorName}</p>
                              <p className="font-label text-label-sm text-light-on-surface-variant">
                                {formatShortDate(appt.appointmentDate)} · {appt.appointmentTime}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusBadge status={appt.status} />
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                {appt.status === 'BOOKED' && (
                                  <button
                                    type="button"
                                    disabled={busyId === appt.id}
                                    onClick={() => handleCheckIn(appt)}
                                    className="px-2.5 py-1 rounded bg-light-secondary text-white font-label text-label-sm hover:bg-teal-800 disabled:opacity-50"
                                  >
                                    Check In
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNotifyTarget(appt);
                                    setNotifyMessage(
                                      `Reminder: Please proceed to waiting area for Token ${appt.tokenNumber}.`
                                    );
                                  }}
                                  className="px-2.5 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant"
                                >
                                  Notify
                                </button>
                                {appt.status !== 'COMPLETED' && appt.status !== 'CANCELLED' && (
                                  <button
                                    type="button"
                                    disabled={busyId === appt.id}
                                    onClick={() => handleCancel(appt)}
                                    className="px-2.5 py-1 rounded border border-red-200 hover:bg-error-container/50 font-label text-label-sm text-on-error-container disabled:opacity-50"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Slot Waiting List */}
              <section
                id="waitlist"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Slot Waiting List ({activeWaitingList.length})
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Assign released slots when scheduled appointments are cancelled
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWlForm((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Add to Waiting List</span>
                  </button>
                </div>

                {showWlForm && (
                  <form
                    onSubmit={handleAddWaitlist}
                    className="bg-light-surface-container-low border border-light-outline-variant rounded p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    <input
                      type="text"
                      required
                      value={wlName}
                      onChange={(e) => setWlName(e.target.value)}
                      placeholder="Patient full name"
                      className="px-3 py-2 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                    />
                    <input
                      type="tel"
                      value={wlMobile}
                      onChange={(e) => setWlMobile(e.target.value)}
                      placeholder="Mobile number"
                      className="px-3 py-2 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                    />
                    <select
                      value={wlDoctorId}
                      onChange={(e) => setWlDoctorId(e.target.value)}
                      className="px-3 py-2 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                    >
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.specialization})
                        </option>
                      ))}
                    </select>
                    <select
                      value={wlWindow}
                      onChange={(e) => setWlWindow(e.target.value)}
                      className="px-3 py-2 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                    >
                      <option>Morning (9–12)</option>
                      <option>Afternoon (12–4)</option>
                      <option>Evening (4–7)</option>
                    </select>
                    <input
                      type="text"
                      value={wlReason}
                      onChange={(e) => setWlReason(e.target.value)}
                      placeholder="Reason / notes"
                      className="sm:col-span-2 px-3 py-2 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                    />
                    <div className="sm:col-span-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowWlForm(false)}
                        className="px-3 py-1.5 rounded border border-light-outline-variant bg-white font-label text-label-sm"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === 'wl-add'}
                        className="px-4 py-1.5 rounded bg-light-primary text-white font-label text-label-sm"
                      >
                        Save Entry
                      </button>
                    </div>
                  </form>
                )}

                {waitingList.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Waiting list is empty.
                  </p>
                ) : (
                  <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
                    {waitingList.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-body text-body-sm font-medium text-light-on-surface">
                            {item.patientName}{' '}
                            <span className="font-mono text-label-sm text-light-on-surface-variant">
                              {item.mobile}
                            </span>
                          </p>
                          <p className="font-label text-label-sm text-light-on-surface-variant">
                            {item.doctorName} · {item.preferredWindow} · {item.reason}
                          </p>
                        </div>
                        {item.status === 'WAITING' ? (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleAssignSlot(item)}
                            className="px-3 py-1.5 rounded bg-light-primary text-white font-label text-label-sm hover:bg-blue-700 disabled:opacity-50"
                          >
                            Assign Slot
                          </button>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                            Assigned {item.assignedAppointmentId || ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right panel: Walk-in Registration */}
            <aside
              id="walkin"
              className="xl:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-5 sticky top-20"
            >
              <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant pb-4">
                <div>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Walk-in Patient & Token
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Register arrival and issue instant sequential token
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant">
                    Next Token
                  </p>
                  <p className="font-mono font-bold text-headline-md text-light-primary tabular-nums">
                    {nextWalkInToken}
                  </p>
                </div>
              </div>

              <form onSubmit={handleWalkInSubmit} className="flex flex-col gap-4">
                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Patient Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="e.g., Suresh Kulkarni"
                    className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Age
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={walkInAge}
                      onChange={(e) => setWalkInAge(e.target.value)}
                      placeholder="Years"
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Mobile
                    </label>
                    <input
                      type="tel"
                      value={walkInMobile}
                      onChange={(e) => setWalkInMobile(e.target.value)}
                      placeholder="+91 98..."
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Assign Doctor *
                  </label>
                  <select
                    required
                    value={walkInDoctorId}
                    onChange={(e) => setWalkInDoctorId(e.target.value)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — Room {d.roomNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Queue Priority
                  </label>
                  <select
                    value={walkInPriority}
                    onChange={(e) => setWalkInPriority(e.target.value as PriorityLevel)}
                    className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="SENIOR_CITIZEN">Senior Citizen (65+)</option>
                    <option value="URGENT">Urgent / Triage</option>
                  </select>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                    Reason for Visit
                  </label>
                  <input
                    type="text"
                    value={walkInReason}
                    onChange={(e) => setWalkInReason(e.target.value)}
                    placeholder="e.g., Persistent cough, blood pressure check"
                    className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyId === 'walkin'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-primary hover:bg-blue-700 disabled:opacity-60 text-white font-label text-label-lg"
                >
                  <span className="material-symbols-outlined text-[18px]">confirmation_number</span>
                  <span>{busyId === 'walkin' ? 'Registering...' : 'Register & Issue Token'}</span>
                </button>
              </form>
            </aside>
          </div>
        )}

        {/* Lab Tests Tab */}
        {activeTab === 'labs' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-5 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Recommended Laboratory Tests
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Update test completion status to notify patients automatically
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Appointment</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Ordered Test</th>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {labs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        No laboratory orders recorded yet.
                      </td>
                    </tr>
                  ) : (
                    labs.map((lab) => (
                      <tr key={lab.id}>
                        <td className="py-3.5 px-4 font-mono text-label-sm text-light-on-surface-variant">
                          {lab.appointmentId}
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-sm font-medium text-light-on-surface">
                          {lab.patientName}
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-sm text-light-on-surface">
                          {lab.testName}
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-sm text-light-on-surface-variant">
                          {lab.doctorName}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                              lab.status === 'COMPLETED'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {lab.status === 'COMPLETED' ? 'Completed' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyId === lab.id}
                            onClick={() => handleToggleLab(lab)}
                            className="px-3 py-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm"
                          >
                            {lab.status === 'COMPLETED' ? 'Reopen' : 'Mark Completed'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Pharmacy Tab */}
        {activeTab === 'pharmacy' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-5 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Pharmacy Collection Desk
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Track issued digital prescriptions and medication pickup
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Rx Code</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Medicines</th>
                    <th className="py-3 px-4">Collection</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {prescriptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                        No prescriptions issued yet.
                      </td>
                    </tr>
                  ) : (
                    prescriptions.map((rx) => (
                      <tr key={rx.id}>
                        <td className="py-3.5 px-4 font-mono font-bold text-label-sm text-light-on-surface">
                          {rx.prescriptionCode}
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-sm font-medium text-light-on-surface">
                          {rx.patientName}
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-sm text-light-on-surface-variant">
                          {rx.doctorName}
                        </td>
                        <td className="py-3.5 px-4 font-body text-body-sm text-light-on-surface">
                          {rx.medicines.length} item{rx.medicines.length === 1 ? '' : 's'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                              rx.pharmacyStatus === 'COLLECTED'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {rx.pharmacyStatus === 'COLLECTED' ? 'Collected' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyId === rx.id}
                            onClick={() => handleTogglePharmacy(rx)}
                            className="px-3 py-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm"
                          >
                            {rx.pharmacyStatus === 'COLLECTED' ? 'Mark Pending' : 'Mark Collected'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Notify Patient Modal */}
      {notifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendNotification}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  Send In-App Notice
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  To {notifyTarget.patientName} ({notifyTarget.tokenNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={notifyMessage}
              onChange={(e) => setNotifyMessage(e.target.value)}
              className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === notifyTarget.id}
                className="px-4 py-2 rounded bg-light-primary text-white font-label text-label-sm"
              >
                Send Notice
              </button>
            </div>
          </form>
        </div>
      )}
    </StaffSidebarLayout>
  );
}
