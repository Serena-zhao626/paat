import { useMemo, useState } from 'react';
import { getPlan, getPlanSummary, getItemsByPlan } from '../../models/allocation';
import { D, fmtAmount } from '../../utils/decimal';
import { PROJECTION_PERIODS } from '../../constants';
import type { AllocationPlan } from '../../types';

interface PlanSummary {
  totalInvestCny: string;
  totalExpectedReturn: string;
  weightedReturn: string;
  itemCount: number;
  byPlatform: { platform: string; amountCny: string }[];
  byRisk: { risk: string; amountCny: string }[];
}

interface Props {
  planIds: number[];
  onClose: () => void;
}

export function PlanCompare({ planIds, onClose }: Props) {
  const plans = useMemo(() => {
    return planIds.map((id) => {
      const plan = getPlan(id);
      const summary = getPlanSummary(id);
      return { plan, summary };
    });
  }, [planIds]);

  // Find max values for visual bars
  const maxInvest = Math.max(...plans.map((p) => parseFloat(p.summary.totalInvestCny) || 0));
  const maxReturn = Math.max(...plans.map((p) => parseFloat(p.summary.totalExpectedReturn) || 0));

  return (
    <div className="p-4 pb-24 space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg">&larr;</button>
        <h1 className="text-xl font-bold text-slate-900">方案对比</h1>
      </div>

      {/* Summary cards per plan */}
      <div className={`grid gap-3 ${plans.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {plans.map(({ plan, summary }) => plan && (
          <div key={plan.id} className="bg-white border-2 border-indigo-200 rounded-xl p-3">
            <div className="text-sm font-semibold text-slate-800 truncate mb-2">{plan.name}</div>
            <div className="text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">投入</span>
                <span className="text-slate-700 font-medium">¥ {fmtAmount(summary.totalInvestCny)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">预估收益</span>
                <span className="text-emerald-600 font-medium">¥ {fmtAmount(summary.totalExpectedReturn)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">加权年化</span>
                <span className="text-slate-700 font-medium">{D(summary.weightedReturn).toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">产品数</span>
                <span className="text-slate-700 font-medium">{summary.itemCount}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Visual bar comparison: total invest */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="text-xs font-medium text-slate-500 mb-3">总投入金额对比</div>
        <div className="space-y-3">
          {plans.map(({ plan, summary }) => plan && (() => {
            const val = parseFloat(summary.totalInvestCny) || 0;
            const pct = maxInvest > 0 ? (val / maxInvest) * 100 : 0;
            return (
              <div key={plan.id}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">{plan.name}</span>
                  <span className="text-slate-700 font-medium">¥ {fmtAmount(String(val))}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5">
                  <div className="bg-indigo-500 h-2.5 rounded-full transition-all" style={{ width: `${Math.max(pct, 3)}%` }} />
                </div>
              </div>
            );
          })())}
        </div>
      </div>

      {/* Visual bar comparison: total expected return */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="text-xs font-medium text-slate-500 mb-3">预估到期收益对比</div>
        <div className="space-y-3">
          {plans.map(({ plan, summary }) => plan && (() => {
            const val = parseFloat(summary.totalExpectedReturn) || 0;
            const pct = maxReturn > 0 ? (val / maxReturn) * 100 : 0;
            return (
              <div key={plan.id}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">{plan.name}</span>
                  <span className="text-emerald-600 font-medium">¥ {fmtAmount(String(val))}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5">
                  <div className="bg-emerald-500 h-2.5 rounded-full transition-all" style={{ width: `${Math.max(pct, 3)}%` }} />
                </div>
              </div>
            );
          })())}
        </div>
      </div>

      {/* Platform distribution comparison */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="text-xs font-medium text-slate-500 mb-3">平台分布对比</div>
        <div className={`grid gap-3 ${plans.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {plans.map(({ plan, summary }) => plan && (
            <div key={plan.id}>
              <div className="text-xs font-medium text-slate-700 mb-2">{plan.name}</div>
              {summary.byPlatform.length > 0 ? (
                <div className="space-y-1">
                  {summary.byPlatform.map((p) => (
                    <div key={p.platform} className="flex justify-between text-xs">
                      <span className="text-slate-500">{p.platform}</span>
                      <span className="text-slate-700">¥ {fmtAmount(p.amountCny)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">无数据</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Risk distribution comparison */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="text-xs font-medium text-slate-500 mb-3">风险等级分布对比</div>
        <div className={`grid gap-3 ${plans.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {plans.map(({ plan, summary }) => plan && (
            <div key={plan.id}>
              <div className="text-xs font-medium text-slate-700 mb-2">{plan.name}</div>
              {summary.byRisk.length > 0 ? (
                <div className="space-y-1">
                  {summary.byRisk.map((r) => {
                    const riskColors: Record<string, string> = { PR1: 'text-green-600', PR2: 'text-amber-600', PR3: 'text-red-600' };
                    return (
                      <div key={r.risk} className="flex justify-between text-xs">
                        <span className={`${riskColors[r.risk] ?? 'text-slate-500'} font-medium`}>{r.risk}</span>
                        <span className="text-slate-700">¥ {fmtAmount(r.amountCny)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs text-slate-400">无数据</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Investment efficiency */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="text-xs font-medium text-slate-500 mb-3">投资效率（每万元预期收益）</div>
        <div className="space-y-2">
          {plans.map(({ plan, summary }) => plan && (() => {
            const invest = parseFloat(summary.totalInvestCny) || 0;
            const ret = parseFloat(summary.totalExpectedReturn) || 0;
            const perMillion = invest > 0 ? (ret / invest * 10000).toFixed(2) : '0';
            return (
              <div key={plan.id} className="flex justify-between text-sm">
                <span className="text-slate-700 font-medium">{plan.name}</span>
                <span className="text-slate-600">¥ {perMillion} /万元</span>
              </div>
            );
          })())}
        </div>
      </div>

      {/* Cross-plan return curve */}
      <PlanReturnCurve plans={plans} />
    </div>
  );
}

/** Multi-period return projection across plans (weighted-average return applied to total investment) */
function PlanReturnCurve({ plans }: { plans: { plan: AllocationPlan | null; summary: PlanSummary }[] }) {
  const [hoverPlan, setHoverPlan] = useState<string | null>(null);
  const [hoverPeriod, setHoverPeriod] = useState<number | null>(null);

  const COLORS = ['#4f46e5', '#d97706', '#059669'];
  const CHART_W = 600;
  const CHART_H = 260;
  const PAD_L = 60;
  const PAD_R = 20;
  const PAD_T = 20;
  const PAD_B = 40;

  const data = useMemo(() => {
    return plans.map(({ plan, summary }, i) => {
      if (!plan) return null;
      const wr = parseFloat(summary.weightedReturn) || 0;
      const invest = parseFloat(summary.totalInvestCny) || 0;
      const points = PROJECTION_PERIODS.map((days) => {
        const val = invest * (wr / 100) * (days / 365);
        return { days, value: val };
      });
      return { label: plan.name, color: COLORS[i % COLORS.length], points };
    }).filter(Boolean) as { label: string; color: string; points: { days: number; value: number }[] }[];
  }, [plans]);

  if (data.length < 2) return null;

  const periods = [...PROJECTION_PERIODS];
  const maxVal = Math.max(...data.flatMap((d) => d.points.map((p) => p.value)));
  const niceMax = maxVal > 0 ? Math.ceil(maxVal / (maxVal < 10 ? 1 : maxVal < 100 ? 10 : maxVal < 1000 ? 100 : 1000)) * (maxVal < 10 ? 1 : maxVal < 100 ? 10 : maxVal < 1000 ? 100 : 1000) : 100;
  const yTicks = 5;

  const xScale = (days: number) => {
    const minD = periods[0]!;
    const maxD = periods[periods.length - 1]!;
    return PAD_L + ((days - minD) / (maxD - minD)) * (CHART_W - PAD_L - PAD_R);
  };
  const yScale = (val: number) => CHART_H - PAD_B - (val / niceMax) * (CHART_H - PAD_T - PAD_B);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
      <div className="text-xs font-medium text-slate-500 mb-3">收益增长曲线对比（按加权年化推算）</div>
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="w-full min-w-[400px]" style={{ maxHeight: '300px' }}>
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const val = (niceMax / yTicks) * i;
          const y = yScale(val);
          return (
            <g key={`g-${i}`}>
              <line x1={PAD_L} x2={CHART_W - PAD_R} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" />
              <text x={PAD_L - 6} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10">
                {val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : val}
              </text>
            </g>
          );
        })}
        {periods.map((d) => (
          <text key={`x-${d}`} x={xScale(d)} y={CHART_H - 10} textAnchor="middle" fill="#94a3b8" fontSize="10">
            {d >= 365 ? `${d / 365}年` : `${d}天`}
          </text>
        ))}
        {data.map((series) => {
          const pathD = series.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xScale(p.days)},${yScale(p.value)}`).join(' ');
          return (
            <g key={series.label}>
              <path d={`${pathD} L${xScale(periods[periods.length - 1]!)},${CHART_H - PAD_B} L${xScale(periods[0]!)},${CHART_H - PAD_B} Z`} fill={series.color} opacity="0.06" />
              <path d={pathD} fill="none" stroke={series.color} strokeWidth="2.5" strokeLinejoin="round" />
              {series.points.map((p) => (
                <circle key={p.days} cx={xScale(p.days)} cy={yScale(p.value)} r={hoverPlan === series.label && hoverPeriod === p.days ? 5 : 3} fill={hoverPlan === series.label && hoverPeriod === p.days ? series.color : '#fff'} stroke={series.color} strokeWidth="1.5" className="cursor-pointer" onMouseEnter={() => { setHoverPlan(series.label); setHoverPeriod(p.days); }} onMouseLeave={() => { setHoverPlan(null); setHoverPeriod(null); }} />
              ))}
            </g>
          );
        })}
        {hoverPlan && hoverPeriod && (() => {
          const series = data.find((d) => d.label === hoverPlan)!;
          const point = series.points.find((p) => p.days === hoverPeriod)!;
          return (
            <g>
              <line x1={xScale(point.days)} x2={xScale(point.days)} y1={PAD_T} y2={CHART_H - PAD_B} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3,3" />
              <rect x={xScale(point.days) > CHART_W / 2 ? xScale(point.days) - 130 : xScale(point.days) + 8} y={PAD_T} width="120" height="32" rx="6" fill="#1e293b" />
              <text x={xScale(point.days) > CHART_W / 2 ? xScale(point.days) - 68 : xScale(point.days) + 68} y={PAD_T + 13} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="600">{series.label}</text>
              <text x={xScale(point.days) > CHART_W / 2 ? xScale(point.days) - 68 : xScale(point.days) + 68} y={PAD_T + 25} textAnchor="middle" fill="#cbd5e1" fontSize="10">{point.days}天: ¥{fmtAmount(String(Math.round(point.value * 100) / 100))}</text>
            </g>
          );
        })()}
      </svg>
      <div className="flex flex-wrap gap-3 mt-3">
        {data.map((series) => (
          <div key={series.label} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="w-3 h-0.5 rounded-full inline-block" style={{ backgroundColor: series.color }} />{series.label}
          </div>
        ))}
      </div>
    </div>
  );
}
