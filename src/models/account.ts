import type { Account } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';
import { rowToObject } from './helpers';

export function getAllAccounts(): Account[] {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM account ORDER BY id');
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<Account>(cols, row));
}

export function getAccount(id: number): Account | null {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM account WHERE id = ?', [id]);
  if (!rows.length || !rows[0].values.length) return null;
  return rowToObject<Account>(rows[0].columns as string[], rows[0].values[0]!);
}

export function createAccount(
  name: string, platform: string, accountType: string,
  currency: string, region: string, balance: string,
): number {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run(
    `INSERT INTO account (name, platform, account_type, currency, region, balance, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, platform, accountType, currency, region, balance, now, now]
  );
  markDirty();
  const r = db.exec('SELECT last_insert_rowid()');
  return r[0]!.values[0]![0] as number;
}

export function updateAccount(
  id: number, name: string, platform: string, accountType: string,
  currency: string, region: string, balance: string,
): void {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run(
    `UPDATE account SET name=?, platform=?, account_type=?, currency=?, region=?, balance=?, updated_at=? WHERE id=?`,
    [name, platform, accountType, currency, region, balance, now, id]
  );
  markDirty();
}

export function deleteAccount(id: number): void {
  const db = getDBOrThrow();
  db.run('DELETE FROM account WHERE id = ?', [id]);
  markDirty();
}
