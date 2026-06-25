import { useState, useMemo, useEffect } from 'react';
import { useDB } from '../../hooks/useDB';
import { useDashboard } from '../../hooks/useDashboard';
import { getAllPlans, createPlan, deletePlan, getPlanSummary } from '../../models/allocation';
import { D, fmtAmount, fmtPct } from '../../utils/decimal';
import type { AllocationPlan } from '../../types';
import { PlanDetail } from './PlanDetail';
import { PlanCompare } from './PlanCompare';
import { EmptyState } from '../shared/EmptyState';

export function AllocatePage() {
  const { db } = useDB();
  const { data: dashData } = useDashboard();
  const [plans, setPlans] = useState<AllocationPlan[]>([]);
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [newName, setNewName] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [compareIds, setCompareIds] = useState<Set<number>>(new Set());
  const [showCompare, setShowCompare] = useState(false);

  const refresh = () => {
    try { setPlans(getAllPlans()); } catch { /* DB not ready */ }
  };
  useEffect(() => { if (db) refresh(); }, [db]);

  const planSummaries = useMemo(() => {
    return plans.map((p) => {
      try {
        const s = getPlanSummary(p.id);
        return { ...p, totalInvestCny: s.totalInvestCny, totalExpectedReturn: s.totalExpectedReturn, itemCount: s.itemCount };
      } catch {
        return { ...p, totalInvestCny: '0', totalExpectedReturn: '0', itemCount: 0 };
      }
    });
  }, [plans]);

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) return;
    createPlan(name);
    setNewName('');
    setShowNewPlan(false);
    setSelectedPlanId(null);
    refresh();
  };

  const handleDelete = (id: number) => {
    if (!window.confirm('确认删除此方案及其所有配置项？')) return;
    deletePlan(id);
    setCompareIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
    refresh();
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else if (next.size < 3) { next.add(id); }
      return next;
    });
  };

  const freeCny = dashData?.freeCny ?? '0';

  // Plan detail view
  if (selectedPlanId) {
    return (
      <PlanDetail
        planId={selectedPlanId}
        onBack={() => { setSelectedPlanId(null); refresh(); }}
      />
    );
  }

  // Compare view
  if (showCompare && compareIds.size >= 2) {
    return (
      <PlanCompare
        planIds={Array.from(compareIds)}
        onClose={() => setShowCompare(false)}
      />
    );
  }

  return (
    <div className="p-4 pb-24 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">资产配置</h1>
        <button
          onClick={() => { setShowNewPlan(true); setNewName(''); }}
          className="px-3 py-1.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900"
        >
          + 新建方案
        </button>
      </div>

      {/* Free cash hint */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-700">
        当前活期可配置资金约 <span className="font-bold">¥ {fmtAmount(freeCny)}</span>
      </div>

      {/* New plan modal */}
      {showNewPlan && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={() => setShowNewPlan(false)}>
          <div
            className="bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-sm p-6 mx-0 sm:mx-4 safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-slate-900 mb-4">新建配置方案</h2>
            <input
              type="text" value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="方案名称，如：稳健型方案A"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm mb-4"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
            <div className="flex gap-3">
              <button onClick={() => setShowNewPlan(false)} className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium">
                取消
              </button>
              <button onClick={handleCreate} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 text-white text-sm font-medium hover:bg-slate-900">
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compare bar */}
      {compareIds.size >= 2 && (
        <button
          onClick={() => setShowCompare(true)}
          className="w-full py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700"
        >
          对比已选方案（{compareIds.size}个）
        </button>
      )}

      {/* Plan list */}
      {planSummaries.length === 0 ? (
        <EmptyState message="暂无配置方案，点击「+ 新建方案」开始模拟资产配置" />
      ) : (
        <div className="space-y-3">
          {planSummaries.map((p) => {
            const checked = compareIds.has(p.id);
            return (
              <div
                key={p.id}
                className={`bg-white border-2 rounded-xl p-4 cursor-pointer transition-colors hover:border-slate-400 ${checked ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200'}`}
                onClick={() => setSelectedPlanId(p.id)}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => { e.stopPropagation(); toggleCompare(p.id); }}
                      className="w-4 h-4 rounded border-slate-300"
                    />
                    <h3 className="font-semibold text-slate-800">{p.name}</h3>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDelete(p.id); }}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    删除
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs text-slate-500">
                  <div>
                    <span className="text-slate-400">投入</span>
                    <div className="text-sm font-medium text-slate-700">¥ {fmtAmount(p.totalInvestCny ?? '0')}</div>
                  </div>
                  <div>
                    <span className="text-slate-400">预估收益</span>
                    <div className="text-sm font-medium text-emerald-600">¥ {fmtAmount(p.totalExpectedReturn ?? '0')}</div>
                  </div>
                  <div>
                    <span className="text-slate-400">产品数</span>
                    <div className="text-sm font-medium text-slate-700">{p.itemCount ?? 0} 个</div>
                  </div>
                </div>
                <div className="text-xs text-slate-400 mt-2">
                  创建于 {p.created_at?.slice(0, 10)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Help text */}
      <div className="text-xs text-slate-400 leading-relaxed">
        💡 <b>配置方案</b>用于模拟资产配置效果。每个方案内可添加多个理财产品，设定投入金额和预期收益率后自动计算到期收益。多个方案可横向对比，选出最优配置。确认后可一键转为实际持仓。
      </div>
    </div>
  );
}
