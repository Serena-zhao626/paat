import { useState, useEffect, useMemo } from 'react';
import { useDB } from '../../hooks/useDB';
import { getAllAccounts, createAccount, updateAccount, deleteAccount } from '../../models/account';
import { getAllHoldings, createHolding, updateHolding, deleteHolding } from '../../models/holding';
import { getAllCashflowEvents, createCashflowEvent, updateCashflowEvent, deleteCashflowEvent } from '../../models/cashflow';
import { CURRENCIES, ACCOUNT_TYPES, REGIONS, HOLDING_TYPES, RISK_LEVELS } from '../../constants';
import { today } from '../../utils/date';
import type { Account, Holding, CashflowEvent } from '../../types';
import { EmptyState } from '../shared/EmptyState';

type Tab = 'accounts' | 'holdings' | 'cashflow';

interface Props {
  onClose: () => void;
}

export function DataManager({ onClose }: Props) {
  const { db, refresh: refreshDB } = useDB();
  const [tab, setTab] = useState<Tab>('accounts');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [cashflows, setCashflows] = useState<CashflowEvent[]>([]);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formError, setFormError] = useState('');

  // Account form
  const [acct, setAcct] = useState({ name: '', platform: '', account_type: '银行', currency: 'CNY', region: '境内', balance: '' });
  // Holding form
  const [hold, setHold] = useState({ account_id: '', product_name: '', holding_type: '定期理财', principal: '', currency: 'CNY', expected_annual_return: '', start_date: today(), end_date: '', risk_level: 'PR2', reason: '' });
  // Cashflow form
  const [cf, setCf] = useState({ event_type: '支出', name: '', amount: '', currency: 'CNY', account_id: '', notes: '', is_recurring: 0, cycle: 'monthly', event_date: today() });

  const loadData = () => {
    try { setAccounts(getAllAccounts()); } catch {}
    try { setHoldings(getAllHoldings()); } catch {}
    try { setCashflows(getAllCashflowEvents()); } catch {}
  };
  useEffect(() => { if (db) loadData(); }, [db]);

  const resetAccountForm = () => setAcct({ name: '', platform: '', account_type: '银行', currency: 'CNY', region: '境内', balance: '' });
  const resetHoldingForm = () => setHold({ account_id: '', product_name: '', holding_type: '定期理财', principal: '', currency: 'CNY', expected_annual_return: '', start_date: today(), end_date: '', risk_level: 'PR2', reason: '' });
  const resetCFForm = () => setCf({ event_type: '支出', name: '', amount: '', currency: 'CNY', account_id: '', notes: '', is_recurring: 0, cycle: 'monthly', event_date: today() });

  // ═══ Account handlers ═══
  const handleSaveAccount = () => {
    setFormError('');
    if (!acct.name.trim()) { setFormError('名称不能为空'); return; }
    if (!acct.platform.trim()) { setFormError('平台不能为空'); return; }
    if (!acct.balance.trim() || !/^-?\d+(\.\d+)?$/.test(acct.balance.trim())) { setFormError('余额格式不正确'); return; }
    try {
      if (editingId) {
        updateAccount(editingId, acct.name.trim(), acct.platform.trim(), acct.account_type, acct.currency, acct.region, acct.balance.trim());
      } else {
        createAccount(acct.name.trim(), acct.platform.trim(), acct.account_type, acct.currency, acct.region, acct.balance.trim());
      }
      setShowForm(false); loadData(); refreshDB();
    } catch (e: any) { setFormError(e?.message ?? '保存失败'); }
  };

  const handleEditAccount = (a: Account) => {
    setEditingId(a.id);
    setAcct({ name: a.name, platform: a.platform, account_type: a.account_type, currency: a.currency, region: a.region, balance: a.balance });
    setShowForm(true);
  };

  const handleDeleteAccount = (id: number) => {
    if (!window.confirm('删除账户将同时删除关联的持仓和收支记录。确认？')) return;
    deleteAccount(id); loadData(); refreshDB();
  };

  // ═══ Holding handlers ═══
  const handleSaveHolding = () => {
    setFormError('');
    if (!hold.product_name.trim()) { setFormError('产品名称不能为空'); return; }
    if (!hold.account_id) { setFormError('请选择关联账户'); return; }
    if (!hold.principal.trim() || !/^\d+(\.\d+)?$/.test(hold.principal.trim())) { setFormError('本金格式不正确'); return; }
    try {
      const endDate = hold.end_date.trim() || null;
      const expRet = hold.expected_annual_return.trim() || null;
      const reason = hold.reason.trim() || null;
      if (editingId) {
        updateHolding(editingId, parseInt(hold.account_id), hold.product_name.trim(), hold.holding_type, hold.principal.trim(), hold.currency, expRet, hold.start_date, endDate, hold.risk_level, reason);
      } else {
        createHolding(parseInt(hold.account_id), hold.product_name.trim(), hold.holding_type, hold.principal.trim(), hold.currency, expRet, hold.start_date, endDate, hold.risk_level, reason);
      }
      setShowForm(false); loadData(); refreshDB();
    } catch (e: any) { setFormError(e?.message ?? '保存失败'); }
  };

  const handleEditHolding = (h: Holding) => {
    setEditingId(h.id);
    setHold({ account_id: String(h.account_id), product_name: h.product_name, holding_type: h.holding_type, principal: h.principal, currency: h.currency, expected_annual_return: h.expected_annual_return ?? '', start_date: h.start_date, end_date: h.end_date ?? '', risk_level: h.risk_level ?? 'PR2', reason: h.reason ?? '' });
    setShowForm(true);
  };

  const handleDeleteHolding = (id: number) => {
    if (!window.confirm('确认删除此持仓？')) return;
    deleteHolding(id); loadData(); refreshDB();
  };

  // ═══ Cashflow handlers ═══
  const handleSaveCashflow = () => {
    setFormError('');
    if (!cf.name.trim()) { setFormError('名称不能为空'); return; }
    if (!cf.amount.trim() || !/^\d+(\.\d+)?$/.test(cf.amount.trim())) { setFormError('金额格式不正确'); return; }
    try {
      const acctId = cf.account_id ? parseInt(cf.account_id) : null;
      const notes = cf.notes.trim() || null;
      const cycle = cf.is_recurring ? cf.cycle : null;
      if (editingId) {
        updateCashflowEvent(editingId, cf.event_type, cf.name.trim(), cf.amount.trim(), cf.currency, acctId, notes, cf.is_recurring, cycle, cf.event_date);
      } else {
        createCashflowEvent(cf.event_type, cf.name.trim(), cf.amount.trim(), cf.currency, acctId, notes, cf.is_recurring, cycle, cf.event_date);
      }
      setShowForm(false); loadData(); refreshDB();
    } catch (e: any) { setFormError(e?.message ?? '保存失败'); }
  };

  const handleEditCashflow = (c: CashflowEvent) => {
    setEditingId(c.id);
    setCf({ event_type: c.event_type, name: c.name, amount: c.amount, currency: c.currency, account_id: c.account_id ? String(c.account_id) : '', notes: c.notes ?? '', is_recurring: c.is_recurring, cycle: c.cycle ?? 'monthly', event_date: c.event_date });
    setShowForm(true);
  };

  const handleDeleteCashflow = (id: number) => {
    if (!window.confirm('确认删除此收支事件？')) return;
    deleteCashflowEvent(id); loadData(); refreshDB();
  };

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'accounts', label: '账户', count: accounts.length },
    { key: 'holdings', label: '持仓', count: holdings.length },
    { key: 'cashflow', label: '收支', count: cashflows.length },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-lg p-6 mx-0 sm:mx-4 max-h-[92vh] overflow-y-auto safe-bottom flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">数据管理</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1 mb-4">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${tab === t.key ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {/* Add button */}
        <button
          onClick={() => {
            setEditingId(null); setFormError('');
            if (tab === 'accounts') resetAccountForm();
            else if (tab === 'holdings') resetHoldingForm();
            else resetCFForm();
            setShowForm(true);
          }}
          className="w-full py-2 mb-3 rounded-lg border-2 border-dashed border-slate-300 text-slate-500 text-sm hover:border-slate-400 hover:text-slate-700"
        >
          + 添加{tab === 'accounts' ? '账户' : tab === 'holdings' ? '持仓' : '收支'}
        </button>

        {/* List */}
        <div className="space-y-2 flex-1 overflow-y-auto">
          {tab === 'accounts' && (
            accounts.length === 0 ? <EmptyState message="暂无账户" /> :
            accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800">{a.name}</div>
                  <div className="text-xs text-slate-400">{a.platform} · {a.account_type} · {a.currency} · {a.region}</div>
                </div>
                <div className="text-sm font-medium text-slate-700 mr-3">{a.balance} {a.currency}</div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => handleEditAccount(a)} className="text-xs px-2 py-1 text-slate-500 hover:text-slate-700">编辑</button>
                  <button onClick={() => handleDeleteAccount(a.id)} className="text-xs px-2 py-1 text-red-500 hover:text-red-700">删除</button>
                </div>
              </div>
            ))
          )}

          {tab === 'holdings' && (
            holdings.length === 0 ? <EmptyState message="暂无持仓" /> :
            holdings.map((h) => (
              <div key={h.id} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800">{h.product_name}</div>
                  <div className="text-xs text-slate-400">
                    {h.account_name} · {h.holding_type} · {h.principal} {h.currency}
                    {h.expected_annual_return && ` · ${h.expected_annual_return}%`}
                    {h.end_date && ` · 到期 ${h.end_date}`}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => handleEditHolding(h)} className="text-xs px-2 py-1 text-slate-500 hover:text-slate-700">编辑</button>
                  <button onClick={() => handleDeleteHolding(h.id)} className="text-xs px-2 py-1 text-red-500 hover:text-red-700">删除</button>
                </div>
              </div>
            ))
          )}

          {tab === 'cashflow' && (
            cashflows.length === 0 ? <EmptyState message="暂无收支事件" /> :
            cashflows.map((c) => (
              <div key={c.id} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-800">
                    <span className={c.event_type === '收入' ? 'text-emerald-600' : 'text-red-500'}>{c.event_type === '收入' ? '🟢' : '🔴'}</span> {c.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {c.amount} {c.currency} · {c.event_date}
                    {c.is_recurring ? ` · 每${c.cycle}` : ''}
                    {c.account_name ? ` · ${c.account_name}` : ''}
                    {c.notes ? ` · ${c.notes}` : ''}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => handleEditCashflow(c)} className="text-xs px-2 py-1 text-slate-500 hover:text-slate-700">编辑</button>
                  <button onClick={() => handleDeleteCashflow(c.id)} className="text-xs px-2 py-1 text-red-500 hover:text-red-700">删除</button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Form Modal */}
        {showForm && (
          <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/30" onClick={() => setShowForm(false)}>
            <div className="bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-md p-6 mx-0 sm:mx-4 max-h-[85vh] overflow-y-auto safe-bottom" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-base font-semibold text-slate-900 mb-4">
                {editingId ? '编辑' : '添加'}{tab === 'accounts' ? '账户' : tab === 'holdings' ? '持仓' : '收支'}
              </h3>

              <div className="space-y-3">
                {tab === 'accounts' && (<>
                  <input type="text" placeholder="账户名称 *" value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input type="text" placeholder="平台 (如 工商银行/微信/支付宝) *" value={acct.platform} onChange={(e) => setAcct({ ...acct, platform: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <div className="grid grid-cols-2 gap-3">
                    <select value={acct.account_type} onChange={(e) => setAcct({ ...acct, account_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={acct.currency} onChange={(e) => setAcct({ ...acct, currency: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select value={acct.region} onChange={(e) => setAcct({ ...acct, region: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <input type="text" inputMode="decimal" placeholder="余额 *" value={acct.balance} onChange={(e) => setAcct({ ...acct, balance: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </>)}

                {tab === 'holdings' && (<>
                  <select value={hold.account_id} onChange={(e) => setHold({ ...hold, account_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option value="">选择关联账户 *</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.platform})</option>)}
                  </select>
                  <input type="text" placeholder="产品名称 *" value={hold.product_name} onChange={(e) => setHold({ ...hold, product_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <div className="grid grid-cols-2 gap-3">
                    <select value={hold.holding_type} onChange={(e) => setHold({ ...hold, holding_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {HOLDING_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={hold.currency} onChange={(e) => setHold({ ...hold, currency: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input type="text" inputMode="decimal" placeholder="本金 *" value={hold.principal} onChange={(e) => setHold({ ...hold, principal: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    <input type="text" inputMode="decimal" placeholder="预期年化 %" value={hold.expected_annual_return} onChange={(e) => setHold({ ...hold, expected_annual_return: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input type="date" value={hold.start_date} onChange={(e) => setHold({ ...hold, start_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    <input type="date" value={hold.end_date} onChange={(e) => setHold({ ...hold, end_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select value={hold.risk_level} onChange={(e) => setHold({ ...hold, risk_level: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <input type="text" placeholder="备注" value={hold.reason} onChange={(e) => setHold({ ...hold, reason: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </>)}

                {tab === 'cashflow' && (<>
                  <div className="grid grid-cols-2 gap-3">
                    <select value={cf.event_type} onChange={(e) => setCf({ ...cf, event_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      <option value="收入">收入</option>
                      <option value="支出">支出</option>
                    </select>
                    <select value={cf.currency} onChange={(e) => setCf({ ...cf, currency: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <input type="text" placeholder="事件名称 *" value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <div className="grid grid-cols-2 gap-3">
                    <input type="text" inputMode="decimal" placeholder="金额 *" value={cf.amount} onChange={(e) => setCf({ ...cf, amount: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    <input type="date" value={cf.event_date} onChange={(e) => setCf({ ...cf, event_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <select value={cf.account_id} onChange={(e) => setCf({ ...cf, account_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option value="">关联账户（可选）</option>
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.platform})</option>)}
                  </select>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-sm text-slate-600">
                      <input type="checkbox" checked={cf.is_recurring === 1} onChange={(e) => setCf({ ...cf, is_recurring: e.target.checked ? 1 : 0 })} />
                      定期重复
                    </label>
                    {cf.is_recurring === 1 && (
                      <select value={cf.cycle} onChange={(e) => setCf({ ...cf, cycle: e.target.value })} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                        <option value="daily">每天</option>
                        <option value="weekly">每周</option>
                        <option value="monthly">每月</option>
                        <option value="yearly">每年</option>
                      </select>
                    )}
                  </div>
                  <input type="text" placeholder="备注" value={cf.notes} onChange={(e) => setCf({ ...cf, notes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </>)}
              </div>

              {formError && <p className="text-red-600 text-sm mt-3">{formError}</p>}

              <div className="flex gap-3 mt-5">
                <button onClick={() => setShowForm(false)} className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium">取消</button>
                <button
                  onClick={tab === 'accounts' ? handleSaveAccount : tab === 'holdings' ? handleSaveHolding : handleSaveCashflow}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 text-white text-sm font-medium hover:bg-slate-900"
                >
                  {editingId ? '保存' : '添加'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
