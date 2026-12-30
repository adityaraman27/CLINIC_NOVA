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

export interface User {
  id: string;
  patientCode?: string;
  name: string;
  email: string;
  role: UserRole;
  mobile: string;
  age?: number;
  gender?: 'Female' | 'Male' | 'Other';
  shift?: string;
  title?: string;
  allergies?: string;
  avatarUrl?: string;
  isActive: boolean;
  createdAt: string;
}

export interface Doctor {
  id: string;
  userId: string;
  name: string;
  email: string;
  qualifications: string;
  registrationCode: string;
  specialization: string;
  experience: number;
  roomNumber: string;
  tokenPrefix: string;
  profileImage: string;
  consultationFee: number;
  availability: 'AVAILABLE_TODAY' | 'AFTERNOON_ONLY' | 'ON_LEAVE';
  workingHours: string;
  slots: string[];
  bookedSlots?: string[];
  activeQueueCount?: number;
  averageConsultationDuration: number;
  avgDurationMinutes?: number;
  currentDelayMinutes: number;
  delayReason?: string;
  isActive: boolean;
}

export interface ClinicSettings {
  id: string;
  name: string;
  tagline: string;
  address: string;
  registrationNumber: string;
  contactNumber: string;
  email: string;
  workingHours: string;
  appointmentDuration: number;
  defaultConsultationDuration: number;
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
}

export interface Appointment {
  id: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  appointmentDate: string;
  appointmentTime: string;
  bookingType: 'ONLINE' | 'WALK_IN';
  reasonForVisit: string;
  symptoms: string;
  additionalNotes: string;
  tokenNumber: string;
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

export interface QueueEntry {
  id: string;
  appointmentRecordId: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  roomNumber: string;
  queueDate: string;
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

export interface WaitPredictionBreakdown {
  estimatedMinutes: number;
  patientsAhead: number;
  remainingCurrentConsultationMinutes: number;
  averageDurationMinutes: number;
  delayBufferMinutes: number;
  formulaText: string;
  recommendedArrivalTime: string;
}

export interface MedicineItem {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
}

export interface Prescription {
  id: string;
  prescriptionCode: string;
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
  pharmacyStatus: 'PENDING' | 'COLLECTED';
  followUpDate?: string;
  isDraft?: boolean;
  createdAt: string;
}

export interface MedicalHistoryItem {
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

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  rating: number;
  waitingExperience: string;
  doctorExperience: number;
  staffExperience: number;
  comments: string;
  createdAt: string;
}

export interface WaitingListItem {
  id: string;
  patientId?: string;
  patientName: string;
  mobile: string;
  doctorId: string;
  doctorName: string;
  preferredWindow: string;
  reason: string;
  status: 'WAITING' | 'ASSIGNED' | 'CANCELLED';
  assignedAppointmentId?: string;
  createdAt: string;
}

export interface LabTestItem {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  appointmentRecordId: string;
  appointmentId: string;
  testName: string;
  status: 'PENDING' | 'COMPLETED';
  notes?: string;
  createdAt: string;
  completedAt?: string;
}

export interface FollowUpItem {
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

export interface AuditLogItem {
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

export const STITCH_HERO_IMAGE =
  'https://lh3.googleusercontent.com/aida/ALJJyrAZVclRjHrdWqFnEAlElm4jk0iynxltfL2hPEUwwKKqNydFPHRAKGSc8rIWTdf8ST2yMOmCjUdlUv6qKsT952HT974ucf9aaYRH3rToGv6OnQUPe1vrj2D2_C1vhichmfGW2XeBgP5NMr72BN7kUUmmajlVyBkeDdEES_2Kl866TFY1fnGIZhxZ2iKHAj8PtlRkNLQ8lcAWCCOFBHhTyhU2434q4eKAJEJFT85acdsePhEJyt4mBZz1mubA';
