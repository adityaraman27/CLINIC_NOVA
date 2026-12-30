import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { ClinicDatabase } from '../types.ts';
import { createSeedDatabase } from '../services/seedData.ts';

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

export async function initDatabase(): Promise<ClinicDatabase> {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (mongoUri) {
    try {
      await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 5000,
      });
      storageMode = 'mongodb';
      console.log('[ClinicNova DB] Connected to MongoDB via Mongoose.');
    } catch (err) {
      console.warn(
        '[ClinicNova DB] Could not connect to MONGODB_URI; falling back to persistent local JSON store.',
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
  const snapshot = JSON.stringify(memoryDb, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    await fs.promises.writeFile(tmpFile, snapshot, 'utf-8');
    await fs.promises.rename(tmpFile, DB_FILE);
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
