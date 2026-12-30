import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getDb, getStorageMode, resetDatabaseToSeed, withTransaction } from '../config/database.ts';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  requireAuth,
  requireRole,
  sanitizeString,
  setSessionCookie,
  signAuthToken,
  toSafeUser,
} from '../middleware/auth.ts';
import { generateAssistantReply } from '../services/assistantService.ts';
import {
  getDoctorAverageDuration,
  getPredictionBreakdown,
  recalculateDoctorQueue,
  sortActiveQueueEntries,
} from '../services/predictionService.ts';
import {
  addAuditLog,
  addNotification,
  generateAppointmentId,
  generatePatientCode,
  generatePrescriptionCode,
  generateSequentialToken,
  makeId,
  peekNextWalkInToken,
  syncAppointmentAndQueueStatus,
} from '../services/queueService.ts';
import { getTodayDateString } from '../services/seedData.ts';
import { emitClinicEvent } from '../socket.ts';
import { PriorityLevel, QueueStatus, UserRole } from '../types.ts';

export const apiRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' },
});

function broadcastQueueRefresh(doctorId: string, event = 'queueUpdated', extra?: Record<string, unknown>) {
  const payload = { doctorId, timestamp: new Date().toISOString(), ...extra };
  emitClinicEvent(event, payload, [`queue:${doctorId}`, 'role:staff', `doctor:${doctorId}`, 'display:public']);
}

function isValidPriority(val: unknown): val is PriorityLevel {
  return val === 'NORMAL' || val === 'SENIOR_CITIZEN' || val === 'URGENT';
}

function isValidStatus(val: unknown): val is QueueStatus {
  return (
    val === 'BOOKED' ||
    val === 'CHECKED_IN' ||
    val === 'WAITING' ||
    val === 'IN_CONSULTATION' ||
    val === 'COMPLETED' ||
    val === 'CANCELLED' ||
    val === 'MISSED'
  );
}

// ---------- PUBLIC CLINIC INFO & WAITING-ROOM DISPLAY ----------

apiRouter.get('/clinic/public', (_req, res) => {
  const db = getDb();
  res.json({
    clinic: db.clinic,
    storageMode: getStorageMode(),
    activeDoctorCount: db.doctors.filter((d) => d.isActive).length,
    doctors: db.doctors
      .filter((d) => d.isActive)
      .map((d) => ({
        id: d.id,
        name: d.name,
        specialization: d.specialization,
        experience: d.experience,
        roomNumber: d.roomNumber,
        consultationFee: d.consultationFee,
        availability: d.availability,
        workingHours: d.workingHours,
        profileImage: d.profileImage,
        qualifications: d.qualifications,
        slots: d.slots,
        currentDelayMinutes: d.currentDelayMinutes,
      })),
  });
});

