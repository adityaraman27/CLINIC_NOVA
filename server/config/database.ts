import fs from 'fs';
import path from 'path';
import mongoose, { Model } from 'mongoose';
import {
  AppointmentModel,
  AppStateModel,
  AuditLogModel,
  ClinicModel,
  DoctorModel,
  FeedbackModel,
  FollowUpModel,
  LaboratoryTestModel,
  MedicalHistoryModel,
  NotificationModel,
  PrescriptionModel,
  QueueModel,
  UserModel,
  WaitingListModel,
} from '../models/mongooseModels.ts';
import { createSeedDatabase } from '../services/seedData.ts';
import {
  AppointmentRecord,
  AuditLogRecord,
  ClinicDatabase,
  ClinicRecord,
  DoctorRecord,
  FeedbackRecord,
  FollowUpRecord,
  HistoricalVisitPoint,
  LaboratoryTestRecord,
  MedicalHistoryRecord,
  NotificationRecord,
  PrescriptionRecord,
  QueueRecord,
  UserRecord,
  WaitingListRecord,
} from '../types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'clinicnova-db.json');

let memoryDb: ClinicDatabase | null = null;
let storageMode: 'mongodb' | 'local-json' = 'local-json';
let writeQueue: Promise<void> = Promise.resolve();

// Serialize mutations to prevent race conditions during concurrent bookings/token generation
let mutationChain: Promise<unknown> = Promise.resolve();

export function getStorageMode(): 'mongodb' | 'local-json' {
  return storageMode;
}

function normalizeMongoDoc<T>(doc: Record<string, unknown>): T {
  const { _id: _omitId, __v: _omitV, ...rest } = doc;
  void _omitId;
  void _omitV;
  if (rest.createdAt instanceof Date) {
    rest.createdAt = rest.createdAt.toISOString();
  }
  if (rest.updatedAt instanceof Date) {
    rest.updatedAt = rest.updatedAt.toISOString();
  }
  return rest as T;
}

async function syncCollectionToMongo<T extends { id: string }>(
  model: Model<unknown>,
  items: T[]
): Promise<void> {
  if (items.length === 0) {
    await model.deleteMany({});
    return;
  }

  const ids = items.map((item) => item.id);
  const ops = items.map((item) => {
    const rec = { ...item } as Record<string, unknown>;
    const createdAtVal = rec.createdAt;
    delete rec.createdAt;
    delete rec.updatedAt;
    delete rec._id;
    delete rec.__v;
    return {
      updateOne: {
        filter: { id: item.id },
        update: {
          $set: rec,
          ...(createdAtVal ? { $setOnInsert: { createdAt: createdAtVal } } : {}),
        },
        upsert: true,
      },
    };
  });

  await model.bulkWrite(ops as Parameters<Model<unknown>['bulkWrite']>[0], { ordered: false });
  await model.deleteMany({ id: { $nin: ids } });
}

async function saveSnapshotToMongo(db: ClinicDatabase): Promise<void> {
  const clinicData = { ...db.clinic } as Record<string, unknown>;
  delete clinicData.updatedAt;
  delete clinicData._id;
  delete clinicData.__v;

  await Promise.all([
    ClinicModel.updateOne({ id: db.clinic.id }, { $set: clinicData }, { upsert: true }),
    syncCollectionToMongo(UserModel as unknown as Model<unknown>, db.users),
    syncCollectionToMongo(DoctorModel as unknown as Model<unknown>, db.doctors),
    syncCollectionToMongo(AppointmentModel as unknown as Model<unknown>, db.appointments),
    syncCollectionToMongo(QueueModel as unknown as Model<unknown>, db.queue),
    syncCollectionToMongo(PrescriptionModel as unknown as Model<unknown>, db.prescriptions),
    syncCollectionToMongo(MedicalHistoryModel as unknown as Model<unknown>, db.medicalHistory),
    syncCollectionToMongo(NotificationModel as unknown as Model<unknown>, db.notifications),
    syncCollectionToMongo(FeedbackModel as unknown as Model<unknown>, db.feedback),
    syncCollectionToMongo(WaitingListModel as unknown as Model<unknown>, db.waitingList),
    syncCollectionToMongo(LaboratoryTestModel as unknown as Model<unknown>, db.labTests),
    syncCollectionToMongo(FollowUpModel as unknown as Model<unknown>, db.followUps),
    syncCollectionToMongo(AuditLogModel as unknown as Model<unknown>, db.auditLogs),
    AppStateModel.updateOne(
      { key: 'counters' },
      { $set: { key: 'counters', data: db.counters } },
      { upsert: true }
    ),
    AppStateModel.updateOne(
      { key: 'weeklyMetrics' },
      { $set: { key: 'weeklyMetrics', data: db.weeklyMetrics } },
      { upsert: true }
    ),
  ]);
}

