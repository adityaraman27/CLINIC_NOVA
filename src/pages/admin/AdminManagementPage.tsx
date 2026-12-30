import { useCallback, useEffect, useState } from 'react';
import { StatusBadge } from '../../components/common/StatusBadge';
import { StaffSidebarLayout, SidebarItem } from '../../components/layout/StaffSidebarLayout';
import { api, extractErrorMessage, formatShortDate, formatTimeAgo } from '../../services/api';
import { Appointment, AuditLogItem, ClinicSettings, Doctor, User } from '../../types';

type AdminTab = 'directory' | 'patients' | 'appointments' | 'audit';

export function AdminManagementPage() {
  const [tab, setTab] = useState<AdminTab>('directory');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [patients, setPatients] = useState<User[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add Doctor modal
  const [showAddDoctor, setShowAddDoctor] = useState(false);
  const [docForm, setDocForm] = useState({
    name: '',
    email: '',
    specialization: 'General Medicine',
    roomNumber: '',
    qualifications: 'MBBS, MD',
    experience: '6',
    consultationFee: '600',
    workingHours: '09:30 AM – 05:30 PM',
  });

  // Add Staff modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    title: 'Receptionist',
    shift: '09:00 AM – 05:00 PM',
    role: 'RECEPTIONIST' as 'RECEPTIONIST' | 'ADMIN',
  });

  // Filters
  const [patientSearch, setPatientSearch] = useState('');
  const [apptStatusFilter, setApptStatusFilter] = useState('ALL');

  const loadAll = useCallback(async () => {
    try {
      const [docRes, staffRes, setRes, patRes, apptRes, auditRes] = await Promise.all([
        api.get<{ doctors: Doctor[] }>('/doctors', { params: { includeInactive: 'true' } }),
        api.get<{ staff: User[] }>('/staff'),
        api.get<{ clinic: ClinicSettings }>('/clinic/settings'),
        api.get<{ patients: User[] }>('/patients'),
        api.get<{ appointments: Appointment[] }>('/appointments'),
        api.get<{ auditLogs: AuditLogItem[] }>('/audit-logs'),
      ]);
      setDoctors(docRes.data.doctors || []);
      setStaff(staffRes.data.staff || []);
      setSettings(setRes.data.clinic);
      setPatients(patRes.data.patients || []);
      setAppointments(apptRes.data.appointments || []);
      setAuditLogs(auditRes.data.auditLogs || []);
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleSaveSettings(e?: React.FormEvent) {
    e?.preventDefault();
    if (!settings) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await api.put<{ clinic: ClinicSettings }>('/clinic/settings', {
        name: settings.name,
        address: settings.address,
        contactNumber: settings.contactNumber,
        email: settings.email,
        workingHours: settings.workingHours,
        appointmentDuration: Number(settings.appointmentDuration),
        defaultConsultationDuration: Number(settings.defaultConsultationDuration),
        predictionRule: settings.queueSettings.predictionRule,
        displayMode: settings.languageSettings.displayMode,
      });
      setSettings(res.data.clinic);
      setBanner({ type: 'success', text: 'Clinic settings saved successfully.' });
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddDoctor(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await api.post('/doctors', {
        ...docForm,
        experience: Number(docForm.experience) || 5,
        consultationFee: Number(docForm.consultationFee) || 500,
      });
      setBanner({ type: 'success', text: `Added ${docForm.name} to ClinicNova.` });
      setShowAddDoctor(false);
      setDocForm({
        name: '',
        email: '',
        specialization: 'General Medicine',
        roomNumber: '',
        qualifications: 'MBBS, MD',
        experience: '6',
        consultationFee: '600',
        workingHours: '09:30 AM – 05:30 PM',
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleDoctor(doc: Doctor) {
    try {
      await api.put(`/doctors/${doc.id}`, { isActive: !doc.isActive });
      setBanner({
        type: 'success',
        text: `${doc.name} is now ${!doc.isActive ? 'active' : 'inactive'}.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    }
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      await api.post('/staff', staffForm);
      setBanner({ type: 'success', text: `Added staff account for ${staffForm.name}.` });
      setShowAddStaff(false);
      setStaffForm({
        name: '',
        email: '',
        title: 'Receptionist',
        shift: '09:00 AM – 05:00 PM',
        role: 'RECEPTIONIST',
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStaff(member: User) {
    try {
      await api.patch(`/staff/${member.id}`, { isActive: !member.isActive });
      setBanner({
        type: 'success',
        text: `${member.name} account ${!member.isActive ? 'activated' : 'deactivated'}.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    }
  }

  async function handleCancelAppointment(appt: Appointment) {
    try {
      await api.patch(`/appointments/${appt.id}/cancel`);
      setBanner({ type: 'success', text: `Cancelled appointment ${appt.appointmentId}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    }
  }

  async function handleResetDemo() {
    setSaving(true);
    setBanner(null);
    try {
      await api.post('/admin/reset-demo');
      setBanner({ type: 'success', text: 'Demo dataset reset to the initial clinic seed state.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const navItems: SidebarItem[] = [
    { key: 'analytics', label: 'Analytics Dashboard', icon: 'monitoring', to: '/admin/analytics' },
    {
      key: 'directory',
      label: 'Doctors & Settings',
      icon: 'settings',
      active: tab === 'directory',
      onClick: () => setTab('directory'),
    },
    {
      key: 'patients',
      label: 'Patients Directory',
      icon: 'groups',
      active: tab === 'patients',
      onClick: () => setTab('patients'),
    },
    {
      key: 'appointments',
      label: 'All Appointments',
      icon: 'calendar_month',
      active: tab === 'appointments',
      onClick: () => setTab('appointments'),
    },
    {
      key: 'audit',
      label: 'Audit Logs',
      icon: 'history',
      active: tab === 'audit',
      onClick: () => setTab('audit'),
    },
    { key: 'display', label: 'Waiting Room TV', icon: 'tv', to: '/display' },
  ];

  const filteredPatients = patients.filter((p) => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      (p.patientCode || '').toLowerCase().includes(q)
    );
  });

  const filteredAppointments = appointments.filter((a) =>
    apptStatusFilter === 'ALL' ? true : a.status === apptStatusFilter
  );

  return (
    <StaffSidebarLayout
      portalLabel="Admin Portal"
      navItems={navItems}
      headerTitle="Management & Clinic Settings"
      headerActions={
        <>
          <button
            type="button"
            disabled={saving}
            onClick={handleResetDemo}
            className="px-3.5 py-2 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm disabled:opacity-50"
          >
            Reset Demo Data
          </button>
          <button
            type="button"
            disabled={saving || !settings}
            onClick={() => handleSaveSettings()}
            className="px-4 py-2 rounded bg-light-primary hover:bg-blue-700 text-white font-label text-label-sm disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Clinic Settings'}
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
            <button type="button" onClick={() => setBanner(null)} aria-label="Dismiss">
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {/* DIRECTORY & SETTINGS TAB */}
        {tab === 'directory' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 flex flex-col gap-6">
              {/* Doctors Table */}
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
                <div className="p-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Clinic Doctors ({doctors.length})
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Manage physician profiles, rooms, and active status
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddDoctor(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary text-white font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Add Doctor</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                        <th className="py-3 px-4">Doctor</th>
                        <th className="py-3 px-4">Room / Hours</th>
                        <th className="py-3 px-4">Fee</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {loading ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                            Loading doctors...
                          </td>
                        </tr>
                      ) : (
                        doctors.map((doc) => (
                          <tr key={doc.id}>
                            <td className="py-3.5 px-4">
                              <p className="font-body text-body-sm font-medium text-light-on-surface">
                                {doc.name}
                              </p>
                              <p className="font-label text-label-sm text-light-on-surface-variant">
                                {doc.specialization}
                              </p>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-mono text-label-sm text-light-on-surface">
                                Room {doc.roomNumber}
                              </p>
                              <p className="font-label text-label-sm text-light-on-surface-variant">
                                {doc.workingHours}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-body-sm tabular-nums">
                              ₹{doc.consultationFee}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                                  doc.isActive
                                    ? 'bg-success-container text-on-success-container'
                                    : 'bg-error-container text-on-error-container'
                                }`}
                              >
                                {doc.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleToggleDoctor(doc)}
                                className="px-2.5 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm"
                              >
                                {doc.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Staff Table */}
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
                <div className="p-4 border-b border-light-outline-variant flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Reception & Support Staff ({staff.length})
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Manage front-desk and administrator access
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddStaff(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Add Staff</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                        <th className="py-3 px-4">Staff Member</th>
                        <th className="py-3 px-4">Role / Shift</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {staff.map((member) => (
                        <tr key={member.id}>
                          <td className="py-3.5 px-4">
                            <p className="font-body text-body-sm font-medium text-light-on-surface">
                              {member.name}
                            </p>
                            <p className="font-label text-label-sm text-light-on-surface-variant">
                              {member.email}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-label text-label-sm text-light-on-surface">
                              {member.title || member.role}
                            </p>
                            <p className="font-label text-label-sm text-light-on-surface-variant">
                              {member.shift || '—'}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                                member.isActive
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {member.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleStaff(member)}
                              className="px-2.5 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-sm"
                            >
                              {member.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            {/* Right Column: Single-Clinic Settings Form */}
            <aside className="xl:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 sticky top-20">
              <h2 className="font-headline text-title-lg text-light-on-surface mb-1">
                Single-Clinic Configuration
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant mb-4">
                Updates apply across booking, queue prediction, and waiting-room display.
              </p>

              {settings ? (
                <form onSubmit={handleSaveSettings} className="flex flex-col gap-3.5">
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Clinic Name
                    </label>
                    <input
                      type="text"
                      value={settings.name}
                      onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Address
                    </label>
                    <input
                      type="text"
                      value={settings.address}
                      onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Contact Number
                      </label>
                      <input
                        type="text"
                        value={settings.contactNumber}
                        onChange={(e) => setSettings({ ...settings, contactNumber: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={settings.email}
                        onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Working Hours
                    </label>
                    <input
                      type="text"
                      value={settings.workingHours}
                      onChange={(e) => setSettings({ ...settings, workingHours: e.target.value })}
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Slot Duration (min)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={settings.appointmentDuration}
                        onChange={(e) =>
                          setSettings({ ...settings, appointmentDuration: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-mono text-body-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                        Avg Consult (min)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={settings.defaultConsultationDuration}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            defaultConsultationDuration: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded border border-light-outline-variant font-mono text-body-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Queue Prediction Rule
                    </label>
                    <select
                      value={settings.queueSettings.predictionRule}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          queueSettings: {
                            ...settings.queueSettings,
                            predictionRule: e.target.value as 'rolling_avg_priority' | 'fixed_baseline',
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    >
                      <option value="rolling_avg_priority">Rolling Avg + Priority Weight</option>
                      <option value="fixed_baseline">Fixed Baseline Duration</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      Waiting-Room Display Language
                    </label>
                    <select
                      value={settings.languageSettings.displayMode}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          languageSettings: {
                            ...settings.languageSettings,
                            displayMode: e.target.value as 'bilingual' | 'en',
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
                    >
                      <option value="bilingual">Bilingual (English + हिंदी)</option>
                      <option value="en">English Only</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="mt-2 w-full px-4 py-2.5 rounded bg-light-primary hover:bg-blue-700 text-white font-label text-label-lg disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Clinic Settings'}
                  </button>
                </form>
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant">Loading settings...</p>
              )}
            </aside>
          </div>
        )}

        {/* PATIENTS DIRECTORY TAB */}
        {tab === 'patients' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Patients Directory ({filteredPatients.length})
              </h2>
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Search name, email, or ID..."
                className="w-full sm:w-64 px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Patient Code</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Age / Gender</th>
                    <th className="py-3 px-4">Allergies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredPatients.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono text-label-sm text-light-primary">
                        {p.patientCode || '—'}
                      </td>
                      <td className="py-3 px-4 font-body text-body-sm font-medium text-light-on-surface">
                        {p.name}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-body text-body-sm text-light-on-surface">{p.email}</p>
                        <p className="font-mono text-label-sm text-light-on-surface-variant">{p.mobile}</p>
                      </td>
                      <td className="py-3 px-4 font-body text-body-sm text-light-on-surface-variant">
                        {p.age ? `${p.age}y` : '—'} · {p.gender || '—'}
                      </td>
                      <td className="py-3 px-4 font-body text-body-sm text-light-on-surface-variant">
                        {p.allergies || 'None recorded'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ALL APPOINTMENTS TAB */}
        {tab === 'appointments' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                All Appointments ({filteredAppointments.length})
              </h2>
              <select
                value={apptStatusFilter}
                onChange={(e) => setApptStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="BOOKED">Booked</option>
                <option value="CHECKED_IN">Checked In</option>
                <option value="WAITING">Waiting</option>
                <option value="IN_CONSULTATION">In Consultation</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-light-surface-container-low border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                    <th className="py-3 px-4">Token / ID</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Date & Slot</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredAppointments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4">
                        <p className="font-mono font-bold text-body-sm">{a.tokenNumber}</p>
                        <p className="font-mono text-label-sm text-light-on-surface-variant">
                          {a.appointmentId}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-body text-body-sm font-medium">{a.patientName}</td>
                      <td className="py-3 px-4 font-body text-body-sm">{a.doctorName}</td>
                      <td className="py-3 px-4 font-label text-label-sm text-light-on-surface-variant">
                        {formatShortDate(a.appointmentDate)} · {a.appointmentTime}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {a.status !== 'COMPLETED' && a.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleCancelAppointment(a)}
                            className="px-2.5 py-1 rounded border border-red-200 hover:bg-error-container/50 font-label text-label-sm text-on-error-container"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* AUDIT LOGS TAB */}
        {tab === 'audit' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden">
            <div className="p-4 border-b border-light-outline-variant">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                System Audit Logs
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Recent administrative, queue, priority, and clinical actions
              </p>
            </div>
            <div className="divide-y divide-light-outline-variant">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-body text-body-sm text-light-on-surface">
                      <span className="font-mono font-semibold text-light-primary mr-2">
                        {log.action}
                      </span>
                      {log.details}
                    </p>
                    <p className="font-label text-label-sm text-light-on-surface-variant mt-0.5">
                      {log.actorName} ({log.actorRole}) · {log.entityType} {log.entityId}
                    </p>
                  </div>
                  <span className="font-mono text-label-sm text-light-on-surface-variant whitespace-nowrap">
                    {formatTimeAgo(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Add Doctor Modal */}
      {showAddDoctor && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddDoctor}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-lg p-6 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg">Add New Doctor</h3>
              <button type="button" onClick={() => setShowAddDoctor(false)} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Full Name (e.g., Dr. Kavita Rao)"
                value={docForm.name}
                onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={docForm.email}
                onChange={(e) => setDocForm({ ...docForm, email: e.target.value })}
                className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
              <input
                type="text"
                required
                placeholder="Specialization"
                value={docForm.specialization}
                onChange={(e) => setDocForm({ ...docForm, specialization: e.target.value })}
                className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
              <input
                type="text"
                required
                placeholder="Room Number (e.g., 205)"
                value={docForm.roomNumber}
                onChange={(e) => setDocForm({ ...docForm, roomNumber: e.target.value })}
                className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
              <input
                type="text"
                placeholder="Qualifications"
                value={docForm.qualifications}
                onChange={(e) => setDocForm({ ...docForm, qualifications: e.target.value })}
                className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
              <input
                type="number"
                placeholder="Consultation Fee (₹)"
                value={docForm.consultationFee}
                onChange={(e) => setDocForm({ ...docForm, consultationFee: e.target.value })}
                className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddDoctor(false)}
                className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded bg-light-primary text-white font-label text-label-sm"
              >
                Create Doctor
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Staff Modal */}
      {showAddStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddStaff}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md w-full max-w-md p-6 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg">Add Staff Member</h3>
              <button type="button" onClick={() => setShowAddStaff(false)} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={staffForm.name}
              onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
            />
            <select
              value={staffForm.role}
              onChange={(e) =>
                setStaffForm({ ...staffForm, role: e.target.value as 'RECEPTIONIST' | 'ADMIN' })
              }
              className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
            >
              <option value="RECEPTIONIST">Receptionist</option>
              <option value="ADMIN">Admin</option>
            </select>
            <input
              type="text"
              placeholder="Shift (e.g., 09:00 AM – 05:00 PM)"
              value={staffForm.shift}
              onChange={(e) => setStaffForm({ ...staffForm, shift: e.target.value })}
              className="px-3 py-2 rounded border border-light-outline-variant font-body text-body-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddStaff(false)}
                className="px-4 py-2 rounded border border-light-outline-variant font-label text-label-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded bg-light-primary text-white font-label text-label-sm"
              >
                Create Staff
              </button>
            </div>
          </form>
        </div>
      )}
    </StaffSidebarLayout>
  );
}