// Public non-sensitive waiting-room TV feed (token numbers, rooms, first names/labels only)
apiRouter.get('/display/public', (_req, res) => {
  const db = getDb();
  const today = getTodayDateString();
  const activeDoctors = db.doctors.filter((d) => d.isActive);

  const rooms = activeDoctors.map((doc) => {
    const entries = db.queue.filter((q) => q.doctorId === doc.id && q.queueDate === today);
    const serving = entries.find((q) => q.status === 'IN_CONSULTATION') || null;
    const waiting = sortActiveQueueEntries(
      entries.filter((q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED')
    );

    return {
      doctorId: doc.id,
      doctorName: doc.name,
      specialization: doc.specialization,
      roomNumber: doc.roomNumber,
      currentDelayMinutes: doc.currentDelayMinutes,
      delayReason: doc.delayReason,
      nowServing: serving
        ? {
            tokenNumber: serving.tokenNumber,
            patientName: serving.patientName,
            priority: serving.priority,
          }
        : null,
      upNext: waiting.slice(0, 6).map((w) => ({
        tokenNumber: w.tokenNumber,
        patientName: w.patientName,
        priority: w.priority,
        bookingType: w.bookingType,
        estimatedWaitMinutes: w.estimatedWaitMinutes,
        status: w.status,
      })),
    };
  });

  res.json({
    clinicName: db.clinic.name,
    displayMode: db.clinic.languageSettings.displayMode,
    updatedAt: new Date().toISOString(),
    rooms,
  });
});

// Local rule-based ClinicNova Assistant (no paid AI API)
apiRouter.post('/assistant', (req, res) => {
  const message = sanitizeString(req.body?.message, 400);
  if (!message) {
    res.status(400).json({ error: 'Please enter a question.' });
    return;
  }
  const db = getDb();
  res.json(generateAssistantReply(db, message));
});

// ---------- AUTHENTICATION ----------

apiRouter.post('/auth/register', authLimiter, async (req, res) => {
  const name = sanitizeString(req.body?.name, 120);
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const mobile = sanitizeString(req.body?.mobile, 30);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : password;
  const ageNum = Number(req.body?.age);
  const genderRaw = sanitizeString(req.body?.gender, 20);
  const gender =
    genderRaw === 'Female' || genderRaw === 'Male' || genderRaw === 'Other' ? genderRaw : 'Other';

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Please provide your full name.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  try {
    const result = await withTransaction(async (db) => {
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        return { error: 'An account with this email already exists.' as const };
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = {
        id: makeId('usr-pat'),
        patientCode: generatePatientCode(db),
        name,
        email,
        passwordHash,
        role: 'PATIENT' as UserRole,
        mobile: mobile || '',
        age: Number.isFinite(ageNum) && ageNum > 0 && ageNum < 120 ? Math.round(ageNum) : undefined,
        gender: gender as 'Female' | 'Male' | 'Other',
        allergies: 'None recorded',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);

      addNotification(
        db,
        user.id,
        'Welcome to ClinicNova',
        `Your patient account (${user.patientCode}) is ready. Book your first appointment anytime.`,
        'BOOKING'
      );

      addAuditLog(db, user, 'PATIENT_REGISTERED', 'User', user.id, `New patient account created for ${email}`);
      return { user };
    });

    if ('error' in result) {
      res.status(409).json({ error: result.error });
      return;
    }

    const token = signAuthToken(result.user);
    setSessionCookie(res, token);
    res.status(201).json({ token, user: toSafeUser(result.user) });
  } catch (err) {
    console.error('[Register Error]', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

apiRouter.post('/auth/login', authLimiter, async (req, res) => {
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !user.isActive) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signAuthToken(user);
  setSessionCookie(res, token);
  const doctorProfile =
    user.role === 'DOCTOR' ? db.doctors.find((d) => d.userId === user.id) || null : null;

  res.json({ token, user: toSafeUser(user), doctorProfile });
});

// One-click exhibition/demo role access (mirrors Stitch Login___Demo_Role_Access.html)
apiRouter.post('/auth/demo-login', authLimiter, (req, res) => {
  const roleRaw = sanitizeString(req.body?.role, 20).toUpperCase();
  const emailByRole: Record<string, string> = {
    PATIENT: 'ananya.verma@example.in',
    RECEPTIONIST: 'reception@clinicnova.in',
    DOCTOR: 'dr.aarav@clinicnova.in',
    ADMIN: 'admin@clinicnova.in',
  };

  const targetEmail = emailByRole[roleRaw];
  if (!targetEmail) {
    res.status(400).json({ error: 'Invalid demo role requested.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === targetEmail && u.isActive && u.isDemo);
  if (!user) {
    res.status(404).json({ error: 'Demo account is unavailable.' });
    return;
  }

  const token = signAuthToken(user);
  setSessionCookie(res, token);
  const doctorProfile =
    user.role === 'DOCTOR' ? db.doctors.find((d) => d.userId === user.id) || null : null;

  res.json({ token, user: toSafeUser(user), doctorProfile });
});

apiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const doctorProfile =
    user.role === 'DOCTOR' ? db.doctors.find((d) => d.userId === user.id) || null : null;
  res.json({ user: toSafeUser(user), doctorProfile });
});

// ---------- DOCTORS ----------

apiRouter.get('/doctors', (req, res) => {
  const db = getDb();
  const search = sanitizeString(req.query.search, 120).toLowerCase();
  const specialization = sanitizeString(req.query.specialization, 80);
  const availability = sanitizeString(req.query.availability, 40);
  const feeFilter = sanitizeString(req.query.fee, 40);
  const includeInactive = req.query.includeInactive === 'true';
  const date = sanitizeString(req.query.date, 20) || getTodayDateString();

  let list = db.doctors.filter((d) => (includeInactive ? true : d.isActive));

  if (search) {
    list = list.filter(
      (d) =>
        d.name.toLowerCase().includes(search) ||
        d.specialization.toLowerCase().includes(search) ||
        d.qualifications.toLowerCase().includes(search)
    );
  }
  if (specialization && specialization !== 'All Specializations') {
    list = list.filter((d) => d.specialization === specialization);
  }
  if (availability === 'AVAILABLE_TODAY') {
    list = list.filter((d) => d.availability === 'AVAILABLE_TODAY');
  }
  if (feeFilter === 'UNDER_600') {
    list = list.filter((d) => d.consultationFee < 600);
  } else if (feeFilter === '600_1000') {
    list = list.filter((d) => d.consultationFee >= 600 && d.consultationFee <= 1000);
  }

  const enriched = list.map((d) => {
    const bookedSlots = new Set(
      db.appointments
        .filter(
          (a) =>
            a.doctorId === d.id &&
            a.appointmentDate === date &&
            a.status !== 'CANCELLED' &&
            a.status !== 'MISSED' &&
            a.bookingType === 'ONLINE'
        )
        .map((a) => a.appointmentTime)
    );
    const activeQueueCount = db.queue.filter(
      (q) =>
        q.doctorId === d.id &&
        q.queueDate === date &&
        (q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED')
    ).length;
    return {
      ...d,
      bookedSlots: Array.from(bookedSlots),
      activeQueueCount,
      avgDurationMinutes: getDoctorAverageDuration(db, d),
    };
  });

  res.json({ doctors: enriched });
});

apiRouter.get('/doctors/:id', (req, res) => {
  const db = getDb();
  const doctor = db.doctors.find((d) => d.id === req.params.id);
  if (!doctor) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  const date = sanitizeString(req.query.date, 20) || getTodayDateString();
  const bookedSlots = db.appointments
    .filter(
      (a) =>
        a.doctorId === doctor.id &&
        a.appointmentDate === date &&
        a.status !== 'CANCELLED' &&
        a.status !== 'MISSED' &&
        a.bookingType === 'ONLINE'
    )
    .map((a) => a.appointmentTime);

  res.json({ doctor: { ...doctor, bookedSlots } });
});

apiRouter.post('/doctors', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
  const name = sanitizeString(req.body?.name, 120);
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const specialization = sanitizeString(req.body?.specialization, 80);
  const roomNumber = sanitizeString(req.body?.roomNumber, 20);
  const qualifications = sanitizeString(req.body?.qualifications, 100) || 'MBBS, MD';
  const experience = Number(req.body?.experience) || 5;
  const consultationFee = Number(req.body?.consultationFee) || 500;
  const workingHours = sanitizeString(req.body?.workingHours, 100) || '09:30 AM – 05:30 PM';
  const tempPassword = typeof req.body?.password === 'string' && req.body.password.length >= 6
    ? req.body.password
    : 'Doctor@2026';

  if (!name || !email || !specialization || !roomNumber) {
    res.status(400).json({ error: 'Name, email, specialization, and room number are required.' });
    return;
  }

  const result = await withTransaction(async (db) => {
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return { error: 'A user with this email already exists.' as const };
    }
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const userId = makeId('usr-doc');
    const user = {
      id: userId,
      name,
      email,
      passwordHash,
      role: 'DOCTOR' as UserRole,
      mobile: sanitizeString(req.body?.mobile, 30) || '+91 98450 00000',
      title: `${specialization} · Room ${roomNumber}`,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);

    const tokenPrefix = specialization.charAt(0).toUpperCase() || 'D';
    const doctor = {
      id: makeId('doc'),
      userId,
      name,
      email,
      qualifications,
      registrationCode: `KMC-${Math.floor(40000 + Math.random() * 50000)}`,
      specialization,
      experience,
      roomNumber,
      tokenPrefix,
      profileImage: '',
      consultationFee,
      availability: 'AVAILABLE_TODAY' as const,
      workingHours,
      slots: ['09:30 AM', '10:15 AM', '11:00 AM', '11:45 AM', '04:00 PM', '04:45 PM'],
      averageConsultationDuration: db.clinic.defaultConsultationDuration || 10,
      currentDelayMinutes: 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.doctors.push(doctor);
    addAuditLog(db, req.user!, 'DOCTOR_ADDED', 'Doctor', doctor.id, `Added ${name} (${specialization})`);
    return { doctor };
  });

  if ('error' in result) {
    res.status(409).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

apiRouter.put('/doctors/:id', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
  const result = await withTransaction((db) => {
    const doc = db.doctors.find((d) => d.id === req.params.id);
    if (!doc) return null;
    if (typeof req.body?.name === 'string') doc.name = sanitizeString(req.body.name, 120);
    if (typeof req.body?.specialization === 'string')
      doc.specialization = sanitizeString(req.body.specialization, 80);
    if (typeof req.body?.roomNumber === 'string') doc.roomNumber = sanitizeString(req.body.roomNumber, 20);
    if (typeof req.body?.consultationFee === 'number' && req.body.consultationFee >= 0) {
      doc.consultationFee = req.body.consultationFee;
    }
    if (typeof req.body?.workingHours === 'string')
      doc.workingHours = sanitizeString(req.body.workingHours, 100);
    if (
      req.body?.availability === 'AVAILABLE_TODAY' ||
      req.body?.availability === 'AFTERNOON_ONLY' ||
      req.body?.availability === 'ON_LEAVE'
    ) {
      doc.availability = req.body.availability;
    }
    if (typeof req.body?.isActive === 'boolean') doc.isActive = req.body.isActive;
    addAuditLog(db, req.user!, 'DOCTOR_UPDATED', 'Doctor', doc.id, `Updated doctor profile for ${doc.name}`);
    return doc;
  });

  if (!result) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  res.json({ doctor: result });
});

apiRouter.delete('/doctors/:id', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
  const result = await withTransaction((db) => {
    const doc = db.doctors.find((d) => d.id === req.params.id);
    if (!doc) return null;
    doc.isActive = false;
    const usr = db.users.find((u) => u.id === doc.userId);
    if (usr) usr.isActive = false;
    addAuditLog(db, req.user!, 'DOCTOR_DEACTIVATED', 'Doctor', doc.id, `Deactivated ${doc.name}`);
    return doc;
  });
  if (!result) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  res.json({ ok: true, doctor: result });
});

// Doctor delay reporting (Doctor, Receptionist, Admin)
apiRouter.patch(
  '/doctors/:id/delay',
  requireAuth,
  requireRole('DOCTOR', 'RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const delayMinutes = Math.max(0, Math.min(180, Math.round(Number(req.body?.delayMinutes) || 0)));
    const reason = sanitizeString(req.body?.reason, 200);
    const today = getTodayDateString();

    const result = await withTransaction((db) => {
      const doc = db.doctors.find((d) => d.id === req.params.id);
      if (!doc) return null;
      if (req.user!.role === 'DOCTOR' && doc.userId !== req.user!.id) {
        return 'FORBIDDEN' as const;
      }
      doc.currentDelayMinutes = delayMinutes;
      doc.delayReason = delayMinutes > 0 ? reason || 'Extended consultation in progress' : undefined;

      const updatedQueue = recalculateDoctorQueue(db, doc.id, today);

      // Notify waiting patients if delay > 0
      if (delayMinutes > 0) {
        const waiting = updatedQueue.filter(
          (q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED'
        );
        const notified = new Set<string>();
        for (const q of waiting) {
          if (notified.has(q.patientId)) continue;
          notified.add(q.patientId);
          addNotification(
            db,
            q.patientId,
            `Doctor Delay Notice (+${delayMinutes} min)`,
            `${doc.name} is running approximately ${delayMinutes} minutes behind schedule. Estimated wait times have been updated.`,
            'DELAY'
          );
        }
      }

      addAuditLog(
        db,
        req.user!,
        'DELAY_RECORDED',
        'Doctor',
        doc.id,
        `Set delay to ${delayMinutes} min${reason ? `: ${reason}` : ''}`
      );
      return doc;
    });

    if (result === 'FORBIDDEN') {
      res.status(403).json({ error: 'Doctors may only update their own schedule delay.' });
      return;
    }
    if (!result) {
      res.status(404).json({ error: 'Doctor not found.' });
      return;
    }

    broadcastQueueRefresh(result.id, 'waitingTimeUpdated', { delayMinutes: result.currentDelayMinutes });
    res.json({ doctor: result });
  }
);

// ---------- APPOINTMENTS ----------

apiRouter.post('/appointments', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const doctorId = sanitizeString(req.body?.doctorId, 80);
  const appointmentDate = sanitizeString(req.body?.appointmentDate, 20) || getTodayDateString();
  const appointmentTime = sanitizeString(req.body?.appointmentTime, 30);
  const reasonForVisit = sanitizeString(req.body?.reasonForVisit, 240);
  const symptoms = sanitizeString(req.body?.symptoms, 300);
  const additionalNotes = sanitizeString(req.body?.additionalNotes, 400);
  const bookingType = req.body?.bookingType === 'WALK_IN' ? 'WALK_IN' : 'ONLINE';
  const priority: PriorityLevel = isValidPriority(req.body?.priority) ? req.body.priority : 'NORMAL';

  if (!doctorId) {
    res.status(400).json({ error: 'Please select a doctor.' });
    return;
  }
  if (bookingType === 'ONLINE' && !appointmentTime) {
    res.status(400).json({ error: 'Please select an appointment time slot.' });
    return;
  }

  try {
    const result = await withTransaction((db) => {
      const doctor = db.doctors.find((d) => d.id === doctorId && d.isActive);
      if (!doctor) return { error: 'Selected doctor is not available.', status: 404 as const };

      // Determine patient
      let patientId = user.id;
      let patientName = user.name;

      if (bookingType === 'WALK_IN' || user.role === 'RECEPTIONIST' || user.role === 'ADMIN') {
        if (typeof req.body?.patientId === 'string' && req.body.patientId) {
          const existingPatient = db.users.find((u) => u.id === req.body.patientId);
          if (existingPatient) {
            patientId = existingPatient.id;
            patientName = existingPatient.name;
          }
        } else if (typeof req.body?.walkInName === 'string' && req.body.walkInName.trim()) {
          patientName = sanitizeString(req.body.walkInName, 120);
          const walkInAge = Number(req.body?.walkInAge);
          const walkInMobile = sanitizeString(req.body?.walkInMobile, 30);
          const newPat = {
            id: makeId('usr-pat'),
            patientCode: generatePatientCode(db),
            name: patientName,
            email: `walkin.${Date.now()}.${Math.floor(Math.random() * 1000)}@clinicnova.local`,
            passwordHash: user.passwordHash,
            role: 'PATIENT' as UserRole,
            mobile: walkInMobile,
            age: Number.isFinite(walkInAge) && walkInAge > 0 ? Math.round(walkInAge) : undefined,
            gender: 'Other' as const,
            allergies: 'None recorded',
            isActive: true,
            createdAt: new Date().toISOString(),
          };
          db.users.push(newPat);
          patientId = newPat.id;
        }
      }

      // Duplicate online slot check
      if (bookingType === 'ONLINE') {
        const duplicate = db.appointments.find(
          (a) =>
            a.doctorId === doctorId &&
            a.appointmentDate === appointmentDate &&
            a.appointmentTime === appointmentTime &&
            a.status !== 'CANCELLED' &&
            a.status !== 'MISSED' &&
            a.bookingType === 'ONLINE'
        );
        if (duplicate) {
          return {
            error: `Slot ${appointmentTime} with ${doctor.name} is already booked. Please choose another time.`,
            status: 409 as const,
          };
        }
      }

      const appointmentId = generateAppointmentId(db);
      const tokenPrefix = bookingType === 'WALK_IN' ? 'W' : doctor.tokenPrefix;
      const tokenNumber = generateSequentialToken(db, doctor.id, appointmentDate, tokenPrefix);
      const nowIso = new Date().toISOString();
      const initialStatus: QueueStatus = bookingType === 'WALK_IN' ? 'WAITING' : 'BOOKED';

      const appt = {
        id: makeId('appt'),
        appointmentId,
        patientId,
        patientName,
        doctorId: doctor.id,
        doctorName: doctor.name,
        appointmentDate,
        appointmentTime: bookingType === 'WALK_IN' ? 'Walk-in' : appointmentTime,
        bookingType: bookingType as 'ONLINE' | 'WALK_IN',
        reasonForVisit: reasonForVisit || (bookingType === 'WALK_IN' ? 'Walk-in Consultation' : 'General Consultation'),
        symptoms,
        additionalNotes,
        tokenNumber,
        status: initialStatus,
        priority,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.appointments.unshift(appt);

      const queueEntry = {
        id: makeId('q'),
        appointmentRecordId: appt.id,
        appointmentId,
        patientId,
        patientName,
        doctorId: doctor.id,
        doctorName: doctor.name,
        roomNumber: doctor.roomNumber,
        queueDate: appointmentDate,
        tokenNumber,
        bookingType: bookingType as 'ONLINE' | 'WALK_IN',
        queuePosition: 0,
        priority,
        priorityReason:
          priority === 'SENIOR_CITIZEN'
            ? 'Senior Citizen (65+)'
            : priority === 'URGENT'
            ? 'Urgent / Triage'
            : undefined,
        checkInTime: bookingType === 'WALK_IN' ? nowIso : undefined,
        estimatedWaitMinutes: 0,
        status: initialStatus,
        updatedAt: nowIso,
      };
      db.queue.push(queueEntry);

      recalculateDoctorQueue(db, doctor.id, appointmentDate);

      addNotification(
        db,
        patientId,
        `Booking Confirmed — Token ${tokenNumber}`,
        `Appointment ${appointmentId} with ${doctor.name} on ${appointmentDate} (${appt.appointmentTime}) is confirmed.`,
        'BOOKING'
      );

      addAuditLog(
        db,
        user,
        bookingType === 'WALK_IN' ? 'WALK_IN_CREATED' : 'APPOINTMENT_BOOKED',
        'Appointment',
        appointmentId,
        `Issued token ${tokenNumber} for ${patientName} with ${doctor.name}`
      );

      return { appointment: appt, queueEntry };
    });

    if ('error' in result) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }

    broadcastQueueRefresh(result.appointment.doctorId, 'queueUpdated', {
      appointmentId: result.appointment.appointmentId,
      tokenNumber: result.appointment.tokenNumber,
    });
    res.status(201).json(result);
  } catch (err) {
    console.error('[Book Appointment Error]', err);
    res.status(500).json({ error: 'Unable to complete booking right now.' });
  }
});

apiRouter.get('/appointments', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const search = sanitizeString(req.query.search, 120).toLowerCase();
  const doctorId = sanitizeString(req.query.doctorId, 80);
  const date = sanitizeString(req.query.date, 20);
  const status = sanitizeString(req.query.status, 30);

  let list = [...db.appointments];

  // Role-based scoping
  if (user.role === 'PATIENT') {
    list = list.filter((a) => a.patientId === user.id);
  } else if (user.role === 'DOCTOR') {
    const doc = db.doctors.find((d) => d.userId === user.id);
    if (doc) list = list.filter((a) => a.doctorId === doc.id);
  }

  if (doctorId) list = list.filter((a) => a.doctorId === doctorId);
  if (date) list = list.filter((a) => a.appointmentDate === date);
  if (status && status !== 'ALL') list = list.filter((a) => a.status === status);
  if (search) {
    list = list.filter(
      (a) =>
        a.appointmentId.toLowerCase().includes(search) ||
        a.tokenNumber.toLowerCase().includes(search) ||
        a.patientName.toLowerCase().includes(search) ||
        a.doctorName.toLowerCase().includes(search)
    );
  }

  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ appointments: list });
});

apiRouter.get('/appointments/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const appt = db.appointments.find(
    (a) => a.id === req.params.id || a.appointmentId === req.params.id
  );
  if (!appt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  if (user.role === 'PATIENT' && appt.patientId !== user.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const doctor = db.doctors.find((d) => d.id === appt.doctorId);
  const queueEntry = db.queue.find((q) => q.appointmentRecordId === appt.id);
  res.json({ appointment: appt, doctor, queueEntry });
});

apiRouter.patch('/appointments/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const result = await withTransaction((db) => {
    const appt = db.appointments.find(
      (a) => a.id === req.params.id || a.appointmentId === req.params.id
    );
    if (!appt) return { error: 'Appointment not found.', status: 404 as const };
    if (user.role === 'PATIENT' && appt.patientId !== user.id) {
      return { error: 'You can only cancel your own appointments.', status: 403 as const };
    }
    if (appt.status === 'COMPLETED' || appt.status === 'CANCELLED') {
      return { error: `Cannot cancel an appointment that is ${appt.status}.`, status: 400 as const };
    }

    const q = db.queue.find((entry) => entry.appointmentRecordId === appt.id);
    if (q) {
      syncAppointmentAndQueueStatus(db, q, 'CANCELLED', user);
    } else {
      appt.status = 'CANCELLED';
      appt.updatedAt = new Date().toISOString();
    }

    const eligibleWaiting = db.waitingList.filter(
      (w) => w.doctorId === appt.doctorId && w.status === 'WAITING'
    );
    return { appointment: appt, eligibleWaiting };
  });

  if ('error' in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }

  broadcastQueueRefresh(result.appointment.doctorId, 'appointmentCancelled', {
    appointmentId: result.appointment.appointmentId,
    slot: result.appointment.appointmentTime,
  });
  res.json(result);
});

// ---------- QUEUE ----------

apiRouter.get('/queue', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const date = sanitizeString(req.query.date, 20) || getTodayDateString();
  const doctorIdParam = sanitizeString(req.query.doctorId, 80);

  let entries = db.queue.filter((q) => q.queueDate === date);
  if (user.role === 'DOCTOR') {
    const doc = db.doctors.find((d) => d.userId === user.id);
    entries = doc ? entries.filter((q) => q.doctorId === doc.id) : [];
  } else if (doctorIdParam) {
    entries = entries.filter((q) => q.doctorId === doctorIdParam);
  }

  // Patients only get their own detailed queue entry + anonymous summary for their doctor
  if (user.role === 'PATIENT') {
    const myQueueEntries = db.queue
      .filter((q) => q.patientId === user.id && q.status !== 'CANCELLED')
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const active =
      myQueueEntries.find(
        (q) =>
          q.status === 'IN_CONSULTATION' ||
          q.status === 'CHECKED_IN' ||
          q.status === 'WAITING' ||
          q.status === 'BOOKED'
      ) || myQueueEntries[0] || null;

    if (!active) {
      res.json({ activeEntry: null, summary: null, breakdown: null, labTests: [], prescription: null });
      return;
    }

    const docEntries = db.queue.filter(
      (q) => q.doctorId === active.doctorId && q.queueDate === active.queueDate
    );
    const serving = docEntries.find((q) => q.status === 'IN_CONSULTATION') || null;
    const completedTokens = docEntries
      .filter((q) => q.status === 'COMPLETED')
      .map((q) => q.tokenNumber);
    const waitingTokens = sortActiveQueueEntries(
      docEntries.filter((q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED')
    ).map((q) => ({
      tokenNumber: q.tokenNumber,
      status: q.status,
      priority: q.priority,
      isYou: q.patientId === user.id,
    }));

    const doctor = db.doctors.find((d) => d.id === active.doctorId);
    const breakdown = getPredictionBreakdown(db, active);
    const labTests = db.labTests.filter((l) => l.appointmentRecordId === active.appointmentRecordId);
    const prescription = db.prescriptions.find((p) => p.appointmentRecordId === active.appointmentRecordId) || null;

    res.json({
      activeEntry: active,
      doctor,
      summary: {
        currentlyServingToken: serving?.tokenNumber || 'None',
        completedTokens,
        waitingTokens,
        totalForDay: docEntries.filter((q) => q.status !== 'CANCELLED').length,
      },
      breakdown,
      labTests,
      prescription,
    });
    return;
  }

  // Staff / Doctor / Admin get full operational queue
  const activeDoctorId =
    doctorIdParam ||
    (user.role === 'DOCTOR' ? db.doctors.find((d) => d.userId === user.id)?.id : undefined);

  const ordered = sortActiveQueueEntries(
    entries.filter((q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED')
  );
  const inConsultation = entries.filter((q) => q.status === 'IN_CONSULTATION');
  const finished = entries.filter(
    (q) => q.status === 'COMPLETED' || q.status === 'CANCELLED' || q.status === 'MISSED'
  );

  const allToday = db.queue.filter((q) => q.queueDate === date);
  const metrics = {
    totalToday: allToday.filter((q) => q.status !== 'CANCELLED').length,
    checkedIn: allToday.filter((q) => q.status === 'CHECKED_IN').length,
    waiting: allToday.filter((q) => q.status === 'WAITING').length,
    inConsultation: allToday.filter((q) => q.status === 'IN_CONSULTATION').length,
    completed: allToday.filter((q) => q.status === 'COMPLETED').length,
  };

  const nextWalkInToken = activeDoctorId ? peekNextWalkInToken(db, activeDoctorId, date) : 'W001';

  res.json({
    queue: [...inConsultation, ...ordered, ...finished],
    metrics,
    nextWalkInToken,
    doctor: activeDoctorId ? db.doctors.find((d) => d.id === activeDoctorId) : null,
  });
});

apiRouter.post(
  '/queue/check-in',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const query = sanitizeString(req.body?.query || req.body?.appointmentId || req.body?.tokenNumber, 80);
    if (!query) {
      res.status(400).json({ error: 'Appointment ID or token number is required.' });
      return;
    }

    try {
      const result = await withTransaction((db) => {
        const q = db.queue.find(
          (entry) =>
            entry.id === query ||
            entry.appointmentId.toLowerCase() === query.toLowerCase() ||
            entry.tokenNumber.toLowerCase() === query.toLowerCase()
        );
        if (!q) return { error: 'No matching queue entry found.', status: 404 as const };
        const { updatedQueue } = syncAppointmentAndQueueStatus(db, q, 'CHECKED_IN', req.user!);
        return { queueEntry: q, updatedQueue };
      });

      if ('error' in result) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }
      broadcastQueueRefresh(result.queueEntry.doctorId, 'patientCheckedIn', {
        tokenNumber: result.queueEntry.tokenNumber,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  }
);

apiRouter.patch(
  '/queue/:id/status',
  requireAuth,
  requireRole('RECEPTIONIST', 'DOCTOR', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const statusRaw = sanitizeString(req.body?.status, 30).toUpperCase();
    if (!isValidStatus(statusRaw)) {
      res.status(400).json({ error: 'Invalid queue status.' });
      return;
    }

    try {
      const result = await withTransaction((db) => {
        const q = db.queue.find((entry) => entry.id === req.params.id);
        if (!q) return { error: 'Queue entry not found.', status: 404 as const };

        if (req.user!.role === 'DOCTOR') {
          const doc = db.doctors.find((d) => d.userId === req.user!.id);
          if (!doc || doc.id !== q.doctorId) {
            return { error: 'Doctors may only update their own queue.', status: 403 as const };
          }
        }

        const { updatedQueue } = syncAppointmentAndQueueStatus(db, q, statusRaw, req.user!);
        return { queueEntry: q, updatedQueue };
      });

      if ('error' in result) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      const eventName =
        statusRaw === 'IN_CONSULTATION'
          ? 'consultationStarted'
          : statusRaw === 'COMPLETED'
          ? 'consultationCompleted'
          : statusRaw === 'CHECKED_IN'
          ? 'patientCheckedIn'
          : 'queueUpdated';

      broadcastQueueRefresh(result.queueEntry.doctorId, eventName, {
        tokenNumber: result.queueEntry.tokenNumber,
        status: statusRaw,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  }
);

apiRouter.patch(
  '/queue/:id/priority',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const priorityRaw = sanitizeString(req.body?.priority, 30).toUpperCase();
    const reason = sanitizeString(req.body?.reason, 200) || 'Updated per clinic triage policy';
    if (!isValidPriority(priorityRaw)) {
      res.status(400).json({ error: 'Invalid priority level.' });
      return;
    }

    const result = await withTransaction((db) => {
      const q = db.queue.find((entry) => entry.id === req.params.id);
      if (!q) return null;
      const previous = q.priority;
      q.priority = priorityRaw;
      q.priorityReason = reason;
      q.updatedAt = new Date().toISOString();

      const appt = db.appointments.find((a) => a.id === q.appointmentRecordId);
      if (appt) appt.priority = priorityRaw;

      const updatedQueue = recalculateDoctorQueue(db, q.doctorId, q.queueDate);
      addNotification(
        db,
        q.patientId,
        `Queue Priority Updated (${q.tokenNumber})`,
        `Your queue priority has been set to ${priorityRaw.replace('_', ' ')}. Estimated wait updated to ~${q.estimatedWaitMinutes} min.`,
        'QUEUE'
      );
      addAuditLog(
        db,
        req.user!,
        'PRIORITY_CHANGED',
        'Queue',
        q.id,
        `Changed ${q.patientName} (${q.tokenNumber}) from ${previous} to ${priorityRaw}. Reason: ${reason}`
      );
      return { queueEntry: q, updatedQueue };
    });

    if (!result) {
      res.status(404).json({ error: 'Queue entry not found.' });
      return;
    }

    broadcastQueueRefresh(result.queueEntry.doctorId, 'priorityChanged', {
      tokenNumber: result.queueEntry.tokenNumber,
      priority: priorityRaw,
    });
    res.json(result);
  }
);

apiRouter.post(
  '/queue/call-next',
  requireAuth,
  requireRole('RECEPTIONIST', 'DOCTOR', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const doctorId = sanitizeString(req.body?.doctorId, 80);
    const today = getTodayDateString();
    if (!doctorId) {
      res.status(400).json({ error: 'doctorId is required.' });
      return;
    }

    try {
      const result = await withTransaction((db) => {
        if (req.user!.role === 'DOCTOR') {
          const doc = db.doctors.find((d) => d.userId === req.user!.id);
          if (!doc || doc.id !== doctorId) {
            return { error: 'Doctors may only advance their own queue.', status: 403 as const };
          }
        }
        const docEntries = db.queue.filter((q) => q.doctorId === doctorId && q.queueDate === today);
        const active = docEntries.find((q) => q.status === 'IN_CONSULTATION');
        if (active) {
          return {
            error: `Token ${active.tokenNumber} (${active.patientName}) is currently in consultation. Complete it first.`,
            status: 409 as const,
          };
        }
        const candidates = sortActiveQueueEntries(
          docEntries.filter((q) => q.status === 'CHECKED_IN' || q.status === 'WAITING')
        );
        const nextPatient = candidates[0];
        if (!nextPatient) {
          return { error: 'No checked-in or waiting patients in queue.', status: 404 as const };
        }
        syncAppointmentAndQueueStatus(db, nextPatient, 'IN_CONSULTATION', req.user!);
        return { queueEntry: nextPatient };
      });

      if ('error' in result) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      broadcastQueueRefresh(doctorId, 'consultationStarted', {
        tokenNumber: result.queueEntry.tokenNumber,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  }
);

// ---------- PATIENT PROFILE & HISTORY ----------

apiRouter.get('/patients/dashboard', requireAuth, requireRole('PATIENT'), (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const myAppointments = db.appointments
    .filter((a) => a.patientId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const activeAppointment =
    myAppointments.find(
      (a) =>
        a.status === 'IN_CONSULTATION' ||
        a.status === 'CHECKED_IN' ||
        a.status === 'WAITING' ||
        a.status === 'BOOKED'
    ) || null;

  const activeQueue = activeAppointment
    ? db.queue.find((q) => q.appointmentRecordId === activeAppointment.id) || null
    : null;
  const activeDoctor = activeAppointment
    ? db.doctors.find((d) => d.id === activeAppointment.doctorId) || null
    : null;

  const servingToken = activeDoctor
    ? db.queue.find(
        (q) =>
          q.doctorId === activeDoctor.id &&
          q.queueDate === activeAppointment?.appointmentDate &&
          q.status === 'IN_CONSULTATION'
      )?.tokenNumber || '—'
    : '—';

  const breakdown = activeQueue ? getPredictionBreakdown(db, activeQueue) : null;
  const notifications = db.notifications
    .filter((n) => n.userId === user.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const history = db.medicalHistory
    .filter((m) => m.patientId === user.id)
    .sort((a, b) => b.consultationDate.localeCompare(a.consultationDate));
  const labTests = db.labTests.filter((l) => l.patientId === user.id);
  const prescriptions = db.prescriptions
    .filter((p) => p.patientId === user.id && !p.isDraft)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({
    clinic: db.clinic,
    upcomingAppointment: activeAppointment,
    activeQueue,
    activeDoctor,
    servingToken,
    breakdown,
    completedCount: myAppointments.filter((a) => a.status === 'COMPLETED').length,
    upcomingCount: activeAppointment ? 1 : 0,
    unreadNotificationsCount: notifications.filter((n) => !n.read).length,
    recentNotifications: notifications.slice(0, 5),
    medicalHistory: history,
    prescriptions,
    labTests,
  });
});

apiRouter.get('/patients/history', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const targetPatientId =
    user.role === 'PATIENT' ? user.id : sanitizeString(req.query.patientId, 80) || user.id;

  const patient = db.users.find((u) => u.id === targetPatientId);
  const history = db.medicalHistory
    .filter((m) => m.patientId === targetPatientId)
    .sort((a, b) => b.consultationDate.localeCompare(a.consultationDate));
  const labTests = db.labTests.filter((l) => l.patientId === targetPatientId);
  const followUps = db.followUps.filter((f) => f.patientId === targetPatientId);

  res.json({
    patient: patient ? toSafeUser(patient) : null,
    history,
    labTests,
    followUps,
  });
});

// Staff/Admin search patients
apiRouter.get(
  '/patients',
  requireAuth,
  requireRole('RECEPTIONIST', 'DOCTOR', 'ADMIN'),
  (req, res) => {
    const db = getDb();
    const search = sanitizeString(req.query.search, 120).toLowerCase();
    let patients = db.users.filter((u) => u.role === 'PATIENT');
    if (search) {
      patients = patients.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.email.toLowerCase().includes(search) ||
          (p.patientCode || '').toLowerCase().includes(search) ||
          (p.mobile || '').toLowerCase().includes(search)
      );
    }
    res.json({ patients: patients.map(toSafeUser) });
  }
);

// ---------- PRESCRIPTIONS & CONSULTATION WORKSPACE ----------

apiRouter.get('/prescriptions', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  let list = [...db.prescriptions];

  if (user.role === 'PATIENT') {
    list = list.filter((p) => p.patientId === user.id && !p.isDraft);
  } else if (user.role === 'DOCTOR') {
    const doc = db.doctors.find((d) => d.userId === user.id);
    if (doc) list = list.filter((p) => p.doctorId === doc.id);
  }

  list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ prescriptions: list });
});

apiRouter.post(
  '/prescriptions',
  requireAuth,
  requireRole('DOCTOR', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const appointmentRecordId = sanitizeString(req.body?.appointmentRecordId, 80);
    const diagnosis = sanitizeString(req.body?.diagnosis, 400);
    const symptoms = sanitizeString(req.body?.symptoms, 400);
    const doctorNotes = sanitizeString(req.body?.doctorNotes, 1000);
    const instructions = sanitizeString(req.body?.instructions, 600);
    const laboratoryRecommendations = sanitizeString(req.body?.laboratoryRecommendations, 300);
    const followUpDate = sanitizeString(req.body?.followUpDate, 20);
    const isDraft = Boolean(req.body?.isDraft);
    const completeConsultation = Boolean(req.body?.completeConsultation);

    const medicinesRaw = Array.isArray(req.body?.medicines) ? req.body.medicines : [];
    const medicines = medicinesRaw
      .map((m: Record<string, unknown>) => ({
        name: sanitizeString(m?.name, 160),
        dosage: sanitizeString(m?.dosage, 60),
        frequency: sanitizeString(m?.frequency, 80),
        duration: sanitizeString(m?.duration, 60),
      }))
      .filter((m: { name: string }) => m.name.length > 0);

    if (!appointmentRecordId || !diagnosis) {
      res.status(400).json({ error: 'Appointment and diagnosis are required.' });
      return;
    }

    try {
      const result = await withTransaction((db) => {
        const appt = db.appointments.find(
          (a) => a.id === appointmentRecordId || a.appointmentId === appointmentRecordId
        );
        if (!appt) return { error: 'Appointment not found.', status: 404 as const };

        const doctor = db.doctors.find((d) => d.id === appt.doctorId);
        if (!doctor) return { error: 'Doctor record not found.', status: 404 as const };
        if (req.user!.role === 'DOCTOR' && doctor.userId !== req.user!.id) {
          return { error: 'You may only save prescriptions for your own patients.', status: 403 as const };
        }

        const patient = db.users.find((u) => u.id === appt.patientId);
        const nowIso = new Date().toISOString();
        const existingIdx = db.prescriptions.findIndex((p) => p.appointmentRecordId === appt.id);

        const rxData = {
          id: existingIdx >= 0 ? db.prescriptions[existingIdx].id : makeId('rx'),
          prescriptionCode:
            existingIdx >= 0
              ? db.prescriptions[existingIdx].prescriptionCode
              : generatePrescriptionCode(db),
          patientId: appt.patientId,
          patientName: appt.patientName,
          patientAge: patient?.age,
          patientGender: patient?.gender,
          doctorId: doctor.id,
          doctorName: doctor.name,
          doctorQualifications: doctor.qualifications,
          doctorSpecialization: doctor.specialization,
          doctorRegCode: doctor.registrationCode,
          appointmentRecordId: appt.id,
          appointmentId: appt.appointmentId,
          consultationDate: appt.appointmentDate,
          diagnosis,
          symptoms: symptoms || appt.symptoms,
          doctorNotes,
          medicines,
          instructions: instructions || 'Take medicines as prescribed. Stay hydrated and rest adequately.',
          laboratoryRecommendations,
          pharmacyStatus: 'PENDING' as const,
          followUpDate: followUpDate || undefined,
          isDraft,
          createdAt: nowIso,
        };

        if (existingIdx >= 0) {
          db.prescriptions[existingIdx] = rxData;
        } else {
          db.prescriptions.unshift(rxData);
        }

        // Update optional vitals on appointment
        if (req.body?.vitals && typeof req.body.vitals === 'object') {
          appt.vitals = {
            temp: sanitizeString(req.body.vitals.temp, 20),
            bp: sanitizeString(req.body.vitals.bp, 20),
            spo2: sanitizeString(req.body.vitals.spo2, 20),
          };
        }

        // Create lab test record if recommended and not draft
        if (!isDraft && laboratoryRecommendations) {
          const existsLab = db.labTests.some(
            (l) => l.appointmentRecordId === appt.id && l.testName === laboratoryRecommendations
          );
          if (!existsLab) {
            db.labTests.unshift({
              id: makeId('lab'),
              patientId: appt.patientId,
              patientName: appt.patientName,
              doctorId: doctor.id,
              doctorName: doctor.name,
              appointmentRecordId: appt.id,
              appointmentId: appt.appointmentId,
              testName: laboratoryRecommendations,
              status: 'PENDING',
              createdAt: nowIso,
            });
          }
        }

        // Create follow-up record if date specified
        if (!isDraft && followUpDate) {
          const existsFu = db.followUps.some(
            (f) => f.appointmentRecordId === appt.id && f.followUpDate === followUpDate
          );
          if (!existsFu) {
            db.followUps.unshift({
              id: makeId('fu'),
              patientId: appt.patientId,
              patientName: appt.patientName,
              doctorId: doctor.id,
              doctorName: doctor.name,
              appointmentRecordId: appt.id,
              followUpDate,
              reason: `Follow-up for ${diagnosis}`,
              status: 'SCHEDULED',
              createdAt: nowIso,
            });
          }
        }

        // Save medical history & complete consultation if requested
        if (!isDraft) {
          const mhExists = db.medicalHistory.find((m) => m.appointmentRecordId === appt.id);
          if (!mhExists) {
            db.medicalHistory.unshift({
              id: makeId('mh'),
              patientId: appt.patientId,
              doctorId: doctor.id,
              doctorName: doctor.name,
              doctorSpecialization: doctor.specialization,
              appointmentRecordId: appt.id,
              appointmentId: appt.appointmentId,
              consultationDate: appt.appointmentDate,
              title: diagnosis.split('.')[0].slice(0, 48),
              diagnosis,
              prescriptionId: rxData.id,
              prescriptionCode: rxData.prescriptionCode,
              laboratoryRecommendations,
              notes: `${medicines.map((m: { name: string }) => m.name).join(', ')}${
                laboratoryRecommendations ? ` · ${laboratoryRecommendations}` : ''
              }`,
              vitals: appt.vitals,
              createdAt: nowIso,
            });
          }

          addNotification(
            db,
            appt.patientId,
            `Digital Prescription Ready (${rxData.prescriptionCode})`,
            `${doctor.name} saved your prescription for ${diagnosis}. You can view or download it now.`,
            'PRESCRIPTION'
          );
        }

        if (completeConsultation) {
          const q = db.queue.find((entry) => entry.appointmentRecordId === appt.id);
          if (q && q.status !== 'COMPLETED') {
            syncAppointmentAndQueueStatus(db, q, 'COMPLETED', req.user!);
          }
        }

        addAuditLog(
          db,
          req.user!,
          isDraft ? 'PRESCRIPTION_DRAFT_SAVED' : 'PRESCRIPTION_ISSUED',
          'Prescription',
          rxData.prescriptionCode,
          `${doctor.name} saved prescription for ${appt.patientName} (${appt.appointmentId})`
        );

        return { prescription: rxData, doctorId: doctor.id };
      });

      if ('error' in result) {
        res.status(result.status ?? 400).json({ error: result.error });
        return;
      }

      if (completeConsultation) {
        broadcastQueueRefresh(result.doctorId, 'consultationCompleted');
      }
      res.status(201).json({ prescription: result.prescription });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  }
);

// Pharmacy status update (staff/admin)
apiRouter.patch(
  '/prescriptions/:id/pharmacy',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const status = req.body?.status === 'COLLECTED' ? 'COLLECTED' : 'PENDING';
    const updated = await withTransaction((db) => {
      const rx = db.prescriptions.find((p) => p.id === req.params.id);
      if (!rx) return null;
      rx.pharmacyStatus = status;
      addAuditLog(
        db,
        req.user!,
        'PHARMACY_STATUS_UPDATED',
        'Prescription',
        rx.prescriptionCode,
        `Pharmacy collection marked ${status}`
      );
      return rx;
    });
    if (!updated) {
      res.status(404).json({ error: 'Prescription not found.' });
      return;
    }
    res.json({ prescription: updated });
  }
);

// Lab tests
apiRouter.get('/labs', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  const list =
    user.role === 'PATIENT' ? db.labTests.filter((l) => l.patientId === user.id) : db.labTests;
  res.json({ labTests: list });
});

apiRouter.patch(
  '/labs/:id',
  requireAuth,
  requireRole('RECEPTIONIST', 'DOCTOR', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const status = req.body?.status === 'COMPLETED' ? 'COMPLETED' : 'PENDING';
    const notes = sanitizeString(req.body?.notes, 200);
    const updated = await withTransaction((db) => {
      const lab = db.labTests.find((l) => l.id === req.params.id);
      if (!lab) return null;
      lab.status = status;
      if (notes) lab.notes = notes;
      if (status === 'COMPLETED') lab.completedAt = new Date().toISOString();
      addNotification(
        db,
        lab.patientId,
        `Lab Test ${status === 'COMPLETED' ? 'Completed' : 'Updated'}`,
        `${lab.testName} status is now ${status}.`,
        'CONSULTATION'
      );
      return lab;
    });
    if (!updated) {
      res.status(404).json({ error: 'Lab test not found.' });
      return;
    }
    res.json({ labTest: updated });
  }
);

// Follow-ups
apiRouter.get('/follow-ups', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = req.user!;
  let list = [...db.followUps];
  if (user.role === 'PATIENT') list = list.filter((f) => f.patientId === user.id);
  if (user.role === 'DOCTOR') {
    const doc = db.doctors.find((d) => d.userId === user.id);
    if (doc) list = list.filter((f) => f.doctorId === doc.id);
  }
  res.json({ followUps: list });
});

// ---------- WAITING LIST ----------

apiRouter.get(
  '/waiting-list',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN', 'DOCTOR'),
  (_req, res) => {
    const db = getDb();
    res.json({ waitingList: db.waitingList });
  }
);

apiRouter.post(
  '/waiting-list',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const patientName = sanitizeString(req.body?.patientName, 120);
    const mobile = sanitizeString(req.body?.mobile, 30);
    const doctorId = sanitizeString(req.body?.doctorId, 80);
    const preferredWindow = sanitizeString(req.body?.preferredWindow, 40) || 'Morning';
    const reason = sanitizeString(req.body?.reason, 200) || 'Requested earlier slot';

    if (!patientName || !doctorId) {
      res.status(400).json({ error: 'Patient name and doctor are required.' });
      return;
    }

    const entry = await withTransaction((db) => {
      const doctor = db.doctors.find((d) => d.id === doctorId);
      const item = {
        id: makeId('wl'),
        patientName,
        mobile,
        doctorId,
        doctorName: doctor?.name || 'Doctor',
        preferredWindow,
        reason,
        status: 'WAITING' as const,
        createdAt: new Date().toISOString(),
      };
      db.waitingList.unshift(item);
      return item;
    });
    res.status(201).json({ entry });
  }
);

apiRouter.post(
  '/waiting-list/:id/assign',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const slotTime = sanitizeString(req.body?.appointmentTime, 30) || '10:45 AM';
    const today = getTodayDateString();

    const result = await withTransaction((db) => {
      const wl = db.waitingList.find((w) => w.id === req.params.id && w.status === 'WAITING');
      if (!wl) return { error: 'Waiting list entry not found or already assigned.', status: 404 as const };
      const doctor = db.doctors.find((d) => d.id === wl.doctorId);
      if (!doctor) return { error: 'Doctor not found.', status: 404 as const };

      let patientId = wl.patientId;
      if (!patientId) {
        const newPat = {
          id: makeId('usr-pat'),
          patientCode: generatePatientCode(db),
          name: wl.patientName,
          email: `wl.${Date.now()}@clinicnova.local`,
          passwordHash: req.user!.passwordHash,
          role: 'PATIENT' as UserRole,
          mobile: wl.mobile,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        db.users.push(newPat);
        patientId = newPat.id;
      }

      const appointmentId = generateAppointmentId(db);
      const tokenNumber = generateSequentialToken(db, doctor.id, today, doctor.tokenPrefix);
      const nowIso = new Date().toISOString();

      const appt = {
        id: makeId('appt'),
        appointmentId,
        patientId,
        patientName: wl.patientName,
        doctorId: doctor.id,
        doctorName: doctor.name,
        appointmentDate: today,
        appointmentTime: slotTime,
        bookingType: 'ONLINE' as const,
        reasonForVisit: wl.reason,
        symptoms: '',
        additionalNotes: 'Assigned from waiting list',
        tokenNumber,
        status: 'BOOKED' as QueueStatus,
        priority: 'NORMAL' as PriorityLevel,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.appointments.unshift(appt);

      db.queue.push({
        id: makeId('q'),
        appointmentRecordId: appt.id,
        appointmentId,
        patientId,
        patientName: wl.patientName,
        doctorId: doctor.id,
        doctorName: doctor.name,
        roomNumber: doctor.roomNumber,
        queueDate: today,
        tokenNumber,
        bookingType: 'ONLINE',
        queuePosition: 0,
        priority: 'NORMAL',
        estimatedWaitMinutes: 0,
        status: 'BOOKED',
        updatedAt: nowIso,
      });

      wl.status = 'ASSIGNED';
      wl.assignedAppointmentId = appointmentId;

      recalculateDoctorQueue(db, doctor.id, today);

      addNotification(
        db,
        patientId,
        `Slot Assigned — Token ${tokenNumber}`,
        `A cancelled slot (${slotTime}) with ${doctor.name} has been assigned to you.`,
        'WAITING_LIST'
      );

      addAuditLog(
        db,
        req.user!,
        'WAITING_LIST_ASSIGNED',
        'WaitingList',
        wl.id,
        `Assigned ${wl.patientName} to ${slotTime} with token ${tokenNumber}`
      );

      return { waitingListEntry: wl, appointment: appt };
    });

    if ('error' in result) {
      res.status(result.status ?? 400).json({ error: result.error });
      return;
    }

    broadcastQueueRefresh(result.appointment.doctorId, 'queueUpdated');
    res.json(result);
  }
);

// ---------- NOTIFICATIONS ----------

apiRouter.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const list = db.notifications
    .filter((n) => n.userId === req.user!.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ notifications: list });
});

apiRouter.patch('/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  const updated = await withTransaction((db) => {
    const n = db.notifications.find(
      (item) => item.id === req.params.id && item.userId === req.user!.id
    );
    if (!n) return null;
    n.read = true;
    return n;
  });
  if (!updated) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ notification: updated });
});

