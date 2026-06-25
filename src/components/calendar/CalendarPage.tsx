import { useState, useMemo } from 'react';
import { useDB } from '../../hooks/useDB';
import { getAllHoldings } from '../../models/holding';
import { getComparableProducts } from '../../logic/comparison';
import { today, daysBetween, daysLabel } from '../../utils/date';
import { STATUS_LABELS } from '../../constants';
import type { Holding, Product } from '../../types';
import { QuickDispositionModal } from '../disposition/QuickDispositionModal';
import { EmptyState } from '../shared/EmptyState';

export function CalendarPage() {
  const { db } = useDB();
  const [dispositionHolding, setDispositionHolding] = useState<Holding | null>(null);
  const [compareHolding, setCompareHolding] = useState<Holding | null>(null);
  const [comparable, setComparable] = useState<Product[]>([]);

  const holdings = useMemo(() => getAllHoldings(), []);
  const todayStr = today();

  const dated = useMemo(() => holdings.filter((h) => h.end_date), [holdings]);
  const overdue = useMemo(
    () => dated.filter((h) => h.end_date! < todayStr && h.status === '已到期'),
    [dated, todayStr]
  );
  const upcoming = useMemo(
    () => dated.filter((h) => !overdue.includes(h)).sort((a, b) => a.end_date!.localeCompare(b.end_date!)),
    [dated, overdue]
  );

  const handleCompare = (h: Holding) => {
    setCompareHolding(h);
    if (db) {
      try { setComparable(getComparableProducts(db, h.id)); } catch { setComparable([]); }
    }
  };

  if (!dated.length) {
    return (
      <div className="p-4 pb-24">
        <h1 className="text-xl font-bold text-slate-900 mb-4">到期日历</h1>
        <EmptyState message="暂无有到期日的持仓。现金管理类（零钱通/余额宝）无固定到期日，不在此显示。" />
      </div>
    );
  }

  return (
    <div className="p-4 pb-24 space-y-5">
      <h1 className="text-xl font-bold text-slate-900">到期日历</h1>

      {/* Overdue section */}
      {overdue.length > 0 ? (
        <div>
          <h2 className="text-sm font-semibold text-red-600 mb-3">🔴 已逾期未处置</h2>
          <div className="space-y-3">
            {overdue.map((h) => {
              const daysOverdue = daysBetween(h.end_date!, todayStr);
              return (
                <div key={h.id} className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1">
                      <div className="font-semibold text-slate-800">{h.product_name}</div>
                      <div className="text-xs text-slate-500 mt-1">
                        {h.account_name} · {h.principal} {h.currency} · 到期 {h.end_date} · 已逾期 {Math.abs(daysOverdue)} 天
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setDispositionHolding(h)}
                      className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg font-medium hover:bg-red-700"
                    >
                      💰 处置
                    </button>
                    <button
                      onClick={() => handleCompare(h)}
                      className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm rounded-lg font-medium hover:bg-slate-50"
                    >
                      🔍 对比产品
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50 rounded-lg px-4 py-3 text-sm text-emerald-700">
          没有逾期未处置的持仓
        </div>
      )}

      {/* Product comparison */}
      {compareHolding && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-semibold text-slate-800">
              🔍 可替换产品对比 — 「{compareHolding.product_name}」
            </h3>
            <button
              onClick={() => { setCompareHolding(null); setComparable([]); }}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              关闭
            </button>
          </div>
          <div className="text-xs text-slate-500 mb-3">
            当前：期限 {daysBetween(compareHolding.start_date, compareHolding.end_date!)} 天 · 预期年化 {compareHolding.expected_annual_return ?? '—'}% · 风险 {compareHolding.risk_level ?? '—'}
          </div>
          {comparable.length > 0 ? (
            <div className="space-y-2 text-sm">
              {comparable.map((p) => (
                <div key={p.id} className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <span className="font-medium">{p.name}</span>
                    <span className="text-slate-400 ml-2 text-xs">{p.issuer}</span>
                  </div>
                  <div className="text-xs text-slate-500 space-x-3">
                    <span>{p.term_days}天</span>
                    <span>{p.expected_annual_return ?? '—'}%</span>
                    <span>{p.capital_protected ? '✅保本' : '非保本'}</span>
                    <span>{p.risk_level}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-slate-400 py-4 text-center">
              产品目录中暂无符合条件的可替换产品
            </div>
          )}
        </div>
      )}

      {/* Upcoming table */}
      {upcoming.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-700 mb-3">📅 未来到期</h2>
          <div className="space-y-1">
            {upcoming.map((h) => {
              const days = daysBetween(todayStr, h.end_date!);
              return (
                <div key={h.id} className="flex items-center justify-between py-2.5 px-3 rounded-lg hover:bg-slate-50">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800">{h.product_name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {h.account_name} · {h.principal} {h.currency} · {h.end_date} · {STATUS_LABELS[h.status] ?? ''} {h.status}
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 mr-3 whitespace-nowrap">{daysLabel(days)}</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setDispositionHolding(h)}
                      className="px-2.5 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg hover:bg-slate-200"
                    >
                      处置
                    </button>
                    <button
                      onClick={() => handleCompare(h)}
                      className="px-2.5 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg hover:bg-slate-200"
                    >
                      对比
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Disposition modal */}
      {dispositionHolding && (
        <QuickDispositionModal
          holding={dispositionHolding}
          onClose={() => setDispositionHolding(null)}
        />
      )}
    </div>
  );
}
