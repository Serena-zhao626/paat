import type { Database } from 'sql.js';
import { getDBOrThrow } from '../db/connection';

const ALL_TABLES = ['account', 'holding', 'disposition', 'product', 'cashflow_event', 'exchange_rate', 'allocation_plan', 'allocation_item', 'settings'];

export function exportAllData(db?: Database): Record<string, Record<string, unknown>[]> {
  const d = db ?? getDBOrThrow();
  const data: Record<string, Record<string, unknown>[]> = {};
  for (const table of ALL_TABLES) {
    try {
      const rows = d.exec(`SELECT * FROM ${table}`);
      if (rows.length) {
        const cols = rows[0].columns as string[];
        data[table] = rows[0].values.map((row) => {
          const obj: Record<string, unknown> = {};
          cols.forEach((c, i) => (obj[c] = row[i]));
          return obj;
        });
      } else {
        data[table] = [];
      }
    } catch {
      data[table] = [];
    }
  }
  return data;
}

export function downloadJSON(data: Record<string, unknown>): void {
  const todayStr = new Date().toISOString().slice(0, 10);
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup_${todayStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
