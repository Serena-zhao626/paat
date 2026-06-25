import type { AllocationPlan, AllocationItem } from '../types';
import { getDBOrThrow, markDirty } from '../db/connection';
import { rowToObject } from './helpers';
import { D } from '../utils/decimal';
import { addDays, today as todayFn } from '../utils/date';
import { toCny, getRateMapFromDB } from '../logic/currency';

// ═══ Plans ═══

export function getAllPlans(): AllocationPlan[] {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM allocation_plan ORDER BY created_at DESC');
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<AllocationPlan>(cols, row));
}

export function getPlan(id: number): AllocationPlan | null {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM allocation_plan WHERE id = ?', [id]);
  if (!rows.length || !rows[0].values.length) return null;
  return rowToObject<AllocationPlan>(rows[0].columns as string[], rows[0].values[0]!);
}

export function createPlan(name: string, notes?: string): number {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run(
    'INSERT INTO allocation_plan (name, notes, created_at, updated_at) VALUES (?, ?, ?, ?)',
    [name, notes ?? null, now, now]
  );
  markDirty();
  const r = db.exec('SELECT last_insert_rowid()');
  return r[0]!.values[0]![0] as number;
}

export function updatePlan(id: number, name: string, notes?: string): void {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  db.run('UPDATE allocation_plan SET name = ?, notes = ?, updated_at = ? WHERE id = ?', [name, notes ?? null, now, id]);
  markDirty();
}

export function deletePlan(id: number): void {
  const db = getDBOrThrow();
  db.run('DELETE FROM allocation_item WHERE plan_id = ?', [id]);
  db.run('DELETE FROM allocation_plan WHERE id = ?', [id]);
  markDirty();
}

// ═══ Items ═══

export function getItemsByPlan(planId: number): AllocationItem[] {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM allocation_item WHERE plan_id = ? ORDER BY id', [planId]);
  if (!rows.length) return [];
  const cols = rows[0].columns as string[];
  return rows[0].values.map((row) => rowToObject<AllocationItem>(cols, row));
}

export function getItem(id: number): AllocationItem | null {
  const db = getDBOrThrow();
  const rows = db.exec('SELECT * FROM allocation_item WHERE id = ?', [id]);
  if (!rows.length || !rows[0].values.length) return null;
  return rowToObject<AllocationItem>(rows[0].columns as string[], rows[0].values[0]!);
}