apiRouter.patch('/notifications/mark-all-read', requireAuth, async (req: AuthenticatedRequest, res) => {
  await withTransaction((db) => {
    db.notifications
      .filter((n) => n.userId === req.user!.id)
      .forEach((n) => {
        n.read = true;
      });
  });
  res.json({ ok: true });
});

apiRouter.post(
  '/notifications/send',
  requireAuth,
  requireRole('RECEPTIONIST', 'ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const userId = sanitizeString(req.body?.userId, 80);
    const title = sanitizeString(req.body?.title, 120) || 'Queue Reminder';
    const message = sanitizeString(req.body?.message, 300);
    if (!userId || !message) {
      res.status(400).json({ error: 'Target user and message are required.' });
      return;
    }
    const notif = await withTransaction((db) => addNotification(db, userId, title, message, 'QUEUE'));
    emitClinicEvent('notificationCreated', notif, [`user:${userId}`]);
    res.status(201).json({ notification: notif });
  }
);

// ---------- FEEDBACK ----------

apiRouter.post('/feedback', requireAuth, requireRole('PATIENT'), async (req: AuthenticatedRequest, res) => {
  const doctorId = sanitizeString(req.body?.doctorId, 80);
  const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating) || 4)));
  const doctorExperience = Math.max(1, Math.min(5, Math.round(Number(req.body?.doctorExperience) || rating)));
  const staffExperience = Math.max(1, Math.min(5, Math.round(Number(req.body?.staffExperience) || rating)));
  const waitingExperience = sanitizeString(req.body?.waitingExperience, 120) || 'Accurate (Within 5 minutes)';
  const comments = sanitizeString(req.body?.comments, 600);

  if (!doctorId) {
    res.status(400).json({ error: 'Doctor is required.' });
    return;
  }

  const record = await withTransaction((db) => {
    const doctor = db.doctors.find((d) => d.id === doctorId);
    const item = {
      id: makeId('fb'),
      patientId: req.user!.id,
      patientName: req.user!.name,
      doctorId,
      doctorName: doctor?.name || 'Doctor',
      rating,
      waitingExperience,
      doctorExperience,
      staffExperience,
      comments,
      createdAt: new Date().toISOString(),
    };
    db.feedback.unshift(item);
    return item;
  });
  res.status(201).json({ feedback: record });
});

