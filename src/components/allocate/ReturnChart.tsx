import { useState, useMemo } from 'react';
import { PROJECTION_PERIODS } from '../../constants';
import { estimateReturnForDays } from '../../models/allocation';
import { fmtAmount } from '../../utils/decimal';
import type { AllocationItem } from '../../types';

type ChartMode = 'bar' | 'line';

interface Props {
  items: AllocationItem[];
}

const COLORS = ['#4f46e5', '#0891b2', '#d97706', '#dc2626', '#7c3aed', '#059669'];
const CHART_W = 600;
const CHART_H = 280;
const PAD_L = 55;
const PAD_R = 20;
const PAD_T = 20;
const PAD_B = 40;

export function ReturnChart({ items }: Props) {
  const [mode, setMode] = useState<ChartMode>('bar');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverPeriod, setHoverPeriod] = useState<number | null>(null);

  const data = useMemo(() => {
    return items.map((item, i) => {
      const points = PROJECTION_PERIODS.map((days) => ({
        days,
        value: parseFloat(estimateReturnForDays(item.invest_amount, item.expected_annual_return, days)) || 0,
      }));
      return { label: item.product_name, color: COLORS[i % COLORS.length], points, currency: item.currency };
    });
  }, [items]);

  if (items.length < 2) return null;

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

  const barGroupW = (CHART_W - PAD_L - PAD_R) / periods.length;
  const barW = Math.max(4, (barGroupW * 0.7) / data.length);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
      {/* Header + toggle */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-slate-500">
          收益趋势对比（随持有天数增长）
        </span>
        <div className="flex bg-slate-100 rounded-md p-0.5">
          <button
            onClick={() => setMode('bar')}
            className={`px-2.5 py-1 text-xs rounded font-medium transition-colors ${mode === 'bar' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            柱状
          </button>
          <button
            onClick={() => setMode('line')}
            className={`px-2.5 py-1 text-xs rounded font-medium transition-colors ${mode === 'line' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            折线
          </button>
        </div>
      </div>

      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="w-full min-w-[400px]" style={{ maxHeight: '320px' }}>
        {/* Grid lines */}
        {Array.from({ length: yTicks + 1 }, (_, i) => {
          const val = (niceMax / yTicks) * i;
          const y = yScale(val);
          return (
            <g key={`grid-${i}`}>
              <line x1={PAD_L} x2={CHART_W - PAD_R} y1={y} y2={y} stroke="#e2e8f0" strokeWidth="1" />
              <text x={PAD_L - 6} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="10">
                {val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : val}
              </text>
            </g>
          );
        })}

        {/* X axis labels */}
        {periods.map((d) => (
          <text key={`x-${d}`} x={xScale(d)} y={CHART_H - 10} textAnchor="middle" fill="#94a3b8" fontSize="10">
            {d >= 365 ? `${d / 365}年` : `${d}天`}
          </text>
        ))}

        {mode === 'line' ? (
          /* ── Line chart ── */
          data.map((series, si) => {
            const pathD = series.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xScale(p.days)},${yScale(p.value)}`).join(' ');
            return (
              <g key={series.label}>
                <path d={`${pathD} L${xScale(periods[periods.length - 1]!)},${CHART_H - PAD_B} L${xScale(periods[0]!)},${CHART_H - PAD_B} Z`} fill={series.color} opacity="0.06" />
                <path d={pathD} fill="none" stroke={series.color} strokeWidth="2" strokeLinejoin="round" />
                {series.points.map((p) => {
                  const active = hoverIdx === si && hoverPeriod === p.days;
                  return (
                    <circle
                      key={p.days} cx={xScale(p.days)} cy={yScale(p.value)}
                      r={active ? 5 : 3} fill={active ? series.color : '#fff'}
                      stroke={series.color} strokeWidth="1.5"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => { setHoverIdx(si); setHoverPeriod(p.days); }}
                      onMouseLeave={() => { setHoverIdx(null); setHoverPeriod(null); }}
                    />
                  );
                })}
              </g>
            );
          })
        ) : (
          /* ── Grouped bar chart ── */
          data.map((series, si) =>
            series.points.map((p) => {
              const groupX = xScale(p.days) - barGroupW / 2;
              const barX = groupX + barGroupW * 0.15 + si * barW;
              const barH = CHART_H - PAD_B - yScale(p.value);
              const active = hoverIdx === si && hoverPeriod === p.days;
              return (
                <g key={`${series.label}-${p.days}`}>
                  <rect
                    x={barX} y={yScale(p.value)} width={barW} height={Math.max(barH, 0.5)}
                    fill={series.color} opacity={active ? 1 : 0.82} rx="2"
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => { setHoverIdx(si); setHoverPeriod(p.days); }}
                    onMouseLeave={() => { setHoverIdx(null); setHoverPeriod(null); }}
                  />
                </g>
              );
            })
          )
        )}

        {/* Hover tooltip */}
        {hoverIdx !== null && hoverPeriod !== null && (() => {
          const series = data[hoverIdx]!;
          const point = series.points.find((p) => p.days === hoverPeriod);
          if (!point) return null;
          const tipX = xScale(point.days);
          return (
            <g>
              <line x1={tipX} x2={tipX} y1={PAD_T} y2={CHART_H - PAD_B} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3,3" />
              <rect
                x={tipX > CHART_W / 2 ? tipX - 130 : tipX + 8}
                y={PAD_T} width="120" height="36" rx="6" fill="#1e293b"
              />
              <text
                x={tipX > CHART_W / 2 ? tipX - 68 : tipX + 68}
                y={PAD_T + 14} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="600"
              >
                {series.label}
              </text>
              <text
                x={tipX > CHART_W / 2 ? tipX - 68 : tipX + 68}
                y={PAD_T + 28} textAnchor="middle" fill="#cbd5e1" fontSize="10"
              >
                {point.days}天: ¥{fmtAmount(String(point.value))}
              </text>
            </g>
          );
        })()}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mt-3">
        {data.map((series) => (
          <div key={series.label} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="w-3 h-3 rounded-sm inline-block" style={{ backgroundColor: series.color, opacity: 0.82 }} />
            {series.label}
          </div>
        ))}
      </div>
    </div>
  );
}
