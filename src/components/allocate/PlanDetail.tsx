import { useState, useMemo, useEffect } from 'react';
import { useDB } from '../../hooks/useDB';
import {
  getPlan, updatePlan,
  getItemsByPlan, createItem, updateItem, deleteItem,
  getPlanSummary, estimateItemReturn, executeItem,
  multiPeriodProjection, revertExecution, batchSetAmount,
} from '../../models/allocation';
import { getAllAccounts } from '../../models/account';
import { getAllProducts } from '../../models/product';
import { D, fmtAmount } from '../../utils/decimal';
import { today, addDays } from '../../utils/date';
import { CURRENCIES, RISK_LEVELS, PRODUCT_SUBTYPES, PROJECTION_PERIODS } from '../../constants';
import type { AllocationItem, Account } from '../../types';
import { EmptyState } from '../shared/EmptyState';
import { ReturnChart } from './ReturnChart';

interface Props {
  planId: number;
  onBack: () => void;
}

export function PlanDetail({ planId, onBack }: Props) {
  const { db } = useDB();
  const plan = useMemo(() => getPlan(planId), [planId, db]);
  const [items, setItems] = useState<AllocationItem[]>([]);
  const [planName, setPlanName] = useState(plan?.name ?? '');
  const [editingName, setEditingName] = useState(false);

  // Add/edit form state
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState({
    product_name: '', platform: '', invest_amount: '', currency: 'CNY',
    expected_annual_return: '', term_days: '', product_subtype: '到期自动型' as string,
    risk_level: 'PR2', start_date: today(), notes: '',
    linked_account_id: '' as string,
  });
  const [formError, setFormError] = useState('');

  // Execute state
  const [executingId, setExecutingId] = useState<number | null>(null);
  const [execAccountId, setExecAccountId] = useState<number | null>(null);
  const [batchAmount, setBatchAmount] = useState('');

  const accounts = useMemo(() => getAllAccounts(), [db]);
  const catalogProducts = useMemo(() => getAllProducts().filter((p) => p.still_available === 1), [db]);

  const refresh = () => {
    try { setItems(getItemsByPlan(planId)); } catch { /* DB not ready */ }
  };
  useEffect(() => { if (db) refresh(); }, [db, planId]);

  const summary = useMemo(() => {
    try { return getPlanSummary(planId); } catch { return { totalInvestCny: '0', totalExpectedReturn: '0', weightedReturn: '0', itemCount: 0, byPlatform: [], byRisk: [] }; }
  }, [planId, items]);

  const handleSaveName = () => {
    const name = planName.trim();
    if (!name) return;
    updatePlan(planId, name);
    setEditingName(false);
  };

  const openAddForm = () => {
    setEditId(null);
    setForm({ product_name: '', platform: '', invest_amount: '', currency: 'CNY', expected_annual_return: '', term_days: '', product_subtype: '到期自动型', risk_level: 'PR2', start_date: today(), notes: '', linked_account_id: '' });
    setFormError('');
    setShowForm(true);
  };

  const openEditForm = (item: AllocationItem) => {
    setEditId(item.id);
    setForm({
      product_name: item.product_name, platform: item.platform,
      invest_amount: item.invest_amount, currency: item.currency,
      expected_annual_return: item.expected_annual_return,
      term_days: String(item.term_days), product_subtype: item.product_subtype ?? '到期自动型',
      risk_level: item.risk_level, start_date: item.start_date ?? today(),
      notes: item.notes ?? '', linked_account_id: '',
    });
    setFormError('');
    setShowForm(true);
  };

  const handleSave = () => {
    setFormError('');
    if (!form.product_name.trim()) { setFormError('产品名称不能为空'); return; }
    if (!form.platform.trim()) { setFormError('平台不能为空'); return; }
    if (!form.invest_amount.trim() || !/^\d+(\.\d+)?$/.test(form.invest_amount.trim())) {
      setFormError('投入金额格式不正确'); return;
    }
    if (!form.expected_annual_return.trim() || !/^\d+(\.\d+)?$/.test(form.expected_annual_return.trim())) {
      setFormError('预期年化收益率格式不正确'); return;
    }
    const termDays = form.product_subtype === '现金管理' ? 0 : parseInt(form.term_days);
    if (form.product_subtype !== '现金管理' && (!form.term_days.trim() || !/^\d+$/.test(form.term_days.trim()))) {
      setFormError('期限天数需为整数'); return;
    }
    try {
      if (editId) {
        updateItem(editId, form.product_name.trim(), form.platform.trim(),
          form.invest_amount.trim(), form.currency, form.expected_annual_return.trim(),
          termDays, form.product_subtype, form.risk_level,
          form.start_date || undefined, form.notes.trim() || undefined);
      } else {
        createItem(planId, form.product_name.trim(), form.platform.trim(),
          form.invest_amount.trim(), form.currency, form.expected_annual_return.trim(),
          termDays, form.product_subtype, form.risk_level,
          form.start_date || undefined, form.notes.trim() || undefined);
      }
      setShowForm(false); refresh();
    } catch (e: any) { setFormError(e?.message ?? '保存失败'); }
  };

  const handleDelete = (id: number) => {
    if (!window.confirm('确认删除此配置项？')) return;
    deleteItem(id); refresh();
  };

  const handleExecute = (itemId: number) => {
    if (!execAccountId) { alert('请选择资金来源账户'); return; }
    if (!window.confirm('确认将此配置项转为实际持仓？将从所选账户扣除相应金额。')) return;
    try {
      executeItem(itemId, execAccountId);
      setExecutingId(null); setExecAccountId(null); refresh();
    } catch (e: any) { alert(e?.message ?? '执行失败'); }
  };

  const handleRevert = (itemId: number) => {
    if (!window.confirm('确认撤销此配置项的执行？将删除对应的持仓记录并恢复为计划中状态。')) return;
    try {
      revertExecution(itemId);
      refresh();
    } catch (e: any) { alert(e?.message ?? '撤销失败'); }
  };

  const handleBatchAmount = () => {
    if (!batchAmount.trim() || !/^\d+(\.\d+)?$/.test(batchAmount.trim())) {
      alert('请输入有效金额'); return;
    }
    if (items.length === 0) return;
    batchSetAmount(planId, batchAmount.trim());
    refresh();
  };

  if (!plan) return <div className="p-4 text-slate-500">方案不存在</div>;

  return (
    <div className="p-4 pb-24 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="text-slate-400 hover:text-slate-600 text-lg">&larr;</button>
        {editingName ? (
          <div className="flex-1 flex gap-2">
            <input
              type="text" value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm font-semibold"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
            />
            <button onClick={handleSaveName} className="text-xs px-2 py-1 bg-slate-800 text-white rounded">保存</button>
          </div>
        ) : (
          <h1
            className="text-lg font-bold text-slate-900 flex-1 cursor-pointer hover:text-slate-600"
            onClick={() => setEditingName(true)}
          >
            {plan.name}
          </h1>
        )}
        <button onClick={openAddForm} className="px-3 py-1.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900">
          + 添加产品
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">总投入金额</div>
          <div className="text-lg font-bold text-slate-900">¥ {fmtAmount(summary.totalInvestCny)}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">预估到期收益</div>
          <div className="text-lg font-bold text-emerald-700">¥ {fmtAmount(summary.totalExpectedReturn)}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">加权平均年化</div>
          <div className="text-lg font-bold text-slate-900">{D(summary.weightedReturn).toFixed(2)}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-400 mb-1">产品数量</div>
          <div className="text-lg font-bold text-slate-900">{summary.itemCount} 个</div>
        </div>
      </div>

      {/* Platform distribution */}
      {summary.byPlatform.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 mb-2">平台分布</div>
          <div className="space-y-1">
            {summary.byPlatform.map((p) => (
              <div key={p.platform} className="flex justify-between text-sm">
                <span>{p.platform}</span>
                <span className="text-slate-700 font-medium">¥ {fmtAmount(p.amountCny)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Return comparison chart (only when ≥2 items) */}
      {items.length >= 2 && (
        <ReturnChart items={items} />
      )}

      {/* Batch amount setter */}
      {items.length > 0 && (
        <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">统一金额</label>
          <input
            type="text" inputMode="decimal" value={batchAmount}
            onChange={(e) => setBatchAmount(e.target.value)}
            placeholder="如：50000"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            onKeyDown={(e) => e.key === 'Enter' && handleBatchAmount()}
          />
          <button
            onClick={handleBatchAmount}
            className="px-3 py-1.5 bg-slate-700 text-white text-xs rounded-lg font-medium hover:bg-slate-800 whitespace-nowrap"
          >
            应用到全部（{items.length}个）
          </button>
        </div>
      )}

      {/* Items list */}
      {items.length === 0 ? (
        <EmptyState message="此方案还没有配置项，点击「+ 添加产品」开始" />
      ) : (
        <div>
          <h2 className="text-sm font-semibold text-slate-700 mb-3">配置明细</h2>
          <div className="space-y-2">
            {items.map((item) => {
              const estRet = estimateItemReturn(item);
              const statusColors: Record<string, string> = { '计划中': 'bg-blue-100 text-blue-700', '已执行': 'bg-emerald-100 text-emerald-700', '已到期': 'bg-slate-100 text-slate-600' };
              return (
                <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-800">{item.product_name}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${statusColors[item.status] ?? 'bg-slate-100'}`}>
                          {item.status}
                        </span>
                        <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          {item.product_subtype ?? '到期自动型'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {item.platform} · {item.risk_level} · {item.currency}
                      </div>
                    </div>
                    {item.status === '计划中' && (
                      <div className="flex gap-1">
                        <button onClick={() => openEditForm(item)} className="text-xs px-2 py-1 text-slate-500 hover:text-slate-700">编辑</button>
                        <button onClick={() => handleDelete(item.id)} className="text-xs px-2 py-1 text-red-500 hover:text-red-700">删除</button>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
                    <div>
                      <span className="text-slate-400">投入本金</span>
                      <div className="text-sm font-medium text-slate-700">{fmtAmount(item.invest_amount)} {item.currency}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">预期年化</span>
                      <div className="text-sm font-medium text-slate-700">{item.expected_annual_return}%</div>
                    </div>
                    <div>
                      <span className="text-slate-400">期限</span>
                      <div className="text-sm font-medium text-slate-700">
                        {item.product_subtype === '现金管理' ? '无固定期限' :
                         item.product_subtype === '持有期固收' ? `至少${item.term_days}天可赎` :
                         item.term_days === 0 ? '活期' : `${item.term_days}天`}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">预估收益</span>
                      <div className="text-sm font-medium text-emerald-600">
                        {item.product_subtype === '现金管理' ? '见下方多周期预估' : `${estRet} ${item.currency}`}
                      </div>
                    </div>
                    {item.start_date && (
                      <div>
                        <span className="text-slate-400">投入日期</span>
                        <div className="text-sm font-medium text-slate-700">{item.start_date}</div>
                      </div>
                    )}
                    {item.end_date && item.term_days > 0 && (
                      <div>
                        <span className="text-slate-400">到期日期</span>
                        <div className="text-sm font-medium text-slate-700">{item.end_date}</div>
                      </div>
                    )}
                  </div>
                  {/* Multi-period projection for cash management */}
                  {item.product_subtype === '现金管理' && (
                    <div className="mt-2 pt-2 border-t border-slate-100">
                      <div className="text-xs text-slate-400 mb-1">多周期预估收益</div>
                      <div className="grid grid-cols-3 gap-1">
                        {multiPeriodProjection(item.invest_amount, item.expected_annual_return, [30, 60, 90, 120, 180, 365]).map((proj) => (
                          <div key={proj.days} className="text-center bg-slate-50 rounded py-1.5">
                            <div className="text-xs text-slate-400">{proj.days}天</div>
                            <div className="text-xs font-medium text-emerald-600">{proj.returnAmount}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {item.notes && <div className="text-xs text-slate-400 mt-2">📝 {item.notes}</div>}
                  {/* Execute button */}
                  {item.status === '计划中' && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      {executingId === item.id ? (
                        <div className="space-y-2">
                          <select
                            value={execAccountId ?? ''}
                            onChange={(e) => setExecAccountId(e.target.value ? parseInt(e.target.value) : null)}
                            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                          >
                            <option value="">选择资金来源账户</option>
                            {accounts.filter((a) => a.currency === item.currency).map((a) => (
                              <option key={a.id} value={a.id}>{a.name} ({a.platform}) — {a.balance} {a.currency}</option>
                            ))}
                          </select>
                          <div className="flex gap-2">
                            <button onClick={() => setExecutingId(null)} className="flex-1 text-xs px-2 py-1 rounded border border-slate-300 text-slate-600">取消</button>
                            <button onClick={() => handleExecute(item.id)} className="flex-1 text-xs px-2 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700">确认执行</button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => { setExecutingId(item.id); setExecAccountId(null); }}
                          className="w-full text-xs py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-medium"
                        >
                          ⚡ 执行 — 转为实际持仓
                        </button>
                      )}
                    </div>
                  )}
                  {item.status === '已执行' && item.converted_holding_id && (
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs text-emerald-600">✅ 已转为持仓 #{item.converted_holding_id}</span>
                      <button
                        onClick={() => handleRevert(item.id)}
                        className="text-xs px-2 py-1 text-amber-600 hover:text-amber-700 hover:bg-amber-50 rounded"
                      >
                        撤销
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add/Edit form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={() => setShowForm(false)}>
          <div
            className="bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-md p-6 mx-0 sm:mx-4 max-h-[90vh] overflow-y-auto safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-slate-900 mb-4">{editId ? '编辑产品' : '添加产品'}</h2>

            <div className="space-y-3">
              {/* Product subtype selector */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">产品类型 *</label>
                <div className="grid grid-cols-3 gap-2">
                  {PRODUCT_SUBTYPES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, product_subtype: st, term_days: st === '现金管理' ? '' : f.term_days }))}
                      className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${form.product_subtype === st ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'}`}
                    >
                      {st === '现金管理' ? '💰 现金管理' : st === '持有期固收' ? '🔒 持有期固收' : '📅 到期自动型'}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {form.product_subtype === '现金管理' ? '无固定期限，随存随取' :
                   form.product_subtype === '持有期固收' ? '至少持有一段天数后才可赎回' :
                   '固定封闭天数，到期自动兑付'}
                </p>
              </div>

              {/* Product catalog selector */}
              {catalogProducts.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">从产品目录选择（自动填充）</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const pid = parseInt(e.target.value);
                      const prod = catalogProducts.find((p) => p.id === pid);
                      if (!prod) return;
                      // Map catalog product_type to allocation product_subtype
                      const subtype = prod.product_type === '现金管理' ? '现金管理' : '到期自动型';
                      setForm((f) => ({
                        ...f,
                        product_name: prod.name,
                        expected_annual_return: prod.expected_annual_return ?? '',
                        term_days: subtype === '现金管理' ? '' : String(prod.term_days),
                        product_subtype: subtype,
                        risk_level: prod.risk_level,
                      }));
                    }}
                    className="w-full rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-sm text-indigo-700"
                  >
                    <option value="">— 手动输入 —</option>
                    {catalogProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.issuer} · {p.expected_annual_return ?? '—'}% · {p.term_days}天 · {p.risk_level}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">产品名称 *</label>
                <input type="text" value={form.product_name} onChange={(e) => setForm((f) => ({ ...f, product_name: e.target.value }))} placeholder="如：工银稳健理财A" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>

              {/* Linked account → auto-fill platform */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">关联账户（自动填充平台和币种）</label>
                <select
                  value={form.linked_account_id}
                  onChange={(e) => {
                    const accId = e.target.value;
                    const acc = accId ? accounts.find((a) => a.id === parseInt(accId)) : null;
                    setForm((f) => ({
                      ...f,
                      linked_account_id: accId,
                      platform: acc ? acc.platform : f.platform,
                      currency: acc ? acc.currency : f.currency,
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">手动输入（可选）</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} — {a.platform} ({a.currency})</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">平台 *</label>
                <input type="text" value={form.platform} onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value }))} placeholder="如：工商银行 / 微信 / 华泰证券" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">投入金额 *</label>
                  <input type="text" inputMode="decimal" value={form.invest_amount} onChange={(e) => setForm((f) => ({ ...f, invest_amount: e.target.value }))} placeholder="如：50000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">币种</label>
                  <select value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">预期年化 (%) *</label>
                  <input type="text" inputMode="decimal" value={form.expected_annual_return} onChange={(e) => setForm((f) => ({ ...f, expected_annual_return: e.target.value }))} placeholder="如：2.8" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                {form.product_subtype === '现金管理' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">期限（自动=0）</label>
                    <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-400">无固定期限</div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {form.product_subtype === '持有期固收' ? '最少持有天数 *' : '固定封闭天数 *'}
                    </label>
                    <input type="text" inputMode="numeric" value={form.term_days} onChange={(e) => setForm((f) => ({ ...f, term_days: e.target.value }))} placeholder={form.product_subtype === '持有期固收' ? '如：90' : '如：180'} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">风险等级</label>
                  <select value={form.risk_level} onChange={(e) => setForm((f) => ({ ...f, risk_level: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">投入日期</label>
                  <input type="date" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">备注</label>
                <input type="text" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="选填" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>

              {/* Preview */}
              {form.invest_amount && form.expected_annual_return && (
                form.product_subtype === '现金管理' ? (
                  <div className="bg-slate-50 rounded-lg p-3 text-xs">
                    <div className="text-slate-500 mb-2 font-medium">多周期预估收益（假设一直持有）</div>
                    <div className="space-y-1">
                      {multiPeriodProjection(form.invest_amount, form.expected_annual_return, [...PROJECTION_PERIODS]).map((proj) => (
                        <div key={proj.days} className="flex justify-between">
                          <span className="text-slate-500">{proj.days}天</span>
                          <span className="text-emerald-600 font-medium">{proj.returnAmount} {form.currency}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : form.term_days ? (
                  <div className="bg-slate-50 rounded-lg p-3 text-xs">
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">到期日期</span>
                      <span className="text-slate-700">{addDays(form.start_date || today(), parseInt(form.term_days))}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">预估到期收益</span>
                      <span className="text-emerald-600 font-medium">
                        {(() => {
                          try {
                            const p = D(form.invest_amount);
                            const r = D(form.expected_annual_return);
                            const d = D(form.term_days);
                            return `${p.times(r).div(100).times(d).div(365).toFixed(2)} ${form.currency}`;
                          } catch { return '—'; }
                        })()}
                      </span>
                    </div>
                  </div>
                ) : null
              )}
            </div>

            {formError && <p className="text-red-600 text-sm mt-3">{formError}</p>}

            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowForm(false)} className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium">取消</button>
              <button onClick={handleSave} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 text-white text-sm font-medium hover:bg-slate-900">
                {editId ? '保存修改' : '添加'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
