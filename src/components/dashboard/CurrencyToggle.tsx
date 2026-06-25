import type { CurrencyView } from '../../types';

export function CurrencyToggle({ view, onChange }: { view: CurrencyView; onChange: (v: CurrencyView) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
      <button
        onClick={() => onChange('cny')}
        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
          view === 'cny' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
        }`}
      >
        ¥ CNY
      </button>
      <button
        onClick={() => onChange('orig')}
        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
          view === 'orig' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
        }`}
      >
        原币
      </button>
    </div>
  );
}
