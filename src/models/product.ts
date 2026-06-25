import type { Product } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';
import { rowToObject } from './helpers';
import { today } from '../utils/date';

export function getAllProducts(): Product[] {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM product ORDER BY entry_date DESC, id DESC');
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<Product>(cols, row));
}

export function getProduct(id: number): Product | null {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM product WHERE id = ?', [id]);
  if (!rows.length || !rows[0].values.length) return null;
  return rowToObject<Product>(rows[0].columns as string[], rows[0].values[0]!);
}

export function createProduct(
  name: string, issuer: string, productType: string, riskLevel: string,
  termDays: number, expectedAnnualReturn: string | null,
  expectedReturnMin: string | null, expectedReturnMax: string | null,
  capitalProtected: number, minPurchase: string | null,
): number {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run(
    `INSERT INTO product (name, issuer, product_type, risk_level, term_days,
      expected_annual_return, expected_return_min, expected_return_max,
      capital_protected, min_purchase, entry_date, still_available, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [name, issuer, productType, riskLevel, termDays,
     expectedAnnualReturn, expectedReturnMin, expectedReturnMax,
     capitalProtected, minPurchase, today(), now]
  );
  markDirty();
  const r = db.exec('SELECT last_insert_rowid()');
  return r[0]!.values[0]![0] as number;
}

export function updateProduct(
  id: number, name: string, issuer: string, productType: string, riskLevel: string,
  termDays: number, expectedAnnualReturn: string | null,
  expectedReturnMin: string | null, expectedReturnMax: string | null,
  capitalProtected: number, minPurchase: string | null,
): void {
  const db = getDBOrThrow();
  db.run(
    `UPDATE product SET name=?, issuer=?, product_type=?, risk_level=?, term_days=?,
     expected_annual_return=?, expected_return_min=?, expected_return_max=?,
     capital_protected=?, min_purchase=?
     WHERE id=?`,
    [name, issuer, productType, riskLevel, termDays,
     expectedAnnualReturn, expectedReturnMin, expectedReturnMax,
     capitalProtected, minPurchase, id]
  );
  markDirty();
}

export function deleteProduct(id: number): void {
  const db = getDBOrThrow();
  db.run('DELETE FROM product WHERE id = ?', [id]);
  markDirty();
}

export function setProductAvailable(id: number, available: number): void {
  const db = getDBOrThrow();
  db.run('UPDATE product SET still_available = ? WHERE id = ?', [available, id]);
  markDirty();
}
