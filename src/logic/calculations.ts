import type { Database } from 'sql.js';
import type { CalcReturnResult, DashboardData } from '../types';
import { D, D0, D365, D100 } from '../utils/decimal';
import { today, addDays } from '../utils/date';
import { toCny, getRateMapFromDB, getUsedForeignCurrencies } from './currency';
import { getAllAccounts } from '../models/account';
import { getAllHoldings } from '../models/holding';
import { getSetting } from '../models/settings';
import { rowToObject } from '../models/helpers';

/**
 * Calculate actual annual return% and deviation.
 * Ported from models.py _calc_return().
 * Returns nulls for cash-management holdings.
 */
export function calcReturn(
  effectivePrincipal: string,
  actualAmount: string,
  startDate: string,
  endDate: string,
  expectedAnnualReturn?: string,
  holdingType?: string,
  expMin?: string,
  expMax?: string,
): CalcReturnResult {
  // Skip for cash-management
  if (holdingType === '现金管理') {
    return { actualAnnual: null, deviation: null, zone: null };
  }

  try {
    const p = D(effectivePrincipal);
    const a = D(actualAmount);
    const s = new Date(startDate);
    const e = new Date(endDate);
    const days = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    if (days <= 0 || p.lte(0)) return { actualAnnual: null, deviation: null, zone: null };

    const daysD = D(days);
    const actualAnnual = a.minus(p).div(p).div(daysD).mul(D365).mul(D100).toDecimalPlaces(2).toNumber();

    let deviation: number | null = null;
    if (expectedAnnualReturn) {
      deviation = D(actualAnnual).minus(D(expectedAnnualReturn)).toDecimalPlaces(2).toNumber();
    }

    let zone: 'below' | 'within' | 'above' | null = null;
    if (holdingType === '结构性存款' && expMin && expMax) {
      const lo = D(expMin);
      const hi = D(expMax);
      const av = D(actualAnnual);
      if (av.lt(lo)) zone = 'below';
      else if (av.lte(hi)) zone = 'within';
      else zone = 'above';
    }

    return { actualAnnual, deviation, zone };
  } catch {
    return { actualAnnual: null, deviation: null, zone: null };
  }
}

/**
 * Build dashboard aggregation data.
 * Ported from models.py get_dashboard_data().
 */
export function getDashboardData(db: Database): DashboardData {
  const rateMap = getRateMapFromDB(db);

  // Missing rates warning
  const usedCurrencies = getUsedForeignCurrencies(db);
  const missingRates: string[] = [];
  for (const c of usedCurrencies) {
    const pair = `${c}/CNY`;
    if (!rateMap.has(pair)) missingRates.push(pair);
  }

  const accounts = getAllAccounts();
  const holdings = getAllHoldings();

  const waterlineStr = getSetting('waterline', '10000');
  const waterline = D(waterlineStr);

  const todayStr = today();
  const sevenDaysStr = addDays(todayStr, 7);

  // Totals
  const totalBalanceCny = accounts.reduce(
    (sum, a) => sum.plus(toCny(a.balance, a.currency, rateMap)), D0
  );
  const totalHoldingCny = holdings.reduce(
    (sum, h) => sum.plus(toCny(h.principal, h.currency, rateMap)), D0
  );
  const totalCny = totalBalanceCny.plus(totalHoldingCny);

  // Free vs locked
  const freeCashCny = holdings
    .filter((h) => h.holding_type === '现金管理')
    .reduce((sum, h) => sum.plus(toCny(h.principal, h.currency, rateMap)), D0);
  const freeCny = totalBalanceCny.plus(freeCashCny);
  const lockedCny = totalCny.minus(freeCny);
  const exceedWaterline = freeCny.gt(waterline) ? freeCny.minus(waterline) : D0;

  // By platform
  const accPlatform = new Map<number, string>();
  for (const a of accounts) accPlatform.set(a.id, a.platform);
  const platformMap = new Map<string, ReturnType<typeof D>>();
  for (const a of accounts) {
    const amt = toCny(a.balance, a.currency, rateMap);
    platformMap.set(a.platform, (platformMap.get(a.platform) ?? D0).plus(amt));
  }
  for (const h of holdings) {
    const platform = accPlatform.get(h.account_id) ?? '';
    const amt = toCny(h.principal, h.currency, rateMap);
    platformMap.set(platform, (platformMap.get(platform) ?? D0).plus(amt));
  }
  const byPlatform = Array.from(platformMap.entries())
    .map(([platform, amt]) => ({ platform, amountCny: amt.toString() }))
    .sort((a, b) => D(b.amountCny).minus(D(a.amountCny)).toNumber());

  // By currency
  const currencyOrig = new Map<string, ReturnType<typeof D>>();
  for (const a of accounts) {
    const cur = a.currency;
    const amt = D(a.balance);
    currencyOrig.set(cur, (currencyOrig.get(cur) ?? D0).plus(amt));
  }
  for (const h of holdings) {
    const cur = h.currency;
    const amt = D(h.principal);
    currencyOrig.set(cur, (currencyOrig.get(cur) ?? D0).plus(amt));
  }
  const byCurrency = Array.from(currencyOrig.entries())
    .map(([currency, amt]) => ({
      currency,
      amountOrig: amt.toString(),
      amountCny: toCny(amt.toString(), currency, rateMap).toString(),
    }))
    .sort((a, b) => D(b.amountCny).minus(D(a.amountCny)).toNumber());

  // Upcoming & overdue
  const upcomings = holdings.filter(
    (h) =>
      h.end_date &&
      h.end_date >= todayStr &&
      h.end_date <= sevenDaysStr &&
      h.status === '持有中'
  );
  const upcomingCount = upcomings.length;
  const upcomingTotalCny = upcomings
    .reduce((sum, h) => sum.plus(toCny(h.principal, h.currency, rateMap)), D0)
    .toString();
  const overdues = holdings.filter(
    (h) => h.end_date && h.end_date < todayStr && h.status === '已到期'
  );
  const overdueCount = overdues.length;

  return {
    totalCny: totalCny.toString(),
    freeCny: freeCny.toString(),
    lockedCny: lockedCny.toString(),
    totalBalanceCny: totalBalanceCny.toString(),
    totalHoldingCny: totalHoldingCny.toString(),
    byPlatform,
    byCurrency,
    upcomingCount,
    upcomingTotalCny,
    overdueCount,
    waterline: waterlineStr,
    exceedWaterline: exceedWaterline.toString(),
    missingRates,
  };
}
