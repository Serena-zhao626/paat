import type { Product } from '../types';
import { getDBOrThrow } from '../db/connection';
import { rowToObject } from './helpers';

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