apiRouter.get('/feedback', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const list =
    req.user!.role === 'PATIENT'
      ? db.feedback.filter((f) => f.patientId === req.user!.id)
      : db.feedback;
  res.json({ feedback: list });
});

// ---------- ADMIN: STAFF, CLINIC SETTINGS, ANALYTICS, AUDIT ----------

apiRouter.get('/staff', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  const staff = db.users
    .filter((u) => u.role === 'RECEPTIONIST' || u.role === 'ADMIN')
    .map(toSafeUser);
  res.json({ staff });
});

apiRouter.post('/staff', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
  const name = sanitizeString(req.body?.name, 120);
  const email = sanitizeString(req.body?.email, 160).toLowerCase();
  const title = sanitizeString(req.body?.title, 80) || 'Receptionist';
  const shift = sanitizeString(req.body?.shift, 80) || '09:00 AM – 05:00 PM';
  const role: UserRole = req.body?.role === 'ADMIN' ? 'ADMIN' : 'RECEPTIONIST';
  const tempPassword =
    typeof req.body?.password === 'string' && req.body.password.length >= 6
      ? req.body.password
      : 'Staff@2026';

  if (!name || !email) {
    res.status(400).json({ error: 'Name and email are required.' });
    return;
  }

  const result = await withTransaction(async (db) => {
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return { error: 'Email already exists.' as const };
    }
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const user = {
      id: makeId('usr-staff'),
      name,
      email,
      passwordHash,
      role,
      mobile: sanitizeString(req.body?.mobile, 30),
      title,
      shift,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    addAuditLog(db, req.user!, 'STAFF_ADDED', 'User', user.id, `Added ${name} (${role})`);
    return { user: toSafeUser(user) };
  });

  if ('error' in result) {
    res.status(409).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

apiRouter.patch('/staff/:id', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
  const result = await withTransaction(async (db) => {
    const u = db.users.find((user) => user.id === req.params.id);
    if (!u) return null;
    if (typeof req.body?.isActive === 'boolean') u.isActive = req.body.isActive;
    if (typeof req.body?.shift === 'string') u.shift = sanitizeString(req.body.shift, 80);
    if (typeof req.body?.title === 'string') u.title = sanitizeString(req.body.title, 80);
    // Admin-assisted password reset (no external email/OTP required)
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
      u.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
      addAuditLog(db, req.user!, 'PASSWORD_RESET', 'User', u.id, `Admin reset password for ${u.email}`);
    }
    return toSafeUser(u);
  });
  if (!result) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: result });
});

