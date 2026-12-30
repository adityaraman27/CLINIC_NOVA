import mongoose, { Schema } from 'mongoose';

const ClinicSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    tagline: String,
    address: String,
    registrationNumber: String,
    contactNumber: String,
    email: String,
    workingHours: String,
    appointmentDuration: Number,
    defaultConsultationDuration: Number,
    languageSettings: {
      defaultLanguage: { type: String, enum: ['en', 'hi', 'bilingual'], default: 'bilingual' },
      displayMode: { type: String, enum: ['bilingual', 'en'], default: 'bilingual' },
    },
    queueSettings: {
      predictionRule: {
        type: String,
        enum: ['rolling_avg_priority', 'fixed_baseline'],
        default: 'rolling_avg_priority',
      },
      seniorPriorityWeight: { type: Number, default: 2 },
      urgentPriorityWeight: { type: Number, default: 3 },
      autoNotifyAheadThreshold: { type: Number, default: 3 },
    },
  },
  { timestamps: true }
);

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    patientCode: String,
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'],
      required: true,
      index: true,
    },
    mobile: String,
    age: Number,
    gender: { type: String, enum: ['Female', 'Male', 'Other'] },
    shift: String,
    title: String,
    allergies: String,
    avatarUrl: String,
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const DoctorSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    qualifications: String,
    registrationCode: String,
    specialization: { type: String, required: true, index: true },
    experience: Number,
    roomNumber: String,
    tokenPrefix: { type: String, required: true },
    profileImage: String,
    consultationFee: Number,
    availability: {
      type: String,
      enum: ['AVAILABLE_TODAY', 'AFTERNOON_ONLY', 'ON_LEAVE'],
      default: 'AVAILABLE_TODAY',
    },
    workingHours: String,
    slots: [String],
    averageConsultationDuration: { type: Number, default: 10 },
    currentDelayMinutes: { type: Number, default: 0 },
    delayReason: String,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const AppointmentSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    appointmentId: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: String,
    doctorId: { type: String, required: true, index: true },
    doctorName: String,
    appointmentDate: { type: String, required: true, index: true },
    appointmentTime: { type: String, required: true },
    bookingType: { type: String, enum: ['ONLINE', 'WALK_IN'], default: 'ONLINE' },
    reasonForVisit: String,
    symptoms: String,
    additionalNotes: String,
    tokenNumber: { type: String, required: true },
    status: {
      type: String,
      enum: ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'MISSED'],
      default: 'BOOKED',
      index: true,
    },
    priority: {
      type: String,
      enum: ['NORMAL', 'SENIOR_CITIZEN', 'URGENT'],
      default: 'NORMAL',
    },
    vitals: { temp: String, bp: String, spo2: String },
  },
  { timestamps: true }
);

AppointmentSchema.index({ doctorId: 1, appointmentDate: 1, tokenNumber: 1 }, { unique: true });

const QueueSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    appointmentRecordId: { type: String, required: true, index: true },
    appointmentId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    patientName: String,
    doctorId: { type: String, required: true, index: true },
    doctorName: String,
    roomNumber: String,
    queueDate: { type: String, required: true, index: true },
    tokenNumber: { type: String, required: true },
    bookingType: { type: String, enum: ['ONLINE', 'WALK_IN'], default: 'ONLINE' },
    queuePosition: { type: Number, required: true },
    priority: { type: String, enum: ['NORMAL', 'SENIOR_CITIZEN', 'URGENT'], default: 'NORMAL' },
    priorityReason: String,
    checkInTime: String,
    consultationStartTime: String,
    consultationEndTime: String,
    actualDurationMinutes: Number,
    estimatedWaitMinutes: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['BOOKED', 'CHECKED_IN', 'WAITING', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'MISSED'],
      default: 'BOOKED',
      index: true,
    },
  },
  { timestamps: true }
);

const PrescriptionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    prescriptionCode: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    patientName: String,
    patientAge: Number,
    patientGender: String,
    doctorId: { type: String, required: true, index: true },
    doctorName: String,
    doctorQualifications: String,
    doctorSpecialization: String,
    doctorRegCode: String,
    appointmentRecordId: { type: String, required: true, index: true },
    appointmentId: String,
    consultationDate: String,
    diagnosis: String,
    symptoms: String,
    doctorNotes: String,
    medicines: [
      {
        name: String,
        dosage: String,
        frequency: String,
        duration: String,
      },
    ],
    instructions: String,
    laboratoryRecommendations: String,
    pharmacyStatus: { type: String, enum: ['PENDING', 'COLLECTED'], default: 'PENDING' },
    followUpDate: String,
    isDraft: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const MedicalHistorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    doctorId: String,
    doctorName: String,
    doctorSpecialization: String,
    appointmentRecordId: String,
    appointmentId: String,
    consultationDate: String,
    title: String,
    diagnosis: String,
    prescriptionId: String,
    prescriptionCode: String,
    laboratoryRecommendations: String,
    notes: String,
    vitals: { temp: String, bp: String, spo2: String },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    title: String,
    message: String,
    type: String,
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const FeedbackSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    patientName: String,
    doctorId: { type: String, required: true, index: true },
    doctorName: String,
    appointmentRecordId: String,
    rating: Number,
    waitingExperience: String,
    doctorExperience: Number,
    staffExperience: Number,
    comments: String,
  },
  { timestamps: true }
);

const WaitingListSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    patientId: String,
    patientName: String,
    mobile: String,
    doctorId: { type: String, index: true },
    doctorName: String,
    preferredWindow: String,
    reason: String,
    status: { type: String, enum: ['WAITING', 'ASSIGNED', 'CANCELLED'], default: 'WAITING' },
    assignedAppointmentId: String,
  },
  { timestamps: true }
);

const LaboratoryTestSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    patientName: String,
    doctorId: String,
    doctorName: String,
    appointmentRecordId: String,
    appointmentId: String,
    testName: String,
    status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING' },
    notes: String,
    completedAt: String,
  },
  { timestamps: true }
);

const FollowUpSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    patientId: { type: String, required: true, index: true },
    patientName: String,
    doctorId: { type: String, index: true },
    doctorName: String,
    appointmentRecordId: String,
    followUpDate: String,
    reason: String,
    status: { type: String, enum: ['SCHEDULED', 'COMPLETED'], default: 'SCHEDULED' },
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    actorId: String,
    actorName: String,
    actorRole: String,
    action: String,
    entityType: String,
    entityId: String,
    details: String,
  },
  { timestamps: true }
);

const CounterSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, default: 0 },
});

const AppStateSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const ClinicModel = mongoose.models.Clinic || mongoose.model('Clinic', ClinicSchema);
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const DoctorModel = mongoose.models.Doctor || mongoose.model('Doctor', DoctorSchema);
export const AppointmentModel =
  mongoose.models.Appointment || mongoose.model('Appointment', AppointmentSchema);
export const QueueModel = mongoose.models.Queue || mongoose.model('Queue', QueueSchema);
export const PrescriptionModel =
  mongoose.models.Prescription || mongoose.model('Prescription', PrescriptionSchema);
export const MedicalHistoryModel =
  mongoose.models.MedicalHistory || mongoose.model('MedicalHistory', MedicalHistorySchema);
export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const FeedbackModel = mongoose.models.Feedback || mongoose.model('Feedback', FeedbackSchema);
export const WaitingListModel =
  mongoose.models.WaitingList || mongoose.model('WaitingList', WaitingListSchema);
export const LaboratoryTestModel =
  mongoose.models.LaboratoryTest || mongoose.model('LaboratoryTest', LaboratoryTestSchema);
export const FollowUpModel = mongoose.models.FollowUp || mongoose.model('FollowUp', FollowUpSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
export const CounterModel = mongoose.models.Counter || mongoose.model('Counter', CounterSchema);
export const AppStateModel = mongoose.models.AppState || mongoose.model('AppState', AppStateSchema);
