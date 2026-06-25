import Decimal from 'decimal.js';

Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export const D = (val: string | number | Decimal): Decimal => new Decimal(val);
export const D0 = new Decimal(0);
export const D365 = new Decimal(365);
export const D100 = new Decimal(100);

export function decToString(d: Decimal): string {
  return d.toFixed(2);
}

export function strToDec(s: string | null | undefined): Decimal {
  if (!s) return new Decimal(0);
  return new Decimal(s);
}

export function fmtAmount(amount: string | Decimal): string {
  const d = typeof amount === 'string' ? new Decimal(amount) : amount;
  return d.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function fmtCny(d: Decimal): string {
  return `¥ ${fmtAmount(d)}`;
}

export function fmtPct(d: Decimal, total: Decimal): string {
  if (total.isZero()) return '0%';
  return `${d.div(total).mul(100).toFixed(0)}%`;
}
