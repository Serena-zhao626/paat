import * as XLSX from 'xlsx';
import { exportAllData } from './jsonExport';

export function downloadExcel(): void {
  const data = exportAllData();
  const flatRows: Record<string, unknown>[] = [];

  for (const [table, records] of Object.entries(data)) {
    for (const r of records) {
      flatRows.push({ 表: table, ...r });
    }
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(flatRows);
  XLSX.utils.book_append_sheet(wb, ws, '全部数据');

  const todayStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `backup_${todayStr}.xlsx`);
}
