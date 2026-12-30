import { useEffect, useState } from 'react';
import { PatientHeader } from '../../components/layout/PatientHeader';
import { useAuth } from '../../context/AuthContext';
import { api, formatShortDate } from '../../services/api';
import { LabTestItem, Prescription } from '../../types';

export function PrescriptionsPage() {
  const { user } = useAuth();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [labTests, setLabTests] = useState<LabTestItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<{ prescriptions: Prescription[] }>('/prescriptions'),
      api.get<{ labTests: LabTestItem[] }>('/labs'),
    ])
      .then(([rxRes, labRes]) => {
        setPrescriptions(rxRes.data.prescriptions);
        setLabTests(labRes.data.labTests);
        if (rxRes.data.prescriptions.length > 0) {
          setSelectedId(rxRes.data.prescriptions[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const active = prescriptions.find((p) => p.id === selectedId) || prescriptions[0] || null;
  const activeLabs = active
    ? labTests.filter((l) => l.appointmentRecordId === active.appointmentRecordId)
    : [];

  function handleDownload(rx: Prescription) {
    const lines = [
      'CLINICNOVA CARE CENTRE — DIGITAL PRESCRIPTION',
      '100 Feet Road, Indiranagar, Bengaluru · Reg: KA-MED-2026-884',
      '==============================================================',
      `Prescription ID: ${rx.prescriptionCode}`,
      `Appointment ID:  ${rx.appointmentId}`,
      `Date:            ${formatShortDate(rx.consultationDate)}`,
      `Doctor:          ${rx.doctorName} (${rx.doctorQualifications}) · ${rx.doctorRegCode}`,
      `Patient:         ${rx.patientName}${rx.patientAge ? ` · ${rx.patientAge} yrs` : ''}${rx.patientGender ? `, ${rx.patientGender}` : ''}`,
      '',
      `DIAGNOSIS: ${rx.diagnosis}`,
      '',
      'MEDICINES:',
      ...rx.medicines.map(
        (m, idx) => `  ${idx + 1}. ${m.name} | ${m.dosage} | ${m.frequency} | ${m.duration}`
      ),
      '',
      `INSTRUCTIONS: ${rx.instructions}`,
      rx.laboratoryRecommendations ? `LAB TESTS: ${rx.laboratoryRecommendations}` : '',
      rx.followUpDate ? `FOLLOW-UP DATE: ${formatShortDate(rx.followUpDate)}` : '',
    ].filter(Boolean);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ClinicNova-${rx.prescriptionCode}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <PatientHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {loading ? (
          <div className="h-96 rounded-md bg-light-surface-container-low animate-pulse" />
        ) : prescriptions.length === 0 ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-10 text-center">
            <h1 className="font-headline text-headline-md mb-2">No Prescriptions Yet</h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Digital prescriptions issued after your consultations will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Consultation History List */}
            <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-4 no-print">
              <h2 className="font-title text-title-lg text-light-on-surface">Medical History</h2>
              <div className="flex flex-col gap-2.5">
                {prescriptions.map((rx) => {
                  const isSelected = active?.id === rx.id;
                  return (
                    <button
                      key={rx.id}
                      type="button"
                      onClick={() => setSelectedId(rx.id)}
                      className={`text-left p-3.5 rounded flex flex-col gap-1 border ${
                        isSelected
                          ? 'border-2 border-light-primary bg-light-primary-container'
                          : 'border-light-outline-variant bg-light-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span
                          className={`font-title text-title-md truncate ${
                            isSelected ? 'text-light-on-primary-container' : 'text-light-on-surface'
                          }`}
                        >
                          {rx.diagnosis.split('.')[0].slice(0, 28)}
                        </span>
                        <span
                          className={`font-label text-label-sm tabular-nums shrink-0 ${
                            isSelected
                              ? 'text-light-on-primary-container'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          {formatShortDate(rx.consultationDate)}
                        </span>
                      </div>
                      <span
                        className={`font-body text-body-md ${
                          isSelected
                            ? 'text-light-on-primary-container'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {rx.doctorName} · {rx.prescriptionCode}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right: Digital Prescription Document */}
            {active && (
              <article className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-6 sm:p-8 shadow-sm flex flex-col gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-light-outline-variant">
                  <div>
                    <span className="font-label text-label-sm text-light-primary uppercase tracking-wider">
                      Digital Prescription · {active.prescriptionCode}
                    </span>
                    <h1 className="font-headline text-headline-md text-light-on-surface mt-1">
                      ClinicNova Care Centre
                    </h1>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      100 Feet Road, Indiranagar, Bengaluru · Reg: KA-MED-2026-884
                    </p>
                  </div>
                  <div className="flex items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-lg hover:bg-light-surface-container-low"
                    >
                      <span className="material-symbols-outlined text-[18px]">print</span>
                      <span className="hidden sm:inline">Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(active)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95"
                    >
                      <span className="material-symbols-outlined text-[18px]">download</span>
                      <span>Download Prescription</span>
                    </button>
                  </div>
                </div>

                {/* Doctor & Patient Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded bg-light-surface border border-light-outline-variant">
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      Prescribing Doctor
                    </span>
                    <p className="font-title text-title-md text-light-on-surface">
                      {active.doctorName} ({active.doctorQualifications})
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {active.doctorSpecialization} · {active.doctorRegCode}
                    </p>
                  </div>
                  <div>
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      Patient Details
                    </span>
                    <p className="font-title text-title-md text-light-on-surface">
                      {active.patientName}
                      {active.patientAge || user?.age ? ` · ${active.patientAge || user?.age} yrs` : ''}
                      {active.patientGender || user?.gender
                        ? `, ${active.patientGender || user?.gender}`
                        : ''}
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                      Date: {formatShortDate(active.consultationDate)} · ID: {active.appointmentId}
                    </p>
                  </div>
                </div>

                {/* Diagnosis */}
                <div>
                  <h2 className="font-title text-title-md text-light-on-surface mb-1">Diagnosis</h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {active.diagnosis}
                  </p>
                </div>

                {/* Medicines Table */}
                <div className="border border-light-outline-variant rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[500px]">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                          Medicine
                        </th>
                        <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                          Dosage
                        </th>
                        <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                          Frequency
                        </th>
                        <th className="px-4 py-3 font-label text-label-sm text-light-on-surface-variant">
                          Duration
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant font-body text-body-md">
                      {active.medicines.map((m, idx) => (
                        <tr key={`${m.name}-${idx}`}>
                          <td className="px-4 py-3 font-title text-title-md text-light-on-surface">
                            {m.name}
                          </td>
                          <td className="px-4 py-3">{m.dosage}</td>
                          <td className="px-4 py-3">{m.frequency}</td>
                          <td className="px-4 py-3 tabular-nums">{m.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pharmacy & Lab Status */}
                <div className="flex flex-wrap items-center gap-4 text-body-md">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-light-surface border border-light-outline-variant">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Pharmacy Status:
                    </span>
                    <span
                      className={`font-label text-label-sm ${
                        active.pharmacyStatus === 'COLLECTED' ? 'text-success' : 'text-warning'
                      }`}
                    >
                      {active.pharmacyStatus}
                    </span>
                  </div>
                  {activeLabs.map((lab) => (
                    <div
                      key={lab.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-light-surface border border-light-outline-variant"
                    >
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        Lab ({lab.testName}):
                      </span>
                      <span
                        className={`font-label text-label-sm ${
                          lab.status === 'COMPLETED' ? 'text-success' : 'text-warning'
                        }`}
                      >
                        {lab.status}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Instructions & Follow-up */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded bg-light-surface border border-light-outline-variant">
                    <h3 className="font-title text-title-md text-light-on-surface mb-1">
                      Doctor Instructions
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {active.instructions}
                    </p>
                  </div>
                  <div className="p-4 rounded bg-light-secondary-container text-light-on-secondary-container">
                    <h3 className="font-title text-title-md mb-1">Follow-up Date</h3>
                    <p className="font-body text-body-md tabular-nums">
                      {active.followUpDate
                        ? formatShortDate(active.followUpDate)
                        : 'No follow-up required'}
                    </p>
                  </div>
                </div>
              </article>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