export function createItem(
  planId: number,
  productName: string,
  platform: string,
  investAmount: string,
  currency: string,
  expectedAnnualReturn: string,
  termDays: number,
  productSubtype: string,
  riskLevel: string,
  startDate?: string,
  notes?: string,
): number {
  const db = getDBOrThrow();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const start = startDate || todayFn();
  const end = termDays > 0 ? addDays(start, termDays) : null;
  db.run(
    `INSERT INTO allocation_item (plan_id, product_name, platform, invest_amount, currency,
      expected_annual_return, term_days, product_subtype, risk_level, start_date, end_date, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [planId, productName, platform, investAmount, currency,
     expectedAnnualReturn, termDays, productSubtype, riskLevel, start, end, notes ?? null, now]
  );
  markDirty();
  const r = db.exec('SELECT last_insert_rowid()');
  return r[0]!.values[0]![0] as number;
}

export function updateItem(
  id: number,
  productName: string,
  platform: string,
  investAmount: string,
  currency: string,
  expectedAnnualReturn: string,
  termDays: number,
  productSubtype: string,
  riskLevel: string,
  startDate?: string,
  notes?: string,
): void {
  const db = getDBOrThrow();
  const start = startDate || todayFn();
  const end = termDays > 0 ? addDays(start, termDays) : null;
  db.run(
    `UPDATE allocation_item SET product_name=?, platform=?, invest_amount=?, currency=?,
     expected_annual_return=?, term_days=?, product_subtype=?, risk_level=?, start_date=?, end_date=?, notes=?
     WHERE id=?`,
    [productName, platform, investAmount, currency,
     expectedAnnualReturn, termDays, productSubtype, riskLevel, start, end, notes ?? null, id]
  );
  markDirty();
}

export function deleteItem(id: number): void {
  const db = getDBOrThrow();
  db.run('DELETE FROM allocation_item WHERE id = ?', [id]);
  markDirty();
}

// ═══ Plan summary (computed) ═══

export function getPlanSummary(planId: number): {
  totalInvestCny: string;
  totalExpectedReturn: string;
  weightedReturn: string;
  itemCount: number;
  byPlatform: { platform: string; amountCny: string }[];
  byRisk: { risk: string; amountCny: string }[];
} {
  const items = getItemsByPlan(planId);
  const rateMap = getRateMapFromDB(getDBOrThrow());
  let totalInvestCny = D(0);
  let totalExpectedReturn = D(0);
  let weightedReturnSum = D(0);
  const platMap = new Map<string, ReturnType<typeof D>>();
  const riskMap = new Map<string, ReturnType<typeof D>>();

  for (const item of items) {
    const investCny = toCny(item.invest_amount, item.currency, rateMap);
    totalInvestCny = totalInvestCny.plus(investCny);

    const daysD = D(item.term_days);
    const ret = investCny.times(D(item.expected_annual_return)).div(100).times(daysD).div(365);
    totalExpectedReturn = totalExpectedReturn.plus(ret);

    weightedReturnSum = weightedReturnSum.plus(investCny.times(D(item.expected_annual_return)));

    const prevPlat = platMap.get(item.platform) ?? D(0);
    platMap.set(item.platform, prevPlat.plus(investCny));
    const prevRisk = riskMap.get(item.risk_level) ?? D(0);
    riskMap.set(item.risk_level, prevRisk.plus(investCny));
  }

  const weightedReturn = totalInvestCny.gt(0)
    ? weightedReturnSum.div(totalInvestCny).toString()
    : '0';

  return {
    totalInvestCny: totalInvestCny.toString(),
    totalExpectedReturn: totalExpectedReturn.toString(),
    weightedReturn,
    itemCount: items.length,
    byPlatform: Array.from(platMap.entries()).map(([platform, amt]) => ({ platform, amountCny: amt.toString() })),
    byRisk: Array.from(riskMap.entries()).map(([risk, amt]) => ({ risk, amountCny: amt.toString() })),
  };
}

/** Estimated return for a single item (in the item's original currency).
 *  For cash-management products (term_days=0), returns 0 since there's no fixed end date. */
export function estimateItemReturn(item: AllocationItem): string {
  const p = D(item.invest_amount);
  const r = D(item.expected_annual_return);
  const d = D(item.term_days);
  return p.times(r).div(100).times(d).div(365).toFixed(2);
}

/** Estimated return for any number of days (used for multi-period projections) */
export function estimateReturnForDays(investAmount: string, expectedAnnualReturn: string, days: number): string {
  const p = D(investAmount);
  const r = D(expectedAnnualReturn);
  return p.times(r).div(100).times(days).div(365).toFixed(2);
}

/** Build multi-period return projections for a product (especially useful for cash-management) */
export function multiPeriodProjection(investAmount: string, expectedAnnualReturn: string, periods: number[]): { days: number; returnAmount: string }[] {
  return periods.map((days) => ({
    days,
    returnAmount: estimateReturnForDays(investAmount, expectedAnnualReturn, days),
  }));
}

/** Execute an allocation item → create a real holding */
export function executeItem(itemId: number, accountId: number): number {
  const db = getDBOrThrow();
  const item = getItem(itemId);
  if (!item) throw new Error('配置项不存在');

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

  // Determine holding_type from risk_level / term
  let holdingType: string;
  if (item.term_days === 0) {
    holdingType = '现金管理';
  } else if (item.risk_level === 'PR1' && item.term_days <= 180) {
    holdingType = '结构性存款';
  } else {
    holdingType = '定期理财';
  }

  db.run(
    `INSERT INTO holding (account_id, product_name, holding_type, principal, currency,
      expected_annual_return, start_date, end_date, status, risk_level, reason, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '持有中', ?, ?, ?, ?)`,
    [
      accountId, item.product_name, holdingType, item.invest_amount, item.currency,
      item.expected_annual_return, item.start_date ?? now, item.end_date,
      item.risk_level, item.notes, now, now,
    ]
  );

  const r = db.exec('SELECT last_insert_rowid()');
  const holdingId = r[0]!.values[0]![0] as number;

  // Update item status
  db.run("UPDATE allocation_item SET status = '已执行', converted_holding_id = ? WHERE id = ?", [holdingId, itemId]);

  // Deduct from account balance
  const accRows = db.exec('SELECT balance FROM account WHERE id = ?', [accountId]);
  if (accRows.length && accRows[0].values.length) {
    const currentBalance = D(String(accRows[0].values[0]![0]));
    const newBalance = currentBalance.minus(D(item.invest_amount));
    db.run('UPDATE account SET balance = ?, updated_at = ? WHERE id = ?', [newBalance.toString(), now, accountId]);
  }

  markDirty();
  return holdingId;
}

/** Revert an executed item back to '计划中' — deletes the created holding */
export function revertExecution(itemId: number): void {
  const db = getDBOrThrow();
  const item = getItem(itemId);
  if (!item) throw new Error('配置项不存在');
  if (!item.converted_holding_id) throw new Error('该配置项未转为持仓');

  // Get holding info before deleting (account_id + principal)
  const holdRows = db.exec('SELECT account_id, principal FROM holding WHERE id = ?', [item.converted_holding_id]);
  let accountId: number | null = null;
  let principal: string | null = null;
  if (holdRows.length && holdRows[0].values.length) {
    accountId = holdRows[0].values[0]![0] as number;
    principal = holdRows[0].values[0]![1] as string;
  }

  db.run('DELETE FROM holding WHERE id = ?', [item.converted_holding_id]);
  db.run("UPDATE allocation_item SET status = '计划中', converted_holding_id = NULL WHERE id = ?", [itemId]);

  // Restore account balance
  if (accountId && principal) {
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const accRows = db.exec('SELECT balance FROM account WHERE id = ?', [accountId]);
    if (accRows.length && accRows[0].values.length) {
      const currentBalance = D(String(accRows[0].values[0]![0]));
      const newBalance = currentBalance.plus(D(principal));
      db.run('UPDATE account SET balance = ?, updated_at = ? WHERE id = ?', [newBalance.toString(), now, accountId]);
    }
  }

  markDirty();
}

/** Batch set invest_amount for all items in a plan */
export function batchSetAmount(planId: number, amount: string): void {
  const db = getDBOrThrow();
  db.run('UPDATE allocation_item SET invest_amount = ? WHERE plan_id = ?', [amount, planId]);
  markDirty();
}
