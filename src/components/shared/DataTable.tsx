interface DataTableProps {
  data: Record<string, string>[];
  columns?: string[];
  compact?: boolean;
}

export function DataTable({ data, columns, compact }: DataTableProps) {
  if (!data.length) return null;
  const keys = columns ?? Object.keys(data[0]!);

  if (compact) {
    return (
      <div className="space-y-1">
        {data.map((row, i) => (
          <div key={i} className="flex justify-between text-sm py-1.5 px-1 border-b border-slate-100 last:border-0">
            <span className="text-slate-600">{String(row[keys[0]!] ?? '')}</span>
            <span className="text-slate-900 font-medium">{String(row[keys[1]!] ?? '')}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto -mx-4 sm:mx-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            {keys.map((k) => (
              <th key={k} className="text-left py-2 px-3 text-slate-500 font-medium whitespace-nowrap">{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={i} className="border-b border-slate-100 last:border-0">
              {keys.map((k) => (
                <td key={k} className="py-2 px-3 text-slate-700 whitespace-nowrap">{String(row[k] ?? '')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
