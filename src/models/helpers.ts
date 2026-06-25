export function rowToObject<T>(cols: string[], row: unknown[]): T {
  const obj: Record<string, unknown> = {};
  cols.forEach((c, i) => (obj[c] = row[i]));
  return obj as T;
}
