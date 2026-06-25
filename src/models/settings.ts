import type { Database } from 'sql.js';
import { getDBOrThrow, markDirty } from '../db/connection';

export function getSetting(key: string, defaultVal = ''): string {
  const db = getDBOrThrow();
  try {
    const rows = db.exec('SELECT value FROM settings WHERE key = ?', [key]);
    if (rows.length && rows[0].values.length) {
      return rows[0].values[0]![0] as string;
    }
  } catch { /* table may not exist yet */ }
  return defaultVal;
}

export function setSetting(key: string, value: string): void {
  const db = getDBOrThrow();
  db.run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value]
  );
  markDirty();
}
