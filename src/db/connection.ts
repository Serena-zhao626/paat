import initSqlJs from 'sql.js';
import type { Database, SqlJsStatic } from 'sql.js';
import { SCHEMA_SQL } from './schema';
import { migrate } from './migrations';
import { autoExpireHoldings } from '../models/holding';

const DB_FILENAME = 'paat.db';
const PERSIST_DELAY_MS = 500;

interface StorageBackend {
  save(data: Uint8Array): Promise<void>;
  load(): Promise<Uint8Array | null>;
}

let SQL: SqlJsStatic | null = null;
let db: Database | null = null;
let storage: StorageBackend | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;

// ── OPFS backend (Chrome/Edge, secure context only) ──

async function createOPFSBackend(): Promise<StorageBackend | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle(DB_FILENAME, { create: true });
    return {
      async save(data) {
        const writable = await fileHandle.createWritable();
        await writable.write(data as unknown as FileSystemWriteChunkType);
        await writable.close();
      },
      async load() {
        try {
          const file = await fileHandle.getFile();
          if (file.size === 0) return null;
          const buf = await file.arrayBuffer();
          return new Uint8Array(buf);
        } catch {
          return null;
        }
      },
    };
  } catch {
    return null;
  }
}

// ── IndexedDB backend (universal fallback: Safari, Firefox, iOS) ──

function createIDBBackend(): Promise<StorageBackend> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('paat-db', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('files');
    };
    request.onsuccess = () => {
      const idb = request.result;
      resolve({
        async save(data) {
          return new Promise((res, rej) => {
            const tx = idb.transaction('files', 'readwrite');
            tx.objectStore('files').put(data, DB_FILENAME);
            tx.oncomplete = () => res();
            tx.onerror = () => rej(tx.error);
          });
        },
        async load() {
          return new Promise((res, rej) => {
            const tx = idb.transaction('files', 'readonly');
            const req = tx.objectStore('files').get(DB_FILENAME);
            req.onsuccess = () => res(req.result ?? null);
            req.onerror = () => rej(req.error);
          });
        },
      });
    };
    request.onerror = () => reject(request.error);
  });
}

async function getStorage(): Promise<StorageBackend> {
  const opfs = await createOPFSBackend();
  if (opfs) return opfs;
  return createIDBBackend();
}

// ── Public API ──

export async function loadDatabase(): Promise<Database> {
  if (db) return db;

  SQL = await initSqlJs({ locateFile: (f: string) => `/${f}` });
  storage = await getStorage();

  const fileData = await storage.load();
  if (fileData && fileData.byteLength > 0) {
    db = new SQL.Database(fileData);
  } else {
    db = new SQL.Database();
    db.run(SCHEMA_SQL);
  }

  db.run('PRAGMA foreign_keys = ON');
  migrate(db);
  autoExpireHoldings(db);

  if (navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {});
  }

  return db;
}

export function getDB(): Database | null {
  return db;
}

export function getDBOrThrow(): Database {
  if (!db) throw new Error('Database not loaded');
  return db;
}

type DirtyListener = () => void;
const dirtyListeners: DirtyListener[] = [];

export function onDirty(listener: DirtyListener): () => void {
  dirtyListeners.push(listener);
  return () => {
    const idx = dirtyListeners.indexOf(listener);
    if (idx >= 0) dirtyListeners.splice(idx, 1);
  };
}

export function markDirty(): void {
  dirty = true;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => persistDB(), PERSIST_DELAY_MS);
  for (const fn of dirtyListeners) fn();
}

export async function persistDB(): Promise<void> {
  if (!db || !storage) return;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  dirty = false;
  await storage.save(db.export());
}

export async function flushAndClose(): Promise<void> {
  await persistDB();
  if (db) {
    db.close();
    db = null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    persistDB();
  });
}
