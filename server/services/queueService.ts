import crypto from 'crypto';
import {
  ClinicDatabase,
  NotificationRecord,
  PriorityLevel,
  QueueRecord,
  QueueStatus,
  UserRecord,
} from '../types.ts';
import { recalculateDoctorQueue } from './predictionService.ts';

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function generateAppointmentId(db: ClinicDatabase): string {
  db.counters.appointmentSeq += 1;
  const year = new Date().getFullYear();
  return `CN-${year}-${String(db.counters.appointmentSeq).padStart(5, '0')}`;
}

export function generatePrescriptionCode(db: ClinicDatabase): string {
  db.counters.prescriptionSeq += 1;
  const year = new Date().getFullYear();
  return `RX-${year}-${String(db.counters.prescriptionSeq).padStart(3, '0')}`;
}

export function generatePatientCode(db: ClinicDatabase): string {
  db.counters.patientSeq += 1;
  return `CN-P-${db.counters.patientSeq}`;
}

export function generateSequentialToken(
  db: ClinicDatabase,
  doctorId: string,
  date: string,
  prefix: string
): string {
  const key = `${doctorId}:${date}:${prefix}`;
  const current = db.counters.tokens[key] || 0;
  let nextNum = current + 1;
  let candidate = `${prefix}${String(nextNum).padStart(3, '0')}`;

  // Guarantee zero duplicates even if seeded tokens exist beyond counter
  const existing = new Set(
    db.appointments
      .filter((a) => a.doctorId === doctorId && a.appointmentDate === date)
      .map((a) => a.tokenNumber)
  );
  while (existing.has(candidate)) {
    nextNum += 1;
    candidate = `${prefix}${String(nextNum).padStart(3, '0')}`;
  }

  db.counters.tokens[key] = nextNum;
  return candidate;
}

export function peekNextWalkInToken(db: ClinicDatabase, doctorId: string, date: string): string {
  const key = `${doctorId}:${date}:W`;
  let nextNum = (db.counters.tokens[key] || 0) + 1;
  const existing = new Set(
    db.appointments
      .filter((a) => a.doctorId === doctorId && a.appointmentDate === date)
      .map((a) => a.tokenNumber)
  );
  let candidate = `W${String(nextNum).padStart(3, '0')}`;
  while (existing.has(candidate)) {
    nextNum += 1;
    candidate = `W${String(nextNum).padStart(3, '0')}`;
  }
  return candidate;
}

