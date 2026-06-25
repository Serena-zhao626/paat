import type { Database } from 'sql.js';
import type { Holding } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';
import { rowToObject } from './helpers';

export function getAllHoldings(): Holding[] {
  const db = getDBOrThrow();
  const rows = db.exec(
    `SELECT h.*, a.name AS account_name, a.platform AS account_platform
     FROM holding h JOIN account a ON h.account_id = a.id ORDER BY h.id`
  );
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<Holding>(cols, row));
}

export function getHolding(id: number): Holding | null {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM holding WHERE id = ?', [id]);
  if (!rows.length || !rows[0].values.length) return null;
  return rowToObject<Holding>(rows[0].columns as string[], rows[0].values[0]!);
}

export function createHolding(
  accountId: number, productName: string, holdingType: string,
  principal: string, currency: string, expectedAnnualReturn: string | null,
  startDate: string, endDate: string | null, riskLevel: string | null, reason: string | null,
): number {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const status = '持有中';
  db.run(
    `INSERT INTO holding (account_id, product_name, holding_type, principal, currency,
      expected_annual_return, start_date, end_date, status, risk_level, reason, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [accountId, productName, holdingType, principal, currency,
     expectedAnnualReturn, startDate, endDate, status, riskLevel, reason, now, now]
  );
  markDirty();
  const r = db.exec('SELECT last_insert_rowid()');
  return r[0]!.values[0]![0] as number;
}

export function updateHolding(
  id: number, accountId: number, productName: string, holdingType: string,
  principal: string, currency: string, expectedAnnualReturn: string | null,
  startDate: string, endDate: string | null, riskLevel: string | null, reason: string | null,
): void {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run(
    `UPDATE holding SET account_id=?, product_name=?, holding_type=?, principal=?,
     currency=?, expected_annual_return=?, start_date=?, end_date=?,
     risk_level=?, reason=?, updated_at=? WHERE id=?`,
    [accountId, productName, holdingType, principal, currency,
     expectedAnnualReturn, startDate, endDate, riskLevel, reason, now, id]
  );
  markDirty();
}

export function deleteHolding(id: number): void {
  const db = getDBOrThrow();
  db.run('DELETE FROM holding WHERE id = ?', [id]);
  markDirty();
}

export function countDispositionsForHolding(holdingId: number): number {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT COUNT(*) AS n FROM disposition WHERE holding_id = ?', [holdingId]);
  if (!rows.length || !rows[0].values.length) return 0;
  return rows[0].values[0]![0] as number;
}

export function autoExpireHoldings(db: Database): void {
  const todayIso = new Date().toISOString().slice(0, 10);
  db.run(
    "UPDATE holding SET status = '已到期', updated_at = datetime('now','localtime') WHERE status = '持有中' AND end_date IS NOT NULL AND end_date <= ?",
    [todayIso]
  );
}
