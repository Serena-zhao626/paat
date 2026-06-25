import { useState, useMemo } from 'react';
import { useDashboard } from '../../hooks/useDashboard';
import { useDB } from '../../hooks/useDB';
import { LoadingSpinner } from '../shared/LoadingSpinner';
import { ErrorBanner } from '../shared/ErrorBanner';
import { CurrencyToggle } from './CurrencyToggle';
import { MetricCards } from './MetricCards';
import { getDBOrThrow } from '../../db/connection';
import { buildTimeline } from '../../logic/timeline';
import { getAllHoldings } from '../../models/holding';
import { today, daysBetween, daysLabel } from '../../utils/date';
import { D, D0, fmtAmount, fmtPct } from '../../utils/decimal';
import { STATUS_LABELS, DISPOSITION_TYPES } from '../../constants';
import type { CurrencyView, Holding } from '../../types';
import { QuickDispositionModal } from '../disposition/QuickDispositionModal';
import { DataManager } from '../data/DataManager';

export function DashboardPage() {
  const { data, isLoaded, refetch } = useDashboard();
  const { db, error: dbError } = useDB();
  const [view, setView] = useState<CurrencyView>('cny');
  const [dispositionHolding, setDispositionHolding] = useState<Holding | null>(null);
  const [expandedDist, setExpandedDist] = useState(false);
  const [showDataManager, setShowDataManager] = useState(false);

  const timeline = useMemo(() => {
    if (!db) return [];
    try { return buildTimeline(db, 15); } catch { return []; }
  }, [db]);

  if (!isLoaded) return <LoadingSpinner />;
  if (dbError) return <ErrorBanner message={dbError} />;
  if (!data) return <LoadingSpinner />;

  const total = D(data.totalCny);
  const showCny = view === 'cny';

  return (
    <div className="p-4 pb-24 space-y-5">
      {/* Title + Toggle */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">总资产看板</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDataManager(true)}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-500 hover:text-slate-700 hover:border-slate-400"
          >
            管理数据
          </button>
          <CurrencyToggle view={view} onChange={setView} />
        </div>
      </div>

      {/* Missing rates warning */}
      {data.missingRates.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-sm text-amber-700">
          以下汇率未设置：{data.missingRates.join(', ')}。外币资产未计入人民币总额。
        </div>
      )}

      {/* Hero total */}
      {showCny ? (
        <div>
          <div className="text-4xl font-extrabold text-slate-900">¥ {fmtAmount(total)}</div>
          <div className="text-xs text-slate-400 mt-1">总资产（人民币）</div>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            {data.byCurrency.map((c) => {
              const colors: Record<string, string> = {
                CNY: 'border-red-400 bg-red-50',
                USD: 'border-blue-400 bg-blue-50',
                GBP: 'border-indigo-400 bg-indigo-50',
                EUR: 'border-emerald-400 bg-emerald-50',
              };
              const textColors: Record<string, string> = {
                CNY: 'text-red-700',
                USD: 'text-blue-700',
                GBP: 'text-indigo-700',
                EUR: 'text-emerald-700',
              };
              return (
                <div key={c.currency} className={`border-l-4 rounded-lg px-3 py-2.5 ${colors[c.currency] ?? 'border-slate-300 bg-slate-50'}`}>
                  <div className="text-xs text-slate-500 mb-0.5">{c.currency}</div>
                  <div className={`text-lg font-bold ${textColors[c.currency] ?? 'text-slate-800'}`}>
                    {fmtAmount(c.amountOrig)}
                  </div>
                  {c.currency !== 'CNY' && (
                    <div className="text-xs text-slate-400 mt-0.5">≈ ¥ {fmtAmount(c.amountCny)}</div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="text-xs text-slate-400">≈ ¥ {fmtAmount(total)}（参考汇率换算）</div>
        </div>
      )}

      {/* Metric cards */}
      <MetricCards
        freeCny={data.freeCny}
        lockedCny={data.lockedCny}
        totalCny={data.totalCny}
        overdueCount={data.overdueCount}
        upcomingCount={data.upcomingCount}
      />

      {/* Alert banner */}
      {data.overdueCount > 0 || data.upcomingCount > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
          {data.overdueCount > 0 && (
            <span>🔴 {data.overdueCount} 笔持仓已逾期未处置</span>
          )}
          {data.overdueCount > 0 && data.upcomingCount > 0 && <span className="mx-2">|</span>}
          {data.upcomingCount > 0 && (
            <span>🟡 未来 7 天内有 {data.upcomingCount} 笔到期，合计 {fmtAmount(data.upcomingTotalCny)} 元</span>
          )}
        </div>
      ) : (
        <div className="bg-emerald-50 rounded-lg px-4 py-3 text-sm text-emerald-700">
          暂无待处理的到期持仓
        </div>
      )}

      {/* Waterline tip */}
      {D(data.exceedWaterline).gt(0) && (
        <div className="bg-blue-50 rounded-lg px-4 py-3 text-sm text-blue-700">
          当前活期 {fmtAmount(data.freeCny)} 元，超出水位线 {fmtAmount(data.exceedWaterline)} 元，可考虑配置。
        </div>
      )}

      {/* Distributions */}
      <div>
        <button
          onClick={() => setExpandedDist(!expandedDist)}
          className="flex items-center gap-2 text-sm font-medium text-slate-600 w-full"
        >
          <span className={`transition-transform ${expandedDist ? 'rotate-90' : ''}`}>▶</span>
          按平台/币种分布
        </button>
        {expandedDist && (
          <div className="mt-3 space-y-4">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">按平台</div>
              {data.byPlatform.map((p) => (
                <div key={p.platform} className="flex justify-between text-sm py-1.5 border-b border-slate-100 last:border-0">
                  <span>{p.platform}</span>
                  <span className="text-slate-700 font-medium">
                    ¥ {fmtAmount(p.amountCny)} ({fmtPct(D(p.amountCny), total)})
                  </span>
                </div>
              ))}
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">按币种</div>
              {data.byCurrency.map((c) => (
                <div key={c.currency} className="flex justify-between text-sm py-1.5 border-b border-slate-100 last:border-0">
                  <span>{c.currency}</span>
                  <span className="text-slate-700 font-medium">
                    {fmtAmount(c.amountOrig)} ≈ ¥ {fmtAmount(c.amountCny)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Upcoming section */}
      <UpcomingSection onDispose={setDispositionHolding} />

      {/* Recent timeline */}
      <div>
        <h2 className="text-base font-semibold text-slate-800 mb-3">最近动态</h2>
        {timeline.length > 0 ? (
          <div className="space-y-2">
            {timeline.map((t, i) => (
              <div key={i} className="flex items-start gap-3 text-sm py-2 border-b border-slate-100 last:border-0">
                <span className="text-slate-400 whitespace-nowrap text-xs mt-0.5">{t.日期}</span>
                <div className="flex-1 min-w-0">
                  <span className="text-slate-500 text-xs">{t.类型}</span>
                  <span className="text-slate-800 ml-2">{t.描述}</span>
                  <div className="text-xs text-slate-400 mt-0.5">{t.详情}</div>
                </div>
                <span className="text-slate-700 font-medium whitespace-nowrap">{t.金额} {t.币种}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-slate-400 py-4 text-center">暂无资金记录</div>
        )}
      </div>

      {/* Disposition modal */}
      {dispositionHolding && (
        <QuickDispositionModal
          holding={dispositionHolding}
          onClose={() => { setDispositionHolding(null); refetch(); }}
        />
      )}

      {/* Data manager modal */}
      {showDataManager && (
        <DataManager onClose={() => { setShowDataManager(false); refetch(); }} />
      )}
    </div>
  );
}

function UpcomingSection({ onDispose }: { onDispose: (h: Holding) => void }) {
  const holdings = useMemo(() => getAllHoldings(), []);
  const todayStr = today();

  const dated = holdings.filter((h) => h.end_date);
  const overdue = useMemo(
    () => dated.filter((h) => h.end_date! < todayStr && h.status === '已到期'),
    [dated, todayStr]
  );
  const upcoming = useMemo(
    () => dated.filter((h) => !overdue.includes(h)).sort((a, b) => a.end_date!.localeCompare(b.end_date!)),
    [dated, overdue]
  );

  return (
    <div>
      <h2 className="text-base font-semibold text-slate-800 mb-3">即将到期</h2>

      {!dated.length ? (
        <div className="text-sm text-slate-400 py-4 text-center">暂无有到期日的持仓</div>
      ) : (
        <>
          {overdue.length > 0 && (
            <div className="mb-4">
              <div className="text-xs font-medium text-red-600 mb-2">已逾期未处置</div>
              {overdue.map((h) => {
                const daysOverdue = daysBetween(h.end_date!, todayStr);
                return (
                  <div key={h.id} className="bg-red-50 border border-red-200 rounded-lg p-3 mb-2">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="font-medium text-slate-800 text-sm">{h.product_name}</div>
                        <div className="text-xs text-slate-500 mt-1">
                          {h.account_name} · {h.principal} {h.currency} · 到期 {h.end_date} · 已逾期 {Math.abs(daysOverdue)} 天
                        </div>
                      </div>
                      <button
                        onClick={() => onDispose(h)}
                        className="ml-3 px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg font-medium hover:bg-red-700 shrink-0"
                      >
                        处置
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {upcoming.length > 0 && (
            <div>
              <div className="text-xs font-medium text-slate-500 mb-2">未来到期</div>
              <div className="space-y-1">
                {upcoming.map((h) => {
                  const days = daysBetween(todayStr, h.end_date!);
                  return (
                    <div key={h.id} className="flex items-center justify-between py-2 px-2 rounded hover:bg-slate-50">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-slate-800">{h.product_name}</div>
                        <div className="text-xs text-slate-400">
                          {h.account_name} · {h.principal} {h.currency} · {h.end_date}
                        </div>
                      </div>
                      <span className="text-xs text-slate-500 mr-3">{daysLabel(days)}</span>
                      <button
                        onClick={() => onDispose(h)}
                        className="px-2.5 py-1 bg-slate-100 text-slate-600 text-xs rounded-lg font-medium hover:bg-slate-200 shrink-0"
                      >
                        处置
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
