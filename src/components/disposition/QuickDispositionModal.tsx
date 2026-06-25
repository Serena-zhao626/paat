import { useState } from 'react';
import type { Holding } from '../../types';
import { DISPOSITION_TYPES } from '../../constants';
import { useDispositions } from '../../hooks/useDispositions';
import { useDB } from '../../hooks/useDB';
import { today } from '../../utils/date';

interface Props {
  holding: Holding;
  onClose: () => void;
}

export function QuickDispositionModal({ holding, onClose }: Props) {
  const [dispositionType, setDispositionType] = useState<string>(DISPOSITION_TYPES[0]!);
  const [actualAmount, setActualAmount] = useState('');
  const [redeemAmount, setRedeemAmount] = useState('');
  const [dispDate, setDispDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const { dispose } = useDispositions();
  const { refresh } = useDB();

  const handleSubmit = () => {
    setError('');
    if (!actualAmount.trim()) { setError('实际到手金额不能为空'); return; }
    if (!/^\d+(\.\d+)?$/.test(actualAmount.trim())) { setError('实际到手金额格式不正确'); return; }
    if (dispositionType === '部分赎回') {
      if (!redeemAmount.trim()) { setError('部分赎回需填写本次赎回金额'); return; }
      if (!/^\d+(\.\d+)?$/.test(redeemAmount.trim())) { setError('赎回金额格式不正确'); return; }
    }
    try {
      dispose(holding.id, dispositionType, actualAmount.trim(), notes.trim() || null, dispDate,
        dispositionType === '部分赎回' ? redeemAmount.trim() : null);
      refresh();
      onClose();
    } catch (e: any) {
      setError(e?.message ?? '处置失败');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="bg-white rounded-t-xl sm:rounded-xl shadow-xl w-full sm:max-w-md p-6 mx-0 sm:mx-4 max-h-[90vh] overflow-y-auto safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-slate-900 mb-4">处置持仓</h2>
        <div className="text-sm text-slate-600 mb-4 bg-slate-50 rounded-lg p-3">
          <p className="font-medium text-slate-800">{holding.product_name}</p>
          <p>本金 {holding.principal} {holding.currency} · 预期年化 {holding.expected_annual_return ?? '—'}%</p>
          <p>起息 {holding.start_date}{holding.end_date ? ` · 到期 ${holding.end_date}` : ''}</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">处置方式 *</label>
            <select
              value={dispositionType}
              onChange={(e) => setDispositionType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            >
              {DISPOSITION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {dispositionType === '部分赎回' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">本次赎回金额 *</label>
              <input
                type="text" inputMode="decimal" value={redeemAmount}
                onChange={(e) => setRedeemAmount(e.target.value)}
                placeholder="从本金中赎回的金额"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">实际到手金额 *</label>
            <input
              type="text" inputMode="decimal" value={actualAmount}
              onChange={(e) => setActualAmount(e.target.value)}
              placeholder="赎回实际拿到的总金额（含收益）"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">处置日期 *</label>
            <input
              type="date" value={dispDate}
              onChange={(e) => setDispDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">备注</label>
            <input
              type="text" value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="如'当时觉得利率要降，所以锁了长期'"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
        </div>

        {error && <p className="text-red-600 text-sm mt-4">{error}</p>}

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium">
            取消
          </button>
          <button onClick={handleSubmit} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 text-white text-sm font-medium hover:bg-slate-900">
            保存处置
          </button>
        </div>
      </div>
    </div>
  );
}
