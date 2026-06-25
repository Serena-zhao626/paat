import type { Database } from 'sql.js';
import type { Product } from '../types';
import { getHolding } from '../models/holding';
import { getAllProducts } from '../models/product';
import { rowToObject } from '../models/helpers';
import { daysBetween } from '../utils/date';

/**
 * Find comparable products for a holding.
 * Criteria: term ±30 days, same or lower risk, still available.
 * Ported from models.py get_comparable_products().
 */
export function getComparableProducts(_db: Database, holdingId: number): Product[] {
  const h = getHolding(holdingId);
  if (!h || !h.end_date) return [];

  let holdingTerm: number;
  try {
    holdingTerm = daysBetween(h.start_date, h.end_date);
  } catch {
    return [];
  }

  const minTerm = holdingTerm - 30;
  const maxTerm = holdingTerm + 30;

  const riskLevels = ['PR1', 'PR2', 'PR3'];
  const maxRiskIdx = h.risk_level ? riskLevels.indexOf(h.risk_level) : 1;
  if (maxRiskIdx < 0) return [];
  const allowedRisks = riskLevels.slice(0, maxRiskIdx + 1);

  const allProducts = getAllProducts();
  return allProducts
    .filter(
      (p) =>
        p.still_available === 1 &&
        p.term_days >= minTerm &&
        p.term_days <= maxTerm &&
        allowedRisks.includes(p.risk_level)
    )
    .sort((a, b) => {
      const aVal = parseFloat(a.expected_annual_return ?? '0');
      const bVal = parseFloat(b.expected_annual_return ?? '0');
      return bVal - aVal;
    });
}
