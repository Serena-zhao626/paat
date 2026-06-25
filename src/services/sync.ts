import { getDBOrThrow } from '../db/connection';
import { importAllData } from '../importExport/jsonImport';
import { exportAllData } from '../importExport/jsonExport';
import { sha256 } from '../utils/crypto';

const SYNC_CONFIG_KEY = 'paat_sync_config';
const SYNC_VERSION_KEY = 'paat_sync_version';

interface SyncConfig {
  workerUrl: string;
  tokenHash: string;
}

interface SyncBlob {
  version: number;
  updated_at: string;
  blob: string;
}

interface PutResponse {
  version: number;
  ok: boolean;
}

interface ConflictResponse {
  error: string;
  remoteVersion: number;
  yourBaseVersion: number;
  message: string;
}

export interface SyncState {
  configured: boolean;
  workerUrl: string;
  syncVersion: number;
  localDirty: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

// ── Config management ──

function readConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveConfig(config: SyncConfig): void {
  localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
}

export function getSyncConfig(): SyncConfig | null {
  return readConfig();
}

export async function configureSync(workerUrl: string, password: string): Promise<SyncConfig> {
  const hash = await sha256(password);
  const config: SyncConfig = {
    workerUrl: workerUrl.replace(/\/$/, ''),
    tokenHash: hash,
  };
  saveConfig(config);
  return config;
}

export function clearSyncConfig(): void {
  localStorage.removeItem(SYNC_CONFIG_KEY);
  setSyncVersion(0);
  setLastSyncAt(null);
}

// ── Version tracking ──

export function getSyncVersion(): number {
  const raw = localStorage.getItem(SYNC_VERSION_KEY);
  return raw ? parseInt(raw, 10) : 0;
}

function setSyncVersion(v: number): void {
  localStorage.setItem(SYNC_VERSION_KEY, String(v));
}

// ── Dirty tracking ──

let dirty = false;

export function markSyncDirty(): void {
  dirty = true;
}

export function isSyncDirty(): boolean {
  return dirty;
}

function clearDirty(): void {
  dirty = false;
}

export function setSyncDirty(v: boolean): void {
  dirty = v;
}

// ── Last sync timestamp ──

function getLastSyncAt(): string | null {
  return localStorage.getItem('paat_last_sync_at');
}

function setLastSyncAt(ts: string | null): void {
  if (ts) {
    localStorage.setItem('paat_last_sync_at', ts);
  } else {
    localStorage.removeItem('paat_last_sync_at');
  }
}

// ── Base64 (Uint8Array ↔ string, chunked to avoid stack overflow) ──

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ── Blob encoding (JSON data → base64) ──

function dbToBlob(): string {
  const data = exportAllData(getDBOrThrow());
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  return uint8ToBase64(bytes);
}

function blobToDb(blobStr: string): void {
  const bytes = base64ToUint8(blobStr);
  const json = new TextDecoder().decode(bytes);
  const data = JSON.parse(json);
  importAllData(getDBOrThrow(), data);
}

// ── API helpers ──

function headers(config: SyncConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-PAAT-Token': config.tokenHash,
  };
}

export async function pullBlob(): Promise<SyncBlob | null> {
  const config = readConfig();
  if (!config) throw new Error('Sync not configured');

  const resp = await fetch(`${config.workerUrl}/api/sync/blob`, {
    method: 'GET',
    headers: headers(config),
  });

  if (resp.status === 404) return null;
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(err.error || `HTTP ${resp.status}`);
  }

  return (await resp.json()) as SyncBlob;
}

export async function checkRemoteVersion(): Promise<{ version: number; updated_at: string } | null> {
  const config = readConfig();
  if (!config) return null;

  try {
    const resp = await fetch(`${config.workerUrl}/api/sync/blob`, {
      method: 'GET',
      headers: headers(config),
    });
    if (resp.status === 404) return null;
    if (!resp.ok) return null;
    const data = await resp.json();
    return { version: data.version, updated_at: data.updated_at };
  } catch {
    return null;
  }
}

export async function pushBlob(): Promise<number> {
  const config = readConfig();
  if (!config) throw new Error('Sync not configured');

  console.log('[paat-sync] token hash:', config.tokenHash, 'length:', config.tokenHash.length);

  const baseVersion = getSyncVersion();
  const blob = dbToBlob();

  const resp = await fetch(`${config.workerUrl}/api/sync/blob`, {
    method: 'PUT',
    headers: headers(config),
    body: JSON.stringify({ baseVersion, blob }),
  });

  if (resp.status === 409) {
    const conflict: ConflictResponse = await resp.json();
    throw new ConflictError(conflict);
  }

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(err.error || `HTTP ${resp.status}`);
  }

  const result: PutResponse = await resp.json();
  return result.version;
}

export class ConflictError extends Error {
  remoteVersion: number;
  yourBaseVersion: number;

  constructor(conflict: ConflictResponse) {
    super(conflict.message);
    this.name = 'ConflictError';
    this.remoteVersion = conflict.remoteVersion;
    this.yourBaseVersion = conflict.yourBaseVersion;
  }
}

// ── High-level sync operations ──

let cachedRemoteBlob: SyncBlob | null = null;

export function getCachedRemoteBlob(): SyncBlob | null {
  return cachedRemoteBlob;
}

export async function syncPull(): Promise<{
  action: 'none' | 'imported' | 'conflict';
  remoteVersion?: number;
  updatedAt?: string;
}> {
  const config = readConfig();
  if (!config) return { action: 'none' };

  const remote = await pullBlob();
  if (!remote) {
    cachedRemoteBlob = null;
    return { action: 'none' };
  }

  cachedRemoteBlob = remote;
  const localVersion = getSyncVersion();

  if (remote.version <= localVersion) {
    return { action: 'none' };
  }

  if (isSyncDirty()) {
    return {
      action: 'conflict',
      remoteVersion: remote.version,
      updatedAt: remote.updated_at,
    };
  }

  blobToDb(remote.blob);
  setSyncVersion(remote.version);
  setLastSyncAt(new Date().toISOString());
  clearDirty();
  return {
    action: 'imported',
    remoteVersion: remote.version,
    updatedAt: remote.updated_at,
  };
}

export async function resolveConflictUseRemote(): Promise<void> {
  if (!cachedRemoteBlob) throw new Error('No cached remote blob');
  blobToDb(cachedRemoteBlob.blob);
  setSyncVersion(cachedRemoteBlob.version);
  setLastSyncAt(new Date().toISOString());
  clearDirty();
  cachedRemoteBlob = null;
}

export async function resolveConflictUseLocal(): Promise<void> {
  const newVersion = await pushBlob();
  setSyncVersion(newVersion);
  setLastSyncAt(new Date().toISOString());
  clearDirty();
  cachedRemoteBlob = null;
}

export async function syncPush(): Promise<{ ok: boolean; version?: number; error?: string }> {
  try {
    const newVersion = await pushBlob();
    setSyncVersion(newVersion);
    setLastSyncAt(new Date().toISOString());
    clearDirty();
    return { ok: true, version: newVersion };
  } catch (e) {
    if (e instanceof ConflictError) {
      return { ok: false, error: 'conflict' };
    }
    return { ok: false, error: (e as Error).message };
  }
}

export function getSyncState(): SyncState {
  const config = readConfig();
  return {
    configured: !!config,
    workerUrl: config?.workerUrl ?? '',
    syncVersion: getSyncVersion(),
    localDirty: isSyncDirty(),
    lastSyncAt: getLastSyncAt(),
    lastError: null,
  };
}
