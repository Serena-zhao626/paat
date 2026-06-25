import type { CashflowEvent } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';
import { rowToObject } from './helpers';

export function getAllCashflowEvents(): CashflowEvent[] {
  const db = getDBOrThrow();
  const rows = db.exec(
    `SELECT c.*, a.name AS account_name
     FROM cashflow_event c LEFT JOIN account a ON c.account_id = a.id
     ORDER BY c.event_date DESC, c.id DESC`
  );
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<CashflowEvent>(cols, row));
}

export function createCashflowEvent(
  eventType: string, name: string, amount: string, currency: string,
  accountId: number | null, notes: string | null, isRecurring: number,
  cycle: string | null, eventDate: string,
): number {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run(
    `INSERT INTO cashflow_event (event_type, name, amount, currency, account_id, notes,
      is_recurring, cycle, event_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [eventType, name, amount, currency, accountId, notes, isRecurring, cycle, eventDate, now]
  );
  markDirty();
  const r = db.exec('SELECT last_insert_rowid()');
  return r[0]!.values[0]![0] as number;
}

export function updateCashflowEvent(
  id: number, eventType: string, name: string, amount: string, currency: string,
  accountId: number | null, notes: string | null, isRecurring: number,
  cycle: string | null, eventDate: string,
): void {
  const db = getDBOrThrow();
  db.run(
    `UPDATE cashflow_event SET event_type=?, name=?, amount=?, currency=?, account_id=?,
     notes=?, is_recurring=?, cycle=?, event_date=? WHERE id=?`,
    [eventType, name, amount, currency, accountId, notes, isRecurring, cycle, eventDate, id]
  );
  markDirty();
}

export function deleteCashflowEvent(id: number): void {
  const db = getDBOrThrow();
  db.run('DELETE FROM cashflow_event WHERE id = ?', [id]);
  markDirty();
}
