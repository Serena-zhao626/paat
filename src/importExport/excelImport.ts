import * as XLSX from 'xlsx';
import { getDBOrThrow } from '../db/connection';
import { importAllData, validateImportData } from './jsonImport';
import type { ImportPreview } from './jsonImport';

export async function readExcelFile(file: File): Promise<{ data: Record<string, unknown[]>; preview: ImportPreview }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]!];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws);

  // Group by "表" column
  const grouped: Record<string, unknown[]> = {};
  for (const row of rows) {
    const table = row['表'] as string;
    if (!table) continue;
    const { 表, ...rest } = row;
    if (!grouped[table]) grouped[table] = [];
    grouped[table]!.push(rest);
  }

  const preview = validateImportData(grouped);
  return { data: grouped, preview };
}
