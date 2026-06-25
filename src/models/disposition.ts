import type { DispositionJoined, Disposition, Holding } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';
import { rowToObject } from './helpers';
import { calcReturn } from '../logic/calculations';
import { isoTimestamp } from '../utils/date';
import { D } from '../utils/decimal';

export function getAllDispositions(): DispositionJoined[] {
  const db = getDBOrThrow();
  const rows = db.exec(`
    SELECT d.*, h.product_name, h.holding_type, h.principal, h.currency,
           h.expected_annual_return, h.start_date, h.end_date,
           h.expected_return_min, h.expected_return_max,
           a.name AS account_name, a.platform
    FROM disposition d
    JOIN holding h ON d.holding_id = h.id
    JOIN account a ON h.account_id = a.id
    ORDER BY d.disposition_date DESC, d.id DESC
  `);
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<DispositionJoined>(cols, row));
}

export function getDisposition(id: number): (Disposition & {
  product_name: string; holding_type: string; principal: string;
  currency: string; start_date: string;
}) | null {
  const db = getDBOrThrow();
  const rows = db.exec(
    `SELECT d.*, h.product_name, h.holding_type, h.principal, h.currency, h.start_date
     FROM disposition d JOIN holding h ON d.holding_id = h.id
     WHERE d.id = ?`, [id]
  );
  if (!rows.length || !rows[0].values.length) return null;
  return rowToObject(rows[0].columns as string[], rows[0].values[0]!) as any;
}

export function insertDisposition(
  holdingId: number,
  dispositionType: string,
  actualAmount: string,
  notes: string | null,
  dispositionDate: string,
  redeemAmount?: string | null
): void {
  const db = getDBOrThrow();

  // Fetch holding
  const hRows = db.exec('SELECT * FROM holding WHERE id = ?', [holdingId]);
  if (!hRows.length || !hRows[0].values.length) throw new Error('持仓不存在');
  const h = rowToObject<Holding>(hRows[0].columns as string[], hRows[0].values[0]!);

  // Calculate effective principal
  const effPrincipal = (dispositionType === '部分赎回' && redeemAmount)
    ? redeemAmount
    : h.principal;

  // Calculate return
  const result = calcReturn(
    effPrincipal, actualAmount, h.start_date, dispositionDate,
    h.expected_annual_return ?? undefined,
    h.holding_type,
    h.expected_return_min ?? undefined,
    h.expected_return_max ?? undefined
  );

  const isEarly = h.status === '提前赎回' ? 1 : 0;
  const now = isoTimestamp();

  // Insert disposition
  db.run(
    `INSERT INTO disposition (holding_id, disposition_type, is_early_redeem, redeem_amount,
                              actual_amount, actual_annual_return, deviation,
                              followup_holding_id, notes, disposition_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
    [
      holdingId,
      dispositionType,
      isEarly,
      redeemAmount ?? null,
      actualAmount,
      result.actualAnnual?.toString() ?? null,
      result.deviation?.toString() ?? null,
      notes?.trim() || null,
      dispositionDate,
      now,
    ]
  );

  // Handle partial redemption (方案B)
  if (dispositionType === '部分赎回' && redeemAmount) {
    const p = D(h.principal);
    const r = D(redeemAmount);
    const remaining = p.minus(r).toString();

    // Mark original as disposed
    db.run("UPDATE holding SET status = '已处置' WHERE id = ?", [holdingId]);

    // Create new holding for remaining principal
    db.run(
      `INSERT INTO holding (account_id, product_name, holding_type, product_id,
                            principal, currency, expected_annual_return,
                            expected_return_min, expected_return_max,
                            start_date, end_date, status, reason, risk_level, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '持有中', ?, ?, ?, ?)`,
      [
        h.account_id, h.product_name, h.holding_type, h.product_id,
        remaining, h.currency, h.expected_annual_return,
        h.expected_return_min, h.expected_return_max,
        h.start_date, h.end_date, h.reason, h.risk_level, now, now,
      ]
    );
  } else {
    // Mark holding as disposed
    db.run("UPDATE holding SET status = '已处置' WHERE id = ?", [holdingId]);
  }

  markDirty();
}
