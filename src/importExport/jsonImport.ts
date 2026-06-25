import type { Database } from 'sql.js';
import { getDBOrThrow, markDirty } from '../db/connection';

const EXPECTED_TABLES = ['account', 'holding', 'disposition', 'product', 'cashflow_event', 'exchange_rate', 'allocation_plan', 'allocation_item', 'settings'];

export interface ImportPreview {
  tablesFound: string[];
  totalRows: number;
  valid: boolean;
  errors: string[];
}

export function validateImportData(data: unknown): ImportPreview {
  const errors: string[] = [];
  if (!data || typeof data !== 'object') {
    errors.push('无效的 JSON 格式：需要对象');
    return { tablesFound: [], totalRows: 0, valid: false, errors };
  }

  const obj = data as Record<string, unknown>;
  const tablesFound: string[] = [];
  let totalRows = 0;

  for (const table of EXPECTED_TABLES) {
    if (table in obj && Array.isArray(obj[table])) {
      const arr = obj[table] as unknown[];
      if (arr.length > 0) {
        tablesFound.push(table);
        totalRows += arr.length;
      }
    }
  }

  if (tablesFound.length === 0) {
    errors.push('未检测到任何数据表');
  }

  return { tablesFound, totalRows, valid: errors.length === 0, errors };
}

export function importAllData(db: Database, data: Record<string, unknown[]>): void {
  db.run('PRAGMA foreign_keys = OFF');

  // Clear all tables
  for (const table of EXPECTED_TABLES) {
    try { db.run(`DELETE FROM ${table}`); } catch {}
  }

  // Insert data
  for (const table of EXPECTED_TABLES) {
    const rows = data[table];
    if (!rows || !Array.isArray(rows) || rows.length === 0) continue;

    const first = rows[0] as Record<string, unknown>;
    const columns = Object.keys(first);
    const placeholders = columns.map(() => '?').join(', ');
    const colNames = columns.join(', ');

    for (const row of rows) {
      const r = row as Record<string, unknown>;
      const values = columns.map((c) => (r[c] !== undefined ? r[c] : null));
      db.run(`INSERT INTO ${table} (${colNames}) VALUES (${placeholders})`, values as any[]);
    }
  }

  db.run('PRAGMA foreign_keys = ON');
  markDirty();
}

export async function readJSONFile(file: File): Promise<Record<string, unknown[]>> {
  const text = await file.text();
  const data = JSON.parse(text);
  return data;
}
