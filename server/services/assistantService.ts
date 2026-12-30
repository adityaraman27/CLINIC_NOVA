import { ClinicDatabase } from '../types.ts';

export interface AssistantReply {
  answer: string;
  suggestions: string[];
  actionRoute?: string;
  actionLabel?: string;
}

/**
 * Local rule-based ClinicNova Assistant — zero paid AI APIs required.
 */
export function generateAssistantReply(db: ClinicDatabase, rawMessage: string): AssistantReply {
  const msg = rawMessage.toLowerCase().trim();
  const clinic = db.clinic;
  const activeDoctors = db.doctors.filter((d) => d.isActive);

  if (msg.includes('hour') || msg.includes('open') || msg.includes('timing') || msg.includes('time')) {
    return {
      answer: `${clinic.name} is open ${clinic.workingHours}. Address: ${clinic.address}. Contact: ${clinic.contactNumber}.`,
      suggestions: ['How to book an appointment?', 'Find a doctor', 'Check live queue'],
    };
  }

  if (msg.includes('book') || msg.includes('appointment') || msg.includes('slot')) {
    return {
      answer:
        'To book an appointment: 1) Sign in or create a patient account. 2) Open "Find a Doctor" and filter by specialty. 3) Pick a date & time slot and confirm. A sequential Token Number and Appointment ID are generated immediately with no online payment required.',
      suggestions: ['Find a doctor', 'Clinic working hours', 'Check token status'],
      actionRoute: '/patient/doctors',
      actionLabel: 'Find a Doctor',
    };
  }

  if (msg.includes('doctor') || msg.includes('specialist') || msg.includes('fee')) {
    const list = activeDoctors
      .map((d) => `${d.name} (${d.specialization}, Room ${d.roomNumber}, ₹${d.consultationFee})`)
      .join(' · ');
    return {
      answer: `Available specialists at ${clinic.name}: ${list}.`,
      suggestions: ['How to book an appointment?', 'Check waiting time', 'Clinic working hours'],
      actionRoute: '/patient/doctors',
      actionLabel: 'Browse Doctors',
    };
  }

  if (msg.includes('token') || msg.includes('queue') || msg.includes('wait') || msg.includes('delay')) {
    const statusLines = activeDoctors.map((d) => {
      const serving = db.queue.find((q) => q.doctorId === d.id && q.status === 'IN_CONSULTATION');
      const waitingCount = db.queue.filter(
        (q) => q.doctorId === d.id && (q.status === 'CHECKED_IN' || q.status === 'WAITING')
      ).length;
      const delayText = d.currentDelayMinutes > 0 ? `, +${d.currentDelayMinutes}m delay` : '';
      return `${d.name} (Room ${d.roomNumber}): Serving ${serving?.tokenNumber || 'None'}, ${waitingCount} waiting${delayText}`;
    });
    return {
      answer: `Live queue snapshot — ${statusLines.join(' | ')}. Waiting times are rule-based estimates based on doctor pace and queue depth.`,
      suggestions: ['Open Live Queue', 'Clinic working hours', 'How to check in?'],
      actionRoute: '/patient/queue',
      actionLabel: 'Track Live Queue',
    };
  }

  if (msg.includes('check in') || msg.includes('check-in') || msg.includes('walk-in') || msg.includes('walkin')) {
    return {
      answer:
        'Check-in at ClinicNova is manual — simply share your Token Number or Appointment ID with the reception desk (no QR code needed). Walk-in patients can also be registered immediately at the front desk.',
      suggestions: ['Check live queue', 'Find a doctor', 'How to download prescription?'],
    };
  }

  if (msg.includes('prescription') || msg.includes('rx') || msg.includes('record') || msg.includes('history')) {
    return {
      answer:
        'You can view and download all digital prescriptions and chronological consultation history inside the Patient Portal under "Prescriptions".',
      suggestions: ['Find a doctor', 'Check live queue', 'Clinic working hours'],
      actionRoute: '/patient/prescriptions',
      actionLabel: 'View Prescriptions',
    };
  }

  return {
    answer: `I can help you navigate ${clinic.name}. Ask me about booking appointments, available doctors & fees, live queue status, estimated waiting times, manual check-in, prescriptions, or clinic working hours.`,
    suggestions: [
      'How to book an appointment?',
      'Find a doctor',
      'Check live queue & wait time',
      'Clinic working hours',
    ],
  };
}
