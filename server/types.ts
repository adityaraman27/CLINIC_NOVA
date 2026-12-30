export type UserRole = 'PATIENT' | 'DOCTOR' | 'RECEPTIONIST' | 'ADMIN';

export type QueueStatus =
  | 'BOOKED'
  | 'CHECKED_IN'
  | 'WAITING'
  | 'IN_CONSULTATION'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'MISSED';

export type PriorityLevel = 'NORMAL' | 'SENIOR_CITIZEN' | 'URGENT';

export type LabTestStatus = 'PENDING' | 'COMPLETED';
export type PharmacyStatus = 'PENDING' | 'COLLECTED';

export interface ClinicRecord {
  id: string;
  name: string;
  tagline: string;
  address: string;
  registrationNumber: string;
  contactNumber: string;
  email: string;
  workingHours: string;
  appointmentDuration: number; // minutes
  defaultConsultationDuration: number; // minutes
  languageSettings: {
    defaultLanguage: 'en' | 'hi' | 'bilingual';
    displayMode: 'bilingual' | 'en';
  };
  queueSettings: {
    predictionRule: 'rolling_avg_priority' | 'fixed_baseline';
    seniorPriorityWeight: number;
    urgentPriorityWeight: number;
    autoNotifyAheadThreshold: number;
  };
  updatedAt: string;
}

export interface UserRecord {
  id: string;
  patientCode?: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  mobile: string;
  age?: number;
  gender?: 'Female' | 'Male' | 'Other';
  shift?: string;
  title?: string;
  allergies?: string;
  avatarUrl?: string;
  isActive: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface DoctorRecord {
  id: string;
  userId: string;
  name: string;
  email: string;
  qualifications: string;
  registrationCode: string;
  specialization: string;
  experience: number;
  roomNumber: string;
  tokenPrefix: string; // e.g. A, P, C
  profileImage: string;
  consultationFee: number;
  availability: 'AVAILABLE_TODAY' | 'AFTERNOON_ONLY' | 'ON_LEAVE';
  workingHours: string;
  slots: string[];
  averageConsultationDuration: number; // minutes
  currentDelayMinutes: number;
  delayReason?: string;
  isActive: boolean;
  createdAt: string;
}

export interface AppointmentRecord {
  id: string;
  appointmentId: string; // e.g. CN-2026-00125
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // e.g. "10:30 AM"
  bookingType: 'ONLINE' | 'WALK_IN';
  reasonForVisit: string;
  symptoms: string;
  additionalNotes: string;
  tokenNumber: string; // e.g. A025, W004
  status: QueueStatus;
  priority: PriorityLevel;
  vitals?: {
    temp?: string;
    bp?: string;
    spo2?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface QueueRecord {
  id: string;
  appointmentRecordId: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  roomNumber: string;
  queueDate: string; // YYYY-MM-DD
  tokenNumber: string;
  bookingType: 'ONLINE' | 'WALK_IN';
  queuePosition: number;
  priority: PriorityLevel;
  priorityReason?: string;
  checkInTime?: string;
  consultationStartTime?: string;
  consultationEndTime?: string;
  actualDurationMinutes?: number;
  estimatedWaitMinutes: number;
  status: QueueStatus;
  updatedAt: string;
}

export interface MedicineItem {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface PrescriptionRecord {
  id: string;
  prescriptionCode: string; // RX-2026-114
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  doctorId: string;
  doctorName: string;
  doctorQualifications: string;
  doctorSpecialization: string;
  doctorRegCode: string;
  appointmentRecordId: string;
  appointmentId: string;
  consultationDate: string;
  diagnosis: string;
  symptoms: string;
  doctorNotes: string;
  medicines: MedicineItem[];
  instructions: string;
  laboratoryRecommendations: string;
  pharmacyStatus: PharmacyStatus;
  followUpDate?: string;
  isDraft?: boolean;
  createdAt: string;
}

export interface MedicalHistoryRecord {
  id: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialization: string;
  appointmentRecordId: string;
  appointmentId: string;
  consultationDate: string;
  title: string;
  diagnosis: string;
  prescriptionId?: string;
  prescriptionCode?: string;
  laboratoryRecommendations?: string;
  notes: string;
  vitals?: {
    temp?: string;
    bp?: string;
    spo2?: string;
  };
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  type:
    | 'BOOKING'
    | 'CHECK_IN'
    | 'QUEUE'
    | 'DELAY'
    | 'CONSULTATION'
    | 'PRESCRIPTION'
    | 'FOLLOW_UP'
    | 'WAITING_LIST';
  read: boolean;
  createdAt: string;
}

export interface FeedbackRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  appointmentRecordId?: string;
  rating: number;
  waitingExperience: string;
  doctorExperience: number;
  staffExperience: number;
  comments: string;
  createdAt: string;
}

export interface WaitingListRecord {
  id: string;
  patientId?: string;
  patientName: string;
  mobile: string;
  doctorId: string;
  doctorName: string;
  preferredWindow: string; // Morning / Afternoon
  reason: string;
  status: 'WAITING' | 'ASSIGNED' | 'CANCELLED';
  assignedAppointmentId?: string;
  createdAt: string;
}

export interface LaboratoryTestRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  appointmentRecordId: string;
  appointmentId: string;
  testName: string;
  status: LabTestStatus;
  notes?: string;
  createdAt: string;
  completedAt?: string;
}

export interface FollowUpRecord {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  appointmentRecordId: string;
  followUpDate: string;
  reason: string;
  status: 'SCHEDULED' | 'COMPLETED';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface HistoricalVisitPoint {
  day: string;
  visits: number;
  completed: number;
  avgWait: number;
}

export interface ClinicDatabase {
  clinic: ClinicRecord;
  users: UserRecord[];
  doctors: DoctorRecord[];
  appointments: AppointmentRecord[];
  queue: QueueRecord[];
  prescriptions: PrescriptionRecord[];
  medicalHistory: MedicalHistoryRecord[];
  notifications: NotificationRecord[];
  feedback: FeedbackRecord[];
  waitingList: WaitingListRecord[];
  labTests: LaboratoryTestRecord[];
  followUps: FollowUpRecord[];
  auditLogs: AuditLogRecord[];
  counters: {
    appointmentSeq: number;
    prescriptionSeq: number;
    patientSeq: number;
    tokens: Record<string, number>; // key: `${doctorId}:${date}:${prefix}`
  };
  weeklyMetrics: HistoricalVisitPoint[];
}
