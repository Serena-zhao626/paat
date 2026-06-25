import type { Database } from 'sql.js';
import type { ExchangeRate } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';

export function getAllExchangeRates(): ExchangeRate[] {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM exchange_rate ORDER BY currency_pair');
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => {
    const obj: Record<string, unknown> = {};
    cols.forEach((c, i) => (obj[c] = row[i]));
    return obj as unknown as ExchangeRate;
  });
}

export function upsertExchangeRate(currencyPair: string, rate: string): void {
  const db = getDBOrThrow();
  const todayStr = new Date().toISOString().slice(0, 10);
  db.run(
    'INSERT INTO exchange_rate (currency_pair, rate, updated_date) VALUES (?, ?, ?) ON CONFLICT(currency_pair) DO UPDATE SET rate = excluded.rate, updated_date = excluded.updated_date',
    [currencyPair, rate, todayStr]
  );
  markDirty();
}

export function getRateMap(db: Database): Map<string, string> {
  const map = new Map<string, string>();
  const rows = db.exec('SELECT currency_pair, rate FROM exchange_rate');
  if (!rows.length) return map;
  for (const row of rows[0].values) {
    map.set(row[0] as string, row[1] as string);
  }
  return map;
}