const VALID_TRANSITIONS: Record<QueueStatus, QueueStatus[]> = {
  BOOKED: ['CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'CANCELLED', 'MISSED'],
  CHECKED_IN: ['WAITING', 'IN_CONSULTATION', 'CANCELLED', 'MISSED'],
  WAITING: ['CHECKED_IN', 'IN_CONSULTATION', 'CANCELLED', 'MISSED'],
  IN_CONSULTATION: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  MISSED: ['CHECKED_IN', 'WAITING', 'CANCELLED'],
};

export function isValidStatusTransition(from: QueueStatus, to: QueueStatus): boolean {
  if (from === to) return true;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function addNotification(
  db: ClinicDatabase,
  userId: string,
  title: string,
  message: string,
  type: NotificationRecord['type']
): NotificationRecord {
  const notif: NotificationRecord = {
    id: makeId('notif'),
    userId,
    title,
    message,
    type,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  return notif;
}

export function addAuditLog(
  db: ClinicDatabase,
  actor: Pick<UserRecord, 'id' | 'name' | 'role'>,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  db.auditLogs.unshift({
    id: makeId('aud'),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  });
}

export function syncAppointmentAndQueueStatus(
  db: ClinicDatabase,
  queueEntry: QueueRecord,
  newStatus: QueueStatus,
  actor: Pick<UserRecord, 'id' | 'name' | 'role'>,
  options?: { priority?: PriorityLevel; priorityReason?: string }
): { updatedQueue: QueueRecord[]; notifications: NotificationRecord[] } {
  const notifications: NotificationRecord[] = [];
  const appointment = db.appointments.find((a) => a.id === queueEntry.appointmentRecordId);
  const doctor = db.doctors.find((d) => d.id === queueEntry.doctorId);

  if (!isValidStatusTransition(queueEntry.status, newStatus)) {
    throw new Error(`Invalid status transition from ${queueEntry.status} to ${newStatus}.`);
  }

  // Prevent multiple simultaneous consultations for the same doctor
  if (newStatus === 'IN_CONSULTATION') {
    const active = db.queue.find(
      (q) =>
        q.doctorId === queueEntry.doctorId &&
        q.queueDate === queueEntry.queueDate &&
        q.status === 'IN_CONSULTATION' &&
        q.id !== queueEntry.id
    );
    if (active) {
      throw new Error(
        `${doctor?.name || 'This doctor'} already has Token ${active.tokenNumber} in consultation. Please complete it first.`
      );
    }
  }

  const nowIso = new Date().toISOString();
  queueEntry.status = newStatus;
  queueEntry.updatedAt = nowIso;

  if (newStatus === 'CHECKED_IN' || newStatus === 'WAITING') {
    if (!queueEntry.checkInTime) {
      queueEntry.checkInTime = nowIso;
    }
  } else if (newStatus === 'IN_CONSULTATION') {
    if (!queueEntry.checkInTime) queueEntry.checkInTime = nowIso;
    if (!queueEntry.consultationStartTime) queueEntry.consultationStartTime = nowIso;
  } else if (newStatus === 'COMPLETED') {
    queueEntry.consultationEndTime = nowIso;
    if (queueEntry.consultationStartTime) {
      const elapsedMin = Math.max(
        1,
        Math.round((Date.now() - new Date(queueEntry.consultationStartTime).getTime()) / 60_000)
      );
      queueEntry.actualDurationMinutes = elapsedMin;
    } else {
      queueEntry.actualDurationMinutes = doctor?.averageConsultationDuration || db.clinic.defaultConsultationDuration;
    }
  }

  if (options?.priority) {
    queueEntry.priority = options.priority;
    queueEntry.priorityReason = options.priorityReason;
  }

  if (appointment) {
    appointment.status = newStatus;
    appointment.updatedAt = nowIso;
    if (options?.priority) {
      appointment.priority = options.priority;
    }
  }

  const updatedQueue = recalculateDoctorQueue(db, queueEntry.doctorId, queueEntry.queueDate);

  // Notifications
  if (newStatus === 'CHECKED_IN') {
    notifications.push(
      addNotification(
        db,
        queueEntry.patientId,
        'Checked In at Reception',
        `${actor.name} checked you in for Token ${queueEntry.tokenNumber} (${queueEntry.doctorName}, Room ${queueEntry.roomNumber}).`,
        'CHECK_IN'
      )
    );
    if (doctor) {
      notifications.push(
        addNotification(
          db,
          doctor.userId,
          'Patient Checked In',
          `${queueEntry.patientName} (Token ${queueEntry.tokenNumber}) is waiting for Room ${doctor.roomNumber}.`,
          'QUEUE'
        )
      );
    }
  } else if (newStatus === 'IN_CONSULTATION') {
    notifications.push(
      addNotification(
        db,
        queueEntry.patientId,
        `Your Turn — Token ${queueEntry.tokenNumber}`,
        `Please proceed to Room ${queueEntry.roomNumber} to meet ${queueEntry.doctorName}.`,
        'CONSULTATION'
      )
    );
  } else if (newStatus === 'COMPLETED') {
    notifications.push(
      addNotification(
        db,
        queueEntry.patientId,
        'Consultation Completed',
        `Thank you for visiting ${queueEntry.doctorName}. Your visit summary is now available in your portal.`,
        'CONSULTATION'
      )
    );
    // Notify next eligible patient
    const nextUp = updatedQueue.find(
      (q) => q.status === 'CHECKED_IN' || q.status === 'WAITING'
    );
    if (nextUp) {
      notifications.push(
        addNotification(
          db,
          nextUp.patientId,
          `You Are Next — Token ${nextUp.tokenNumber}`,
          `${queueEntry.doctorName} finished the previous consultation. Please stay near Room ${nextUp.roomNumber}.`,
          'QUEUE'
        )
      );
    }
  } else if (newStatus === 'CANCELLED') {
    notifications.push(
      addNotification(
        db,
        queueEntry.patientId,
        `Appointment Cancelled (${queueEntry.tokenNumber})`,
        `Your appointment ${queueEntry.appointmentId} with ${queueEntry.doctorName} has been cancelled.`,
        'QUEUE'
      )
    );
  }

  addAuditLog(
    db,
    actor,
    `QUEUE_STATUS_${newStatus}`,
    'Queue',
    queueEntry.id,
    `Token ${queueEntry.tokenNumber} (${queueEntry.patientName}) transitioned to ${newStatus}.`
  );

  return { updatedQueue, notifications };
}