apiRouter.get('/clinic/settings', requireAuth, requireRole('ADMIN', 'RECEPTIONIST'), (_req, res) => {
  const db = getDb();
  res.json({ clinic: db.clinic });
});

apiRouter.put('/clinic/settings', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
  const updated = await withTransaction((db) => {
    if (typeof req.body?.name === 'string') db.clinic.name = sanitizeString(req.body.name, 120);
    if (typeof req.body?.address === 'string') db.clinic.address = sanitizeString(req.body.address, 240);
    if (typeof req.body?.contactNumber === 'string')
      db.clinic.contactNumber = sanitizeString(req.body.contactNumber, 40);
    if (typeof req.body?.email === 'string') db.clinic.email = sanitizeString(req.body.email, 120);
    if (typeof req.body?.workingHours === 'string')
      db.clinic.workingHours = sanitizeString(req.body.workingHours, 100);
    if (typeof req.body?.appointmentDuration === 'number' && req.body.appointmentDuration >= 5) {
      db.clinic.appointmentDuration = Math.round(req.body.appointmentDuration);
    }
    if (
      typeof req.body?.defaultConsultationDuration === 'number' &&
      req.body.defaultConsultationDuration >= 5
    ) {
      db.clinic.defaultConsultationDuration = Math.round(req.body.defaultConsultationDuration);
    }
    if (
      req.body?.predictionRule === 'rolling_avg_priority' ||
      req.body?.predictionRule === 'fixed_baseline'
    ) {
      db.clinic.queueSettings.predictionRule = req.body.predictionRule;
    }
    if (req.body?.displayMode === 'bilingual' || req.body?.displayMode === 'en') {
      db.clinic.languageSettings.displayMode = req.body.displayMode;
    }
    db.clinic.updatedAt = new Date().toISOString();
    addAuditLog(db, req.user!, 'CLINIC_SETTINGS_UPDATED', 'Clinic', db.clinic.id, 'Updated central clinic settings');
    return db.clinic;
  });
  res.json({ clinic: updated });
});

