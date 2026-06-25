import type { Database } from 'sql.js';
import { D, D0 } from '../utils/decimal';
import type { Decimal } from 'decimal.js';
import { getRateMap } from '../models/exchangeRate';

export function toCny(amountStr: string, currency: string, rateMap: Map<string, string>): Decimal {
  if (!amountStr) return D0;
  const amount = D(amountStr);
  if (currency === 'CNY') return amount;
  const pair = `${currency}/CNY`;
  const rate = rateMap.get(pair);
  return rate ? amount.mul(D(rate)) : D0;
}

export function getRateMapFromDB(db: Database): Map<string, string> {
  const map = new Map<string, string>();
  const rows = db.exec('SELECT currency_pair, rate FROM exchange_rate');
  if (!rows.length) return map;
  for (const row of rows[0].values) {
    map.set(row[0] as string, row[1] as string);
  }
  return map;
}

// Return set of currencies (excluding CNY) used across accounts and holdings
export function getUsedForeignCurrencies(db: Database): Set<string> {
  const currencies = new Set<string>();
  const rows1 = db.exec("SELECT DISTINCT currency FROM account WHERE currency != 'CNY'");
  if (rows1.length) {
    for (const row of rows1[0].values) currencies.add(row[0] as string);
  }
  const rows2 = db.exec("SELECT DISTINCT currency FROM holding WHERE currency != 'CNY'");
  if (rows2.length) {
    for (const row of rows2[0].values) currencies.add(row[0] as string);
  }
  return currencies;
}