async function loadSnapshotFromMongo(): Promise<ClinicDatabase | null> {
  const clinicDoc = await ClinicModel.findOne().lean<Record<string, unknown> | null>();
  const userCount = await UserModel.countDocuments();
  if (!clinicDoc || userCount === 0) {
    return null;
  }

  const [
    users,
    doctors,
    appointments,
    queue,
    prescriptions,
    medicalHistory,
    notifications,
    feedback,
    waitingList,
    labTests,
    followUps,
    auditLogs,
    countersState,
    weeklyState,
  ] = await Promise.all([
    UserModel.find().lean<Record<string, unknown>[]>(),
    DoctorModel.find().lean<Record<string, unknown>[]>(),
    AppointmentModel.find().lean<Record<string, unknown>[]>(),
    QueueModel.find().lean<Record<string, unknown>[]>(),
    PrescriptionModel.find().lean<Record<string, unknown>[]>(),
    MedicalHistoryModel.find().lean<Record<string, unknown>[]>(),
    NotificationModel.find().lean<Record<string, unknown>[]>(),
    FeedbackModel.find().lean<Record<string, unknown>[]>(),
    WaitingListModel.find().lean<Record<string, unknown>[]>(),
    LaboratoryTestModel.find().lean<Record<string, unknown>[]>(),
    FollowUpModel.find().lean<Record<string, unknown>[]>(),
    AuditLogModel.find().lean<Record<string, unknown>[]>(),
    AppStateModel.findOne({ key: 'counters' }).lean<{ data?: ClinicDatabase['counters'] } | null>(),
    AppStateModel.findOne({ key: 'weeklyMetrics' }).lean<{ data?: HistoricalVisitPoint[] } | null>(),
  ]);

  return {
    clinic: normalizeMongoDoc<ClinicRecord>(clinicDoc),
    users: users.map((d) => normalizeMongoDoc<UserRecord>(d)),
    doctors: doctors.map((d) => normalizeMongoDoc<DoctorRecord>(d)),
    appointments: appointments.map((d) => normalizeMongoDoc<AppointmentRecord>(d)),
    queue: queue.map((d) => normalizeMongoDoc<QueueRecord>(d)),
    prescriptions: prescriptions.map((d) => normalizeMongoDoc<PrescriptionRecord>(d)),
    medicalHistory: medicalHistory.map((d) => normalizeMongoDoc<MedicalHistoryRecord>(d)),
    notifications: notifications.map((d) => normalizeMongoDoc<NotificationRecord>(d)),
    feedback: feedback.map((d) => normalizeMongoDoc<FeedbackRecord>(d)),
    waitingList: waitingList.map((d) => normalizeMongoDoc<WaitingListRecord>(d)),
    labTests: labTests.map((d) => normalizeMongoDoc<LaboratoryTestRecord>(d)),
    followUps: followUps.map((d) => normalizeMongoDoc<FollowUpRecord>(d)),
    auditLogs: auditLogs.map((d) => normalizeMongoDoc<AuditLogRecord>(d)),
    counters: countersState?.data || {
      appointmentSeq: 125,
      prescriptionSeq: 114,
      patientSeq: 20,
      tokens: {},
    },
    weeklyMetrics: weeklyState?.data || [],
  };
}

async function persistToLocalJson(snapshot: string): Promise<void> {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  await fs.promises.writeFile(tmpFile, snapshot, 'utf-8');
  await fs.promises.rename(tmpFile, DB_FILE);
}

export async function initDatabase(): Promise<ClinicDatabase> {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (mongoUri) {
    try {
      await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 8000,
      });
      storageMode = 'mongodb';
      console.log('[ClinicNova DB] Connected to MongoDB via Mongoose.');

      const existing = await loadSnapshotFromMongo();
      if (existing) {
        memoryDb = existing;
        console.log(
          `[ClinicNova DB] Loaded ${existing.users.length} users, ${existing.doctors.length} doctors, and ${existing.appointments.length} appointments from MongoDB.`
        );
        return memoryDb;
      }

      // First boot against an empty MongoDB database: seed and write all collections
      memoryDb = await createSeedDatabase();
      await saveSnapshotToMongo(memoryDb);
      console.log('[ClinicNova DB] Seeded initial ClinicNova dataset into MongoDB.');
      return memoryDb;
    } catch (err) {
      console.warn(
        '[ClinicNova DB] Could not connect or sync with MONGODB_URI; falling back to persistent local JSON store.',
        (err as Error).message
      );
      storageMode = 'local-json';
    }
  } else {
    storageMode = 'local-json';
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      memoryDb = JSON.parse(raw) as ClinicDatabase;
      return memoryDb;
    } catch {
      console.warn('[ClinicNova DB] Existing JSON store unreadable; re-seeding fresh database.');
    }
  }

  memoryDb = await createSeedDatabase();
  await persistDatabase();
  return memoryDb;
}

export function getDb(): ClinicDatabase {
  if (!memoryDb) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return memoryDb;
}

export async function persistDatabase(): Promise<void> {
  if (!memoryDb) return;
  const dbSnapshot = memoryDb;
  const jsonSnapshot = JSON.stringify(dbSnapshot, null, 2);

  writeQueue = writeQueue.then(async () => {
    if (storageMode === 'mongodb' && mongoose.connection.readyState === 1) {
      try {
        await saveSnapshotToMongo(dbSnapshot);
        return;
      } catch (err) {
        console.error(
          '[ClinicNova DB] MongoDB persistence failed; writing local fallback snapshot.',
          (err as Error).message
        );
      }
    }
    await persistToLocalJson(jsonSnapshot);
  });

  return writeQueue;
}

/**
 * Execute an atomic state mutation inside a single serialized async lock
 * so concurrent token generation / slot booking requests cannot collide.
 */
export async function withTransaction<T>(fn: (db: ClinicDatabase) => Promise<T> | T): Promise<T> {
  const run = mutationChain.then(async () => {
    const db = getDb();
    const result = await fn(db);
    await persistDatabase();
    return result;
  });
  mutationChain = run.catch(() => {});
  return run;
}

export async function resetDatabaseToSeed(): Promise<ClinicDatabase> {
  return withTransaction(async () => {
    memoryDb = await createSeedDatabase();
    return memoryDb;
  });
}
