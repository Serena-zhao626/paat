import type { Database } from 'sql.js';
import type { TimelineEntry } from '../types';
import { getAllDispositions } from '../models/disposition';
import { getAllCashflowEvents } from '../models/cashflow';

/**
 * Build unified timeline from dispositions + cashflow events.
 * Ported from app.py build_timeline().
 */
export function buildTimeline(_db: Database, limit?: number): TimelineEntry[] {
  const timeline: TimelineEntry[] = [];

  for (const d of getAllDispositions()) {
    const dev = d.deviation;
    const ann = d.actual_annual_return;
    let detail: string;
    if (dev !== null && dev !== undefined) {
      const devNum = parseFloat(dev);
      detail = `年化 ${parseFloat(ann!).toFixed(2)}%  偏离 ${devNum > 0 ? '+' : ''}${devNum.toFixed(2)}%`;
    } else if (ann !== null && ann !== undefined) {
      detail = `年化 ${parseFloat(ann).toFixed(2)}%`;
    } else {
      const label = d.holding_type === '现金管理' ? '现金管理类' : '';
      detail = d.notes || label || '—';
    }
    timeline.push({
      日期: d.disposition_date,
      类型: '💰 处置',
      描述: `${d.product_name} · ${d.disposition_type}`,
      金额: d.actual_amount,
      币种: d.currency,
      账户: d.account_name,
      详情: detail,
      _source: 'disp',
      _id: d.id,
    });
  }

  for (const e of getAllCashflowEvents()) {
    const icon = e.event_type === '收入' ? '🟢 收入' : '🔴 支出';
    let detail = e.notes || '—';
    if (e.is_recurring) {
      const cycle = e.cycle || '定期';
      detail = detail !== '—' ? `${cycle} · ${detail}` : cycle;
    }
    timeline.push({
      日期: e.event_date,
      类型: icon,
      描述: e.name,
      金额: e.amount,
      币种: e.currency,
      账户: e.account_name || '—',
      详情: detail,
      _source: 'cf',
      _id: e.id,
    });
  }

  timeline.sort((a, b) => {
    if (a.日期 !== b.日期) return b.日期.localeCompare(a.日期);
    if (a._source !== b._source) return a._source.localeCompare(b._source);
    return b._id - a._id;
  });

  if (limit && timeline.length > limit) {
    return timeline.slice(0, limit);
  }
  return timeline;
}
