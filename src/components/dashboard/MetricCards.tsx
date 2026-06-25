import { D, fmtAmount } from '../../utils/decimal';

interface Props {
  freeCny: string;
  lockedCny: string;
  totalCny: string;
  overdueCount: number;
  upcomingCount: number;
}

export function MetricCards({ freeCny, lockedCny, totalCny, overdueCount, upcomingCount }: Props) {
  const total = D(totalCny);
  const freePct = total.gt(0) ? D(freeCny).div(total).mul(100).toFixed(0) : '0';
  const lockedPct = total.gt(0) ? D(lockedCny).div(total).mul(100).toFixed(0) : '0';
  const alertCount = overdueCount + upcomingCount;

  return (
    <div className="grid grid-cols-3 gap-3">
      <div className="bg-emerald-50 rounded-xl p-4">
        <div className="text-xs text-emerald-600 mb-1">可自由支配</div>
        <div className="text-lg font-bold text-emerald-700">¥ {fmtAmount(freeCny)}</div>
        <div className="text-xs text-emerald-500 mt-1">{freePct}%</div>
      </div>
      <div className="bg-slate-100 rounded-xl p-4">
        <div className="text-xs text-slate-500 mb-1">已锁定</div>
        <div className="text-lg font-bold text-slate-700">¥ {fmtAmount(lockedCny)}</div>
        <div className="text-xs text-slate-400 mt-1">{lockedPct}%</div>
      </div>
      <div className={`rounded-xl p-4 ${alertCount > 0 ? 'bg-amber-50' : 'bg-slate-100'}`}>
        <div className="text-xs text-slate-500 mb-1">待处理</div>
        <div className={`text-lg font-bold ${alertCount > 0 ? 'text-amber-700' : 'text-slate-600'}`}>
          {alertCount > 0 ? `${alertCount} 笔` : '无'}
        </div>
        <div className="text-xs text-slate-400 mt-1">
          {overdueCount > 0 && `${overdueCount} 逾期`}
        </div>
      </div>
    </div>
  );
}
