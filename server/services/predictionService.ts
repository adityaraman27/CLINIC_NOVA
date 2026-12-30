import { ClinicDatabase, DoctorRecord, PriorityLevel, QueueRecord } from '../types.ts';

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  URGENT: 3,
  SENIOR_CITIZEN: 2,
  NORMAL: 1,
};

export interface WaitPredictionBreakdown {
  estimatedMinutes: number;
  patientsAhead: number;
  remainingCurrentConsultationMinutes: number;
  averageDurationMinutes: number;
  delayBufferMinutes: number;
  formulaText: string;
  recommendedArrivalTime: string;
}

/**
 * Rule-based waiting-time prediction engine (modular so an ML model can replace it later).
 * Estimated Wait = Remaining Current Consultation Time + Sum(Eligible Patients Ahead × Doctor Avg) + Delay Buffer
 */
export function sortActiveQueueEntries(entries: QueueRecord[]): QueueRecord[] {
  return [...entries].sort((a, b) => {
    // Active checked-in / waiting patients ahead of merely booked patients
    const statusWeight = (s: QueueRecord['status']) => {
      if (s === 'CHECKED_IN' || s === 'WAITING') return 2;
      if (s === 'BOOKED') return 1;
      return 0;
    };
    const swDiff = statusWeight(b.status) - statusWeight(a.status);
    if (swDiff !== 0) return swDiff;

    const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (pDiff !== 0) return pDiff;

    const aTime = new Date(a.checkInTime || a.updatedAt).getTime();
    const bTime = new Date(b.checkInTime || b.updatedAt).getTime();
    if (aTime !== bTime) return aTime - bTime;
    return a.tokenNumber.localeCompare(b.tokenNumber);
  });
}

export function getDoctorAverageDuration(db: ClinicDatabase, doctor: DoctorRecord): number {
  if (db.clinic.queueSettings.predictionRule === 'fixed_baseline') {
    return db.clinic.defaultConsultationDuration || 10;
  }

  const completed = db.queue.filter(
    (q) =>
      q.doctorId === doctor.id &&
      q.status === 'COMPLETED' &&
      typeof q.actualDurationMinutes === 'number' &&
      q.actualDurationMinutes > 0 &&
      q.actualDurationMinutes < 90
  );

  if (completed.length >= 2) {
    const sum = completed.reduce((acc, q) => acc + (q.actualDurationMinutes || 0), 0);
    return Math.round(sum / completed.length);
  }

  return doctor.averageConsultationDuration || db.clinic.defaultConsultationDuration || 10;
}

export function getRemainingCurrentConsultationMinutes(
  activeEntry: QueueRecord | undefined,
  avgDuration: number
): number {
  if (!activeEntry || !activeEntry.consultationStartTime) return 0;
  const elapsedMs = Date.now() - new Date(activeEntry.consultationStartTime).getTime();
  const elapsedMin = Math.max(0, Math.floor(elapsedMs / 60_000));
  return Math.max(1, avgDuration - elapsedMin);
}

export function formatArrivalTime(minutesFromNow: number): string {
  const target = new Date(Date.now() + Math.max(0, minutesFromNow - 5) * 60_000);
  return target.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function recalculateDoctorQueue(db: ClinicDatabase, doctorId: string, queueDate: string): QueueRecord[] {
  const doctor = db.doctors.find((d) => d.id === doctorId);
  if (!doctor) return [];

  const avgDuration = getDoctorAverageDuration(db, doctor);
  const allForDay = db.queue.filter((q) => q.doctorId === doctorId && q.queueDate === queueDate);

  const inConsultation = allForDay.find((q) => q.status === 'IN_CONSULTATION');
  const remainingCurrent = getRemainingCurrentConsultationMinutes(inConsultation, avgDuration);
  const delayBuffer = Math.max(0, doctor.currentDelayMinutes || 0);

  const waiting = sortActiveQueueEntries(
    allForDay.filter((q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED')
  );

  waiting.forEach((entry, index) => {
    entry.queuePosition = index + 1;
    // Rounded to nearest minute, minimum 2 min if someone is in front or consulting
    const rawWait = remainingCurrent + index * avgDuration + (index === 0 && !inConsultation ? 0 : Math.min(delayBuffer, 15));
    entry.estimatedWaitMinutes = Math.max(0, Math.round(rawWait));
    entry.updatedAt = new Date().toISOString();
  });

  if (inConsultation) {
    inConsultation.queuePosition = 0;
    inConsultation.estimatedWaitMinutes = 0;
  }

  for (const entry of allForDay) {
    if (entry.status === 'COMPLETED' || entry.status === 'CANCELLED' || entry.status === 'MISSED') {
      entry.queuePosition = 0;
      entry.estimatedWaitMinutes = 0;
    }
  }

  return allForDay;
}

export function getPredictionBreakdown(
  db: ClinicDatabase,
  queueEntry: QueueRecord
): WaitPredictionBreakdown {
  const doctor = db.doctors.find((d) => d.id === queueEntry.doctorId);
  const avgDuration = doctor ? getDoctorAverageDuration(db, doctor) : db.clinic.defaultConsultationDuration;
  const allForDay = db.queue.filter(
    (q) => q.doctorId === queueEntry.doctorId && q.queueDate === queueEntry.queueDate
  );
  const inConsultation = allForDay.find((q) => q.status === 'IN_CONSULTATION');
  const remainingCurrent = getRemainingCurrentConsultationMinutes(inConsultation, avgDuration);
  const patientsAhead = Math.max(0, queueEntry.queuePosition - 1 + (inConsultation && queueEntry.id !== inConsultation.id ? 1 : 0));
  const delayBuffer = Math.min(doctor?.currentDelayMinutes || 0, 15);
  const estimatedMinutes = queueEntry.status === 'IN_CONSULTATION' ? 0 : queueEntry.estimatedWaitMinutes;

  return {
    estimatedMinutes,
    patientsAhead,
    remainingCurrentConsultationMinutes: remainingCurrent,
    averageDurationMinutes: avgDuration,
    delayBufferMinutes: delayBuffer,
    formulaText: `${patientsAhead} ahead × ~${avgDuration} min pace${
      delayBuffer > 0 ? ` + ${delayBuffer} min doctor delay buffer` : ''
    } = ~${estimatedMinutes} minutes (approximate)`,
    recommendedArrivalTime: formatArrivalTime(estimatedMinutes),
  };
}
