import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { HitReport, RecallEntry, ScanResult, SignedIndexPack, SweepSession } from '../types';

interface BatchGuardDB extends DBSchema {
  packs: {
    key: string;
    value: SignedIndexPack;
  };
  entries: {
    key: string;
    value: RecallEntry;
    indexes: { 'by-normalized': string; 'by-canonical': string };
  };
  history: {
    key: string;
    value: ScanResult;
  };
  sweeps: {
    key: string;
    value: SweepSession;
  };
  reports: {
    key: string;
    value: HitReport;
  };
  meta: {
    key: string;
    value: { key: string; value: string };
  };
}

const DB_NAME = 'batchguard-offline-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<BatchGuardDB>> | null = null;

function getDb(): Promise<IDBPDatabase<BatchGuardDB>> {
  if (!dbPromise) {
    dbPromise = openDB<BatchGuardDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('packs')) {
          db.createObjectStore('packs', { keyPath: 'packId' });
        }
        if (!db.objectStoreNames.contains('entries')) {
          const store = db.createObjectStore('entries', { keyPath: 'id' });
          store.createIndex('by-normalized', 'normalizedBatch');
          store.createIndex('by-canonical', 'canonicalBatch');
        }
        if (!db.objectStoreNames.contains('history')) {
          db.createObjectStore('history', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sweeps')) {
          db.createObjectStore('sweeps', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('reports')) {
          db.createObjectStore('reports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveSignedPack(pack: SignedIndexPack): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['packs', 'entries'], 'readwrite');
  await tx.objectStore('packs').put(pack);
  const entryStore = tx.objectStore('entries');
  for (const entry of pack.entries) {
    await entryStore.put(entry);
  }
  await tx.done;
}

export async function getAllPacks(): Promise<SignedIndexPack[]> {
  const db = await getDb();
  const packs = await db.getAll('packs');
  return packs.sort((a, b) => a.version - b.version);
}

export async function getAllEntries(): Promise<RecallEntry[]> {
  const db = await getDb();
  return db.getAll('entries');
}

export async function saveScanResult(result: ScanResult): Promise<void> {
  const db = await getDb();
  await db.put('history', result);
}

export async function getRecentScans(limit = 30): Promise<ScanResult[]> {
  const db = await getDb();
  const all = await db.getAll('history');
  return all
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export async function saveSweepSession(session: SweepSession): Promise<void> {
  const db = await getDb();
  await db.put('sweeps', session);
}

export async function getAllSweepSessions(): Promise<SweepSession[]> {
  const db = await getDb();
  const all = await db.getAll('sweeps');
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteSweepSession(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('sweeps', id);
}

export async function saveHitReport(report: HitReport): Promise<void> {
  const db = await getDb();
  await db.put('reports', report);
}

export async function getAllHitReports(): Promise<HitReport[]> {
  const db = await getDb();
  const all = await db.getAll('reports');
  return all.sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
}

export async function resetAllLocalData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['packs', 'entries', 'history', 'sweeps', 'reports', 'meta'], 'readwrite');
  await Promise.all([
    tx.objectStore('packs').clear(),
    tx.objectStore('entries').clear(),
    tx.objectStore('history').clear(),
    tx.objectStore('sweeps').clear(),
    tx.objectStore('reports').clear(),
    tx.objectStore('meta').clear(),
  ]);
  await tx.done;
}
