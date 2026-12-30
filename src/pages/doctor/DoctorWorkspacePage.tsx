import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '../../components/common/Avatar';
import { PriorityBadge, StatusBadge } from '../../components/common/StatusBadge';
import { StaffSidebarLayout, SidebarItem } from '../../components/layout/StaffSidebarLayout';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage, formatShortDate, getClinicSocket, getTodayYmd } from '../../services/api';
import {
  Appointment,
  Doctor,
  FollowUpItem,
  MedicalHistoryItem,
  MedicineItem,
  Prescription,
  QueueEntry,
  User,
} from '../../types';

type DoctorTab =
  | 'overview'
  | 'appointments'
  | 'queue'
  | 'consultation'
  | 'prescriptions'
  | 'followups';

const EMPTY_MED: MedicineItem = { name: '', dosage: '500mg', frequency: '1-0-1', duration: '5 days' };

export function DoctorWorkspacePage() {
  const { doctorProfile } = useAuth();
  const [tab, setTab] = useState<DoctorTab>('consultation');
  const [doctor, setDoctor] = useState<Doctor | null>(doctorProfile);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [patientHistory, setPatientHistory] = useState<MedicalHistoryItem[]>([]);
  const [patientInfo, setPatientInfo] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Elapsed consultation timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Delay control
  const [delayMinutes, setDelayMinutes] = useState<number>(0);

  // Selected consultation entry
  const activeEntry = queue.find((q) => q.status === 'IN_CONSULTATION') || null;
  const waitingEntries = queue.filter(
    (q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED'
  );
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(null);
  const focusedEntry =
    queue.find((q) => q.id === selectedQueueId) || activeEntry || waitingEntries[0] || null;

  // Consultation Form
  const [vitals, setVitals] = useState({ temp: '98.6°F', bp: '120/80', spo2: '98%' });
  const [symptoms, setSymptoms] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [doctorNotes, setDoctorNotes] = useState('');
  const [instructions, setInstructions] = useState(
    'Take medicines after meals. Drink plenty of warm fluids and rest adequately.'
  );
  const [labRecommendations, setLabRecommendations] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [medicines, setMedicines] = useState<MedicineItem[]>([{ ...EMPTY_MED }]);

  const loadWorkspace = useCallback(async () => {
    try {
      const [qRes, apptRes, rxRes, fuRes] = await Promise.all([
        api.get<{ queue: QueueEntry[]; doctor: Doctor | null }>('/queue', {
          params: { date: getTodayYmd(), ...(doctorProfile?.id ? { doctorId: doctorProfile.id } : {}) },
        }),
        api.get<{ appointments: Appointment[] }>('/appointments'),
        api.get<{ prescriptions: Prescription[] }>('/prescriptions'),
        api.get<{ followUps: FollowUpItem[] }>('/follow-ups'),
      ]);
      setQueue(qRes.data.queue || []);
      setAppointments(apptRes.data.appointments || []);
      setPrescriptions(rxRes.data.prescriptions || []);
      setFollowUps(fuRes.data.followUps || []);
      if (qRes.data.doctor) {
        setDoctor(qRes.data.doctor);
        setDelayMinutes(qRes.data.doctor.currentDelayMinutes || 0);
      }
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [doctorProfile?.id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Real-time queue updates
  useEffect(() => {
    const socket = getClinicSocket();
    const events = ['queueUpdated', 'patientCheckedIn', 'consultationStarted', 'consultationCompleted'];
    events.forEach((ev) => socket.on(ev, loadWorkspace));
    return () => {
      events.forEach((ev) => socket.off(ev, loadWorkspace));
    };
  }, [loadWorkspace]);

  // Load focused patient history & draft prescription
  useEffect(() => {
    if (!focusedEntry) {
      setPatientHistory([]);
      setPatientInfo(null);
      return;
    }
    api
      .get<{ patient: User | null; history: MedicalHistoryItem[] }>('/patients/history', {
        params: { patientId: focusedEntry.patientId },
      })
      .then((res) => {
        setPatientInfo(res.data.patient);
        setPatientHistory(res.data.history || []);
      })
      .catch(() => {
        setPatientHistory([]);
      });

    const appt = appointments.find((a) => a.id === focusedEntry.appointmentRecordId);
    const existingRx = prescriptions.find((p) => p.appointmentRecordId === focusedEntry.appointmentRecordId);
    if (appt?.vitals) {
      setVitals({
        temp: appt.vitals.temp || '98.6°F',
        bp: appt.vitals.bp || '120/80',
        spo2: appt.vitals.spo2 || '98%',
      });
    }
    setSymptoms(existingRx?.symptoms || appt?.symptoms || appt?.reasonForVisit || '');
    setDiagnosis(existingRx?.diagnosis || '');
    setDoctorNotes(existingRx?.doctorNotes || '');
    setInstructions(
      existingRx?.instructions ||
        'Take medicines after meals. Drink plenty of warm fluids and rest adequately.'
    );
    setLabRecommendations(existingRx?.laboratoryRecommendations || '');
    setFollowUpDate(existingRx?.followUpDate || '');
    setMedicines(
      existingRx && existingRx.medicines.length > 0 ? existingRx.medicines : [{ ...EMPTY_MED }]
    );
  }, [focusedEntry?.id, appointments, prescriptions]);

  // Elapsed timer for active consultation
  useEffect(() => {
    if (!activeEntry?.consultationStartTime) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = new Date(activeEntry.consultationStartTime).getTime();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeEntry?.consultationStartTime]);

  function formatTimer(sec: number) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function updateMedicine(idx: number, field: keyof MedicineItem, value: string) {
    setMedicines((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  }

  async function handleCallNext() {
    const docId = doctor?.id || doctorProfile?.id;
    if (!docId) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await api.post<{ queueEntry: QueueEntry }>('/queue/call-next', { doctorId: docId });
      setSelectedQueueId(res.data.queueEntry.id);
      setTab('consultation');
      setBanner({
        type: 'success',
        text: `Started consultation with ${res.data.queueEntry.patientName} (Token ${res.data.queueEntry.tokenNumber}).`,
      });
      await loadWorkspace();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleStartEntry(entry: QueueEntry) {
    setSaving(true);
    setBanner(null);
    try {
      await api.patch(`/queue/${entry.id}/status`, { status: 'IN_CONSULTATION' });
      setSelectedQueueId(entry.id);
      setTab('consultation');
      await loadWorkspace();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelayChange(minutes: number) {
    const docId = doctor?.id || doctorProfile?.id;
    if (!docId) return;
    setDelayMinutes(minutes);
    try {
      await api.patch(`/doctors/${docId}/delay`, {
        delayMinutes: minutes,
        reason: minutes > 0 ? 'Doctor running behind schedule' : '',
      });
      setBanner({
        type: 'success',
        text: minutes > 0 ? `Schedule delay updated to +${minutes} min.` : 'Schedule reset to on-time.',
      });
      await loadWorkspace();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    }
  }

  async function handleSavePrescription(options: { isDraft: boolean; completeConsultation: boolean }) {
    if (!focusedEntry) return;
    if (!diagnosis.trim()) {
      setBanner({ type: 'error', text: 'Please enter a diagnosis before saving.' });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      await api.post('/prescriptions', {
        appointmentRecordId: focusedEntry.appointmentRecordId,
        diagnosis: diagnosis.trim(),
        symptoms: symptoms.trim(),
        doctorNotes: doctorNotes.trim(),
        instructions: instructions.trim(),
        laboratoryRecommendations: labRecommendations.trim(),
        followUpDate: followUpDate || undefined,
        medicines: medicines.filter((m) => m.name.trim().length > 0),
        vitals,
        isDraft: options.isDraft,
        completeConsultation: options.completeConsultation,
      });
      setBanner({
        type: 'success',
        text: options.completeConsultation
          ? `Consultation completed for ${focusedEntry.patientName} (Token ${focusedEntry.tokenNumber}). Digital prescription issued.`
          : options.isDraft
          ? 'Consultation draft saved.'
          : 'Digital prescription issued.',
      });
      if (options.completeConsultation) {
        setSelectedQueueId(null);
      }
      await loadWorkspace();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const navItems: SidebarItem[] = [
    { key: 'overview', label: 'Overview', icon: 'dashboard', active: tab === 'overview', onClick: () => setTab('overview') },
    {
      key: 'appointments',
      label: "Today's Appointments",
      icon: 'calendar_today',
      active: tab === 'appointments',
      onClick: () => setTab('appointments'),
    },
    { key: 'queue', label: 'Patient Queue', icon: 'queue', active: tab === 'queue', onClick: () => setTab('queue') },
    {
      key: 'consultation',
      label: 'Consultation',
      icon: 'clinical_notes',
      active: tab === 'consultation',
      onClick: () => setTab('consultation'),
    },
    {
      key: 'prescriptions',
      label: 'Prescriptions',
      icon: 'prescriptions',
      active: tab === 'prescriptions',
      onClick: () => setTab('prescriptions'),
    },
    { key: 'followups', label: 'Follow-ups', icon: 'event_repeat', active: tab === 'followups', onClick: () => setTab('followups') },
  ];

  const completedToday = queue.filter((q) => q.status === 'COMPLETED').length;

  return (
    <StaffSidebarLayout
      portalLabel="Doctor Workspace"
      sidebarWidth="sm"
      userSubtitle={doctor ? `${doctor.specialization} · Room ${doctor.roomNumber}` : 'Attending Physician'}
      navItems={navItems}
      headerTitle={
        focusedEntry
          ? `Token ${focusedEntry.tokenNumber} · ${focusedEntry.patientName}`
          : 'Consultation Workspace'
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm">
            <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant">
              timer
            </span>
            <span className="font-mono tabular-nums text-light-on-surface">
              {activeEntry ? formatTimer(elapsedSeconds) : '00:00'}
            </span>
          </div>

          <select
            aria-label="Report schedule delay"
            value={delayMinutes}
            onChange={(e) => handleDelayChange(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm"
          >
            <option value={0}>On Time</option>
            <option value={10}>Delay +10 min</option>
            <option value={20}>Delay +20 min</option>
            <option value={30}>Delay +30 min</option>
            <option value={45}>Delay +45 min</option>
          </select>

          {tab === 'consultation' && focusedEntry && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSavePrescription({ isDraft: true, completeConsultation: false })}
                className="px-3 py-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSavePrescription({ isDraft: false, completeConsultation: true })}
                className="px-3.5 py-1.5 rounded bg-light-primary hover:bg-blue-700 text-white font-label text-label-sm disabled:opacity-50"
              >
                Complete Consultation
              </button>
            </>
          )}

          {!activeEntry && waitingEntries.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleCallNext}
              className="px-3.5 py-1.5 rounded bg-light-secondary hover:bg-teal-800 text-white font-label text-label-sm disabled:opacity-50"
            >
              Call Next Patient
            </button>
          )}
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

        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Scheduled', value: appointments.length, icon: 'calendar_month' },
                { label: 'Waiting in Queue', value: waitingEntries.length, icon: 'hourglass_top' },
                { label: 'In Consultation', value: activeEntry ? 1 : 0, icon: 'stethoscope' },
                { label: 'Completed Today', value: completedToday, icon: 'task_alt' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-4"
                >
                  <div className="flex items-center justify-between text-light-on-surface-variant mb-1">
                    <span className="font-label text-label-sm">{stat.label}</span>
                    <span className="material-symbols-outlined text-[18px]">{stat.icon}</span>
                  </div>
                  <p className="font-display text-headline-lg tabular-nums text-light-on-surface">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-title-lg text-light-on-surface">
                  Next Patients in Queue
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('queue')}
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  Open full queue
                </button>
              </div>
              {waitingEntries.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No patients waiting right now.
                </p>
              ) : (
                <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
                  {waitingEntries.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-title-lg text-light-primary tabular-nums">
                          {entry.tokenNumber}
                        </span>
                        <div>
                          <p className="font-body text-body-sm font-medium text-light-on-surface">
                            {entry.patientName}
                          </p>
                          <p className="font-label text-label-sm text-light-on-surface-variant">
                            {entry.appointmentId} · Est. wait ~{entry.estimatedWaitMinutes} min
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <PriorityBadge priority={entry.priority} />
                        <button
                          type="button"
                          disabled={saving || Boolean(activeEntry)}
                          onClick={() => handleStartEntry(entry)}
                          className="px-3 py-1.5 rounded bg-light-primary text-white font-label text-label-sm disabled:opacity-40"
                        >
                          Consult
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* CONSULTATION TAB */}
        {tab === 'consultation' && (
          <>
            {loading ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-10 text-center font-body text-body-sm text-light-on-surface-variant">
                Loading consultation workspace...
              </div>
            ) : !focusedEntry ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
                <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant">
                  medical_information
                </span>
                <p className="font-headline text-title-lg text-light-on-surface">
                  No active consultation right now
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  When patients check in at reception, call the next token to begin.
                </p>
                {waitingEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCallNext}
                    className="mt-2 px-4 py-2 rounded bg-light-primary text-white font-label text-label-sm"
                  >
                    Call Next Patient
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left Column: Patient Profile, Allergies, Vitals, History */}
                <div className="xl:col-span-4 flex flex-col gap-5">
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
                    <div className="flex items-center gap-3.5">
                      <Avatar
                        src={patientInfo?.avatarUrl}
                        name={focusedEntry.patientName}
                        tone="blue"
                        className="w-14 h-14 text-title-lg"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-headline text-title-lg text-light-on-surface truncate">
                            {focusedEntry.patientName}
                          </h2>
                          <StatusBadge status={focusedEntry.status} />
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {patientInfo?.age ? `${patientInfo.age} yrs` : 'Age N/A'} ·{' '}
                          {patientInfo?.gender || '—'} ·{' '}
                          <span className="font-mono">{focusedEntry.appointmentId}</span>
                        </p>
                        <div className="mt-1">
                          <PriorityBadge priority={focusedEntry.priority} />
                        </div>
                      </div>
                    </div>

                    {/* Allergies warning banner */}
                    <div className="bg-error-container/80 border border-red-200 text-on-error-container rounded px-3.5 py-2.5 flex items-start gap-2.5">
                      <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5">
                        warning
                      </span>
                      <div>
                        <p className="font-label text-label-sm uppercase tracking-wider">
                          Allergies & Precautions
                        </p>
                        <p className="font-body text-body-sm font-medium">
                          {patientInfo?.allergies || 'No known drug allergies recorded'}
                        </p>
                      </div>
                    </div>

                    {/* Vitals Editable Grid */}
                    <div>
                      <p className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant mb-2">
                        Recorded Vitals
                      </p>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="border border-light-outline-variant rounded p-2.5 bg-light-surface-container-low/50">
                          <label className="block font-label text-[10px] uppercase text-light-on-surface-variant">
                            Temp
                          </label>
                          <input
                            type="text"
                            value={vitals.temp}
                            onChange={(e) => setVitals((v) => ({ ...v, temp: e.target.value }))}
                            className="w-full bg-transparent font-mono font-semibold text-body-sm text-light-on-surface outline-none"
                          />
                        </div>
                        <div className="border border-light-outline-variant rounded p-2.5 bg-light-surface-container-low/50">
                          <label className="block font-label text-[10px] uppercase text-light-on-surface-variant">
                            BP
                          </label>
                          <input
                            type="text"
                            value={vitals.bp}
                            onChange={(e) => setVitals((v) => ({ ...v, bp: e.target.value }))}
                            className="w-full bg-transparent font-mono font-semibold text-body-sm text-light-on-surface outline-none"
                          />
                        </div>
                        <div className="border border-light-outline-variant rounded p-2.5 bg-light-surface-container-low/50">
                          <label className="block font-label text-[10px] uppercase text-light-on-surface-variant">
                            SpO2
                          </label>
                          <input
                            type="text"
                            value={vitals.spo2}
                            onChange={(e) => setVitals((v) => ({ ...v, spo2: e.target.value }))}
                            className="w-full bg-transparent font-mono font-semibold text-body-sm text-light-on-surface outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Previous Medical History */}
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3">
                    <h3 className="font-headline text-title-lg text-light-on-surface">
                      Previous Medical History
                    </h3>
                    {patientHistory.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        No prior visits recorded at ClinicNova.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2.5">
                        {patientHistory.slice(0, 4).map((item) => (
                          <div
                            key={item.id}
                            className="border border-light-outline-variant rounded p-3 flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-body text-body-sm font-medium text-light-on-surface">
                                {item.title}
                              </span>
                              <span className="font-mono text-label-sm text-light-on-surface-variant whitespace-nowrap">
                                {formatShortDate(item.consultationDate)}
                              </span>
                            </div>
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              {item.diagnosis}
                            </p>
                            <p className="font-label text-label-sm text-light-secondary">
                              {item.doctorName}
                              {item.prescriptionCode ? ` · ${item.prescriptionCode}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Consultation Notes & Digital Prescription Editor */}
                <div className="xl:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 sm:p-6 flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
                    <div>
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        Clinical Notes & Digital Prescription
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Issued prescriptions immediately appear in the patient&apos;s portal & pharmacy desk
                      </p>
                    </div>
                    {focusedEntry.status !== 'IN_CONSULTATION' && !activeEntry && (
                      <button
                        type="button"
                        onClick={() => handleStartEntry(focusedEntry)}
                        className="px-3.5 py-1.5 rounded bg-light-secondary text-white font-label text-label-sm"
                      >
                        Mark In Consultation
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Current Symptoms
                      </label>
                      <textarea
                        rows={3}
                        value={symptoms}
                        onChange={(e) => setSymptoms(e.target.value)}
                        placeholder="Describe chief complaints and duration..."
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Primary Diagnosis *
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={diagnosis}
                        onChange={(e) => setDiagnosis(e.target.value)}
                        placeholder="e.g., Acute Viral Rhinitis / Upper Respiratory Tract Infection"
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Doctor Notes / Observations
                    </label>
                    <textarea
                      rows={2}
                      value={doctorNotes}
                      onChange={(e) => setDoctorNotes(e.target.value)}
                      placeholder="Examination findings, chest auscultation, throat exam..."
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>

                  {/* Dynamic Prescription Table */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-headline text-body-lg font-semibold text-light-on-surface">
                        Prescription Medicines
                      </h3>
                      <button
                        type="button"
                        onClick={() => setMedicines((prev) => [...prev, { ...EMPTY_MED }])}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded bg-light-primary-container text-light-on-primary-container hover:bg-blue-100 font-label text-label-sm"
                      >
                        <span className="material-symbols-outlined text-[16px]">add</span>
                        <span>Add Medicine</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      {medicines.map((med, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-light-surface-container-low/60 border border-light-outline-variant rounded p-2.5"
                        >
                          <input
                            type="text"
                            value={med.name}
                            onChange={(e) => updateMedicine(idx, 'name', e.target.value)}
                            placeholder="Medicine name (e.g., Tab. Paracetamol)"
                            className="sm:col-span-5 px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                          />
                          <input
                            type="text"
                            value={med.dosage}
                            onChange={(e) => updateMedicine(idx, 'dosage', e.target.value)}
                            placeholder="Dosage"
                            className="sm:col-span-2 px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-body-sm"
                          />
                          <input
                            type="text"
                            value={med.frequency}
                            onChange={(e) => updateMedicine(idx, 'frequency', e.target.value)}
                            placeholder="1-0-1"
                            className="sm:col-span-2 px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-mono text-body-sm"
                          />
                          <input
                            type="text"
                            value={med.duration}
                            onChange={(e) => updateMedicine(idx, 'duration', e.target.value)}
                            placeholder="5 days"
                            className="sm:col-span-2 px-2.5 py-1.5 rounded border border-light-outline-variant bg-white font-body text-body-sm"
                          />
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setMedicines((prev) =>
                                  prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ ...EMPTY_MED }]
                                )
                              }
                              className="p-1.5 rounded text-light-on-surface-variant hover:text-on-error-container hover:bg-error-container/50"
                              aria-label="Remove medicine"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Laboratory Recommendations
                      </label>
                      <input
                        type="text"
                        value={labRecommendations}
                        onChange={(e) => setLabRecommendations(e.target.value)}
                        placeholder="e.g., Complete Blood Count (CBC), CRP"
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Follow-up Date
                      </label>
                      <input
                        type="date"
                        value={followUpDate}
                        min={getTodayYmd()}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Patient Instructions & Advice
                    </label>
                    <textarea
                      rows={2}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>

                  <div className="pt-3 border-t border-light-outline-variant flex flex-wrap items-center justify-end gap-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSavePrescription({ isDraft: true, completeConsultation: false })}
                      className="px-4 py-2 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm disabled:opacity-50"
                    >
                      Save Draft
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSavePrescription({ isDraft: false, completeConsultation: true })}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-light-primary hover:bg-blue-700 text-white font-label text-label-lg disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      <span>
                        {saving ? 'Completing...' : 'Complete Consultation & Advance Queue'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* TODAY'S APPOINTMENTS TAB */}
        {tab === 'appointments' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-5 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                My Appointments
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Token / ID</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Slot</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {appointments.map((appt) => (
                    <tr key={appt.id}>
                      <td className="py-3.5 px-4">
                        <p className="font-mono font-bold text-body-sm">{appt.tokenNumber}</p>
                        <p className="font-mono text-label-sm text-light-on-surface-variant">
                          {appt.appointmentId}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-body text-body-sm font-medium">
                        {appt.patientName}
                      </td>
                      <td className="py-3.5 px-4 font-label text-label-sm text-light-on-surface-variant">
                        {formatShortDate(appt.appointmentDate)} · {appt.appointmentTime}
                      </td>
                      <td className="py-3.5 px-4 font-body text-body-sm text-light-on-surface-variant">
                        {appt.reasonForVisit}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={appt.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* PATIENT QUEUE TAB */}
        {tab === 'queue' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-5 border-b border-light-outline-variant flex items-center justify-between gap-3">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Live Patient Queue
              </h2>
              {!activeEntry && waitingEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleCallNext}
                  className="px-3.5 py-1.5 rounded bg-light-primary text-white font-label text-label-sm"
                >
                  Call Next Patient
                </button>
              )}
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
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {queue.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3.5 px-4 font-mono font-bold tabular-nums">{entry.tokenNumber}</td>
                      <td className="py-3.5 px-4 font-body text-body-sm font-medium">{entry.patientName}</td>
                      <td className="py-3.5 px-4">
                        <PriorityBadge priority={entry.priority} />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-body-sm tabular-nums">
                        {entry.status === 'COMPLETED' ? '—' : `~${entry.estimatedWaitMinutes} min`}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={entry.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedQueueId(entry.id);
                            setTab('consultation');
                          }}
                          className="px-3 py-1.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
                        >
                          Open Notes
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* PRESCRIPTIONS TAB */}
        {tab === 'prescriptions' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {prescriptions.length === 0 ? (
              <div className="md:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-8 text-center font-body text-body-sm text-light-on-surface-variant">
                No prescriptions issued yet.
              </div>
            ) : (
              prescriptions.map((rx) => (
                <article
                  key={rx.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono font-bold text-body-md text-light-primary">
                        {rx.prescriptionCode}
                      </p>
                      <p className="font-body text-body-sm font-medium text-light-on-surface">
                        {rx.patientName} · {formatShortDate(rx.consultationDate)}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                        rx.isDraft
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      {rx.isDraft ? 'Draft' : 'Issued'}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface">
                    <strong>Diagnosis:</strong> {rx.diagnosis}
                  </p>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    {rx.medicines.map((m) => `${m.name} (${m.dosage})`).join(', ')}
                  </p>
                </article>
              ))
            )}
          </section>
        )}

        {/* FOLLOW-UPS TAB */}
        {tab === 'followups' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-5 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Scheduled Follow-ups
              </h2>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {followUps.length === 0 ? (
                <p className="p-8 text-center font-body text-body-sm text-light-on-surface-variant">
                  No follow-ups scheduled yet.
                </p>
              ) : (
                followUps.map((fu) => (
                  <div key={fu.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-body text-body-sm font-medium text-light-on-surface">
                        {fu.patientName}
                      </p>
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        {fu.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-body-sm text-light-on-surface">
                        {formatShortDate(fu.followUpDate)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                        {fu.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>
    </StaffSidebarLayout>
  );
}
