import { useState } from 'react';
import { useSettings } from '../../hooks/useSettings';
import { CURRENCY_PAIRS } from '../../constants';
import { downloadJSON, exportAllData } from '../../importExport/jsonExport';
import { downloadExcel } from '../../importExport/excelExport';
import { readJSONFile, importAllData, validateImportData } from '../../importExport/jsonImport';
import { readExcelFile } from '../../importExport/excelImport';
import { getDBOrThrow } from '../../db/connection';
import { useDB } from '../../hooks/useDB';
import { useSyncContext } from '../../context/SyncContext';
import { D } from '../../utils/decimal';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { SyncSection } from './SyncSection';

export function SettingsPage() {
  const { waterline, rates, saveWaterline, saveAllRates, load } = useSettings();
  const { refresh } = useDB();
  const sync = useSyncContext();

  const [wl, setWl] = useState(waterline);
  const [rateValues, setRateValues] = useState<Record<string, string>>({});
  const [importData, setImportData] = useState<Record<string, unknown[]> | null>(null);
  const [importPreview, setImportPreview] = useState<{ tablesFound: string[]; totalRows: number } | null>(null);
  const [importError, setImportError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleSaveWaterline = () => {
    try {
      const d = D(wl);
      if (d.lt(0)) return;
      saveWaterline(wl);
      setSuccessMsg('水位线已保存');
      setTimeout(() => setSuccessMsg(''), 2000);
    } catch {}
  };

  const handleSaveRates = () => {
    const pairs = CURRENCY_PAIRS.map((p) => ({ pair: p.pair, rate: rateValues[p.pair] ?? '' }));
    saveAllRates(pairs);
    setSuccessMsg('汇率已保存');
    setTimeout(() => setSuccessMsg(''), 2000);
    refresh();
  };

  const handleFileImport = async (file: File, isExcel: boolean) => {
    setImportError('');
    try {
      let data: Record<string, unknown[]>;
      if (isExcel) {
        const result = await readExcelFile(file);
        if (!result.preview.valid) { setImportError(result.preview.errors.join('; ')); return; }
        data = result.data;
        setImportPreview({ tablesFound: result.preview.tablesFound, totalRows: result.preview.totalRows });
      } else {
        data = await readJSONFile(file);
        const preview = validateImportData(data);
        if (!preview.valid) { setImportError(preview.errors.join('; ')); return; }
        setImportPreview({ tablesFound: preview.tablesFound, totalRows: preview.totalRows });
      }
      setImportData(data);
      setShowConfirm(true);
    } catch (e: any) {
      setImportError(e?.message ?? '导入失败');
    }
  };

  const confirmImport = () => {
    if (!importData) return;
    try {
      importAllData(getDBOrThrow(), importData);
      setImportData(null);
      setImportPreview(null);
      setShowConfirm(false);
      load();
      refresh();
      setSuccessMsg('导入完成，数据已替换');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (e: any) {
      setImportError(e?.message ?? '导入失败');
      setShowConfirm(false);
    }
  };

  const rateMap = Object.fromEntries(rates.map((r) => [r.currency_pair, r]));

  return (
    <div className="p-4 pb-24 space-y-6">
      <h1 className="text-xl font-bold text-slate-900">设置</h1>

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-sm text-emerald-700">
          {successMsg}
        </div>
      )}

      {/* Waterline */}
      <section>
        <h2 className="text-sm font-semibold text-slate-700 mb-3">活期水位线</h2>
        <div className="flex gap-3">
          <input
            type="text" inputMode="decimal" value={wl}
            onChange={(e) => setWl(e.target.value)}
            placeholder="10000"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
          />
          <button
            onClick={handleSaveWaterline}
            className="px-4 py-2.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900"
          >
            保存
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-1.5">可自由支配金额超出此值时提醒</p>
      </section>

      {/* Exchange rates */}
      <section>
        <h2 className="text-sm font-semibold text-slate-700 mb-3">汇率</h2>
        <div className="space-y-3">
          {CURRENCY_PAIRS.map(({ pair, label }) => {
            const existing = rateMap[pair];
            const initVal = rateValues[pair] !== undefined ? rateValues[pair] : existing?.rate ?? '';
            return (
              <div key={pair}>
                <label className="block text-xs text-slate-500 mb-1">
                  {label} ({pair})
                  {existing && <span className="ml-2 text-slate-300">上次更新：{existing.updated_date}</span>}
                </label>
                <input
                  type="text" inputMode="decimal"
                  value={initVal}
                  onChange={(e) => setRateValues((prev) => ({ ...prev, [pair]: e.target.value }))}
                  placeholder="如 9.15"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>
            );
          })}
        </div>
        <button
          onClick={handleSaveRates}
          className="mt-3 px-4 py-2.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900"
        >
          保存全部汇率
        </button>
      </section>

      {/* Import / Export */}
      <section>
        <h2 className="text-sm font-semibold text-slate-700 mb-3">数据备份 / 导入导出</h2>
        <div className="flex flex-wrap gap-3 mb-4">
          <button
            onClick={() => downloadJSON(exportAllData())}
            className="px-4 py-2.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900"
          >
            ⬇ 导出 JSON
          </button>
          <button
            onClick={downloadExcel}
            className="px-4 py-2.5 bg-slate-800 text-white text-sm rounded-lg font-medium hover:bg-slate-900"
          >
            ⬇ 导出 Excel
          </button>
        </div>

        {importError && (
          <div className="bg-red-50 rounded-lg px-4 py-2.5 text-sm text-red-600 mb-3">{importError}</div>
        )}

        <div className="space-y-2">
          <label className="block">
            <span className="text-xs text-slate-500">导入 JSON 备份</span>
            <input
              type="file" accept=".json"
              onChange={(e) => e.target.files?.[0] && handleFileImport(e.target.files[0], false)}
              className="block mt-1 text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-sm file:bg-slate-100 file:text-slate-700"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-500">导入 Excel 备份</span>
            <input
              type="file" accept=".xlsx,.xls"
              onChange={(e) => e.target.files?.[0] && handleFileImport(e.target.files[0], true)}
              className="block mt-1 text-sm text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-sm file:bg-slate-100 file:text-slate-700"
            />
          </label>
        </div>
        <p className="text-xs text-slate-400 mt-2">导入将全量替换当前数据，请先导出备份。</p>
      </section>

      {/* Import confirmation */}
      {showConfirm && importPreview && (
        <ConfirmDialog
          title="确认导入"
          message={`检测到 ${importPreview.tablesFound.length} 个数据表：${importPreview.tablesFound.join(', ')}，共 ${importPreview.totalRows} 条记录。导入将覆盖当前所有数据，确认继续？`}
          confirmLabel="确认导入"
          variant="danger"
          onConfirm={confirmImport}
          onCancel={() => { setShowConfirm(false); setImportData(null); setImportPreview(null); }}
        />
      )}

      {/* Sync */}
      <SyncSection sync={sync} />
    </div>
  );
}