apiRouter.get('/analytics/overview', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  const today = getTodayDateString();
  const todayAppts = db.appointments.filter((a) => a.appointmentDate === today);
  const completedQueue = db.queue.filter(
    (q) => q.status === 'COMPLETED' && typeof q.actualDurationMinutes === 'number'
  );
  const waitingQueue = db.queue.filter(
    (q) => q.status === 'CHECKED_IN' || q.status === 'WAITING' || q.status === 'BOOKED'
  );

  const avgConsultation =
    completedQueue.length > 0
      ? Math.round(
          completedQueue.reduce((acc, q) => acc + (q.actualDurationMinutes || 0), 0) /
            completedQueue.length
        )
      : db.clinic.defaultConsultationDuration;

  const avgWait =
    waitingQueue.length > 0
      ? Math.round(
          waitingQueue.reduce((acc, q) => acc + (q.estimatedWaitMinutes || 0), 0) / waitingQueue.length
        )
      : 0;

  const totalAppts = db.appointments.length || 1;
  const cancelledCount = db.appointments.filter((a) => a.status === 'CANCELLED').length;
  const missedCount = db.appointments.filter((a) => a.status === 'MISSED').length;
  const satisfaction =
    db.feedback.length > 0
      ? Number(
          (db.feedback.reduce((acc, f) => acc + f.rating, 0) / db.feedback.length).toFixed(1)
        )
      : 0;

  const doctorPerformance = db.doctors.map((doc) => {
    const docAppts = db.appointments.filter((a) => a.doctorId === doc.id);
    const docRatings = db.feedback.filter((f) => f.doctorId === doc.id);
    const avgRating =
      docRatings.length > 0
        ? Number((docRatings.reduce((a, f) => a + f.rating, 0) / docRatings.length).toFixed(1))
        : 0;
    return {
      doctorId: doc.id,
      name: doc.name,
      specialization: doc.specialization,
      patientsSeen: docAppts.filter((a) => a.status !== 'CANCELLED').length,
      completed: docAppts.filter((a) => a.status === 'COMPLETED').length,
      avgDuration: getDoctorAverageDuration(db, doc),
      rating: avgRating,
      currentDelayMinutes: doc.currentDelayMinutes,
    };
  });

  res.json({
    kpis: {
      totalPatients: db.users.filter((u) => u.role === 'PATIENT').length,
      activeDoctors: db.doctors.filter((d) => d.isActive).length,
      appointmentsToday: todayAppts.filter((a) => a.status !== 'CANCELLED').length,
      completedConsultations: db.appointments.filter((a) => a.status === 'COMPLETED').length,
      avgWaitingMinutes: avgWait,
      avgConsultationMinutes: avgConsultation,
      cancellationRate: Number(((cancelledCount / totalAppts) * 100).toFixed(1)),
      missedCount,
      satisfactionScore: satisfaction,
      totalFeedback: db.feedback.length,
    },
    weeklyVisits: db.weeklyMetrics,
    doctorPerformance,
    statusDistribution: [
      { name: 'Completed', value: db.appointments.filter((a) => a.status === 'COMPLETED').length },
      { name: 'Waiting', value: db.appointments.filter((a) => a.status === 'WAITING' || a.status === 'CHECKED_IN').length },
      { name: 'Booked', value: db.appointments.filter((a) => a.status === 'BOOKED').length },
      { name: 'In Consult', value: db.appointments.filter((a) => a.status === 'IN_CONSULTATION').length },
      { name: 'Cancelled', value: cancelledCount },
    ],
  });
});

apiRouter.get('/audit-logs', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const db = getDb();
  res.json({ auditLogs: db.auditLogs.slice(0, 100) });
});

apiRouter.post('/admin/reset-demo', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  await resetDatabaseToSeed();
  res.json({ ok: true, message: 'Demo database reset to initial seed state.' });
});
