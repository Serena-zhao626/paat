import { useState, useMemo, useEffect } from 'react';
import { useDB } from '../../hooks/useDB';
import {
  getAllProducts, createProduct, updateProduct, deleteProduct, setProductAvailable,
} from '../../models/product';
import { RISK_LEVELS } from '../../constants';
import { fmtAmount } from '../../utils/decimal';
import type { Product } from '../../types';
import { EmptyState } from '../shared/EmptyState';

const PRODUCT_TYPES = ['定期理财', '结构性存款', '现金管理', '场外公募基金'] as const;

export function ProductCatalogPage() {
  const { db } = useDB();
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [filter, setFilter] = useState(''); // search by name/issuer

  const [form, setForm] = useState({
    name: '', issuer: '', product_type: '定期理财' as string,
    risk_level: 'PR2' as string, term_days: '',
    expected_annual_return: '', expected_return_min: '', expected_return_max: '',
    capital_protected: 1, min_purchase: '',
  });

  const refresh = () => {
    try { setProducts(getAllProducts()); } catch {}
  };
  useEffect(() => { if (db) refresh(); }, [db]);

  const filtered = useMemo(() => {
    if (!filter.trim()) return products;
    const q = filter.trim().toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.issuer.toLowerCase().includes(q));
  }, [products, filter]);

  const resetForm = () => setForm({
    name: '', issuer: '', product_type: '定期理财', risk_level: 'PR2',
    term_days: '', expected_annual_return: '', expected_return_min: '',
    expected_return_max: '', capital_protected: 1, min_purchase: '',
  });

  const openAdd = () => { setEditId(null); resetForm(); setFormError(''); setShowForm(true); };
  const openEdit = (p: Product) => {
    setEditId(p.id);
    setForm({
      name: p.name, issuer: p.issuer, product_type: p.product_type,
      risk_level: p.risk_level, term_days: String(p.term_days),
      expected_annual_return: p.expected_annual_return ?? '',
      expected_return_min: p.expected_return_min ?? '',
      expected_return_max: p.expected_return_max ?? '',
      capital_protected: p.capital_protected, min_purchase: p.min_purchase ?? '',
    });
    setFormError('');
    setShowForm(true);
  };

  const handleSave = () => {
    setFormError('');
    if (!form.name.trim()) { setFormError('产品名称不能为空'); return; }
    if (!form.issuer.trim()) { setFormError('发行机构不能为空'); return; }
    if (!form.term_days.trim() || !/^\d+$/.test(form.term_days.trim())) {
      setFormError('期限天数需为整数'); return;
    }
    try {
      const expRet = form.expected_annual_return.trim() || null;
      const expMin = form.expected_return_min.trim() || null;
      const expMax = form.expected_return_max.trim() || null;
      const minPur = form.min_purchase.trim() || null;
      if (editId) {
        updateProduct(editId, form.name.trim(), form.issuer.trim(), form.product_type,
          form.risk_level, parseInt(form.term_days), expRet, expMin, expMax,
          form.capital_protected, minPur);
      } else {
        createProduct(form.name.trim(), form.issuer.trim(), form.product_type,
          form.risk_level, parseInt(form.term_days), expRet, expMin, expMax,
          form.capital_protected, minPur);
      }
      setShowForm(false); refresh();
    } catch (e: any) { setFormError(e?.message ?? '保存失败'); }
  };

  const handleDelete = (id: number) => {
    if (!window.confirm('确认删除此产品？')) return;
    deleteProduct(id); refresh();
  };

  const handleToggle = (p: Product) => {
    setProductAvailable(p.id, p.still_available ? 0 : 1);
    refresh();
  };

  const typeColors: Record<string, string> = {
    '定期理财': 'bg-blue-100 text-blue-700',
    '结构性存款': 'bg-purple-100 text-purple-700',
    '现金管理': 'bg-emerald-100 text-emerald-700',
    '场外公募基金': 'bg-amber-100 text-amber-700',
  };

  return (
    <div className="p-4 pb-24 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">产品目录</h1>
        <button onClick={openAdd} className="px-3 py-1.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900">
          + 添加产品
        </button>
      </div>

      {/* Search */}
      <input
        type="text" value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="搜索产品名称或发行机构..."
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
      />

      {/* Product list */}
      {filtered.length === 0 ? (
        <EmptyState message={filter ? '没有匹配的产品' : '暂无产品，点击「+ 添加产品」录入银行/平台在售的产品信息'} />
      ) : (
        <div className="space-y-2">
          {filtered.map((p) => (
            <div key={p.id} className={`bg-white border rounded-xl p-4 ${p.still_available ? 'border-slate-200' : 'border-slate-100 opacity-60'}`}>
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-slate-800">{p.name}</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${typeColors[p.product_type] ?? 'bg-slate-100'}`}>
                      {p.product_type}
                    </span>
                    {!p.still_available && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-red-100 text-red-600">已下架</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    {p.issuer} · {p.risk_level} · {p.capital_protected ? '保本' : '非保本'}
                    {p.min_purchase && ` · 起购${fmtAmount(p.min_purchase)}`}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 mb-3">
                <div>
                  <span className="text-slate-400">期限</span>
                  <div className="text-sm font-medium text-slate-700">{p.term_days}天</div>
                </div>
                <div>
                  <span className="text-slate-400">预期年化</span>
                  <div className="text-sm font-medium text-slate-700">
                    {p.expected_annual_return ? `${p.expected_annual_return}%` : '—'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">录入日期</span>
                  <div className="text-sm font-medium text-slate-700">{p.entry_date}</div>
                </div>
              </div>
              {p.expected_return_min && p.expected_return_max && (
                <div className="text-xs text-slate-400 mb-3">
                  收益区间：{p.expected_return_min}% ~ {p.expected_return_max}%
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => openEdit(p)} className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">编辑</button>
                <button onClick={() => handleToggle(p)} className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">
                  {p.still_available ? '标为下架' : '标为上架'}
                </button>
                <button onClick={() => handleDelete(p.id)} className="text-xs px-2.5 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50">删除</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={() => setShowForm(false)}>
          <div className="bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-md p-6 mx-0 sm:mx-4 max-h-[90vh] overflow-y-auto safe-bottom" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-900 mb-4">{editId ? '编辑产品' : '添加产品'}</h2>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">产品名称 *</label>
                  <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="如：工银稳健14天" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">发行机构 *</label>
                  <input type="text" value={form.issuer} onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))} placeholder="如：工商银行" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">产品类型</label>
                  <select value={form.product_type} onChange={(e) => setForm((f) => ({ ...f, product_type: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    {PRODUCT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">风险等级</label>
                  <select value={form.risk_level} onChange={(e) => setForm((f) => ({ ...f, risk_level: e.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">期限（天）*</label>
                  <input type="text" inputMode="numeric" value={form.term_days} onChange={(e) => setForm((f) => ({ ...f, term_days: e.target.value }))} placeholder="如：90" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">起购金额</label>
                  <input type="text" inputMode="decimal" value={form.min_purchase} onChange={(e) => setForm((f) => ({ ...f, min_purchase: e.target.value }))} placeholder="如：10000" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">预期年化 (%)</label>
                  <input type="text" inputMode="decimal" value={form.expected_annual_return} onChange={(e) => setForm((f) => ({ ...f, expected_annual_return: e.target.value }))} placeholder="如：2.8" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input type="checkbox" checked={form.capital_protected === 1} onChange={(e) => setForm((f) => ({ ...f, capital_protected: e.target.checked ? 1 : 0 }))} />
                    保本
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">收益下限 (%)</label>
                  <input type="text" inputMode="decimal" value={form.expected_return_min} onChange={(e) => setForm((f) => ({ ...f, expected_return_min: e.target.value }))} placeholder="结构性存款用" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">收益上限 (%)</label>
                  <input type="text" inputMode="decimal" value={form.expected_return_max} onChange={(e) => setForm((f) => ({ ...f, expected_return_max: e.target.value }))} placeholder="结构性存款用" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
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
