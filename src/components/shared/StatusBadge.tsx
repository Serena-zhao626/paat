import { STATUS_LABELS } from '../../constants';

const statusColors: Record<string, string> = {
  '持有中': 'bg-emerald-100 text-emerald-700',
  '已到期': 'bg-amber-100 text-amber-700',
  '提前赎回': 'bg-gray-100 text-gray-500',
  '已处置': 'bg-blue-100 text-blue-700',
};

export function StatusBadge({ status }: { status: string }) {
  const emoji = STATUS_LABELS[status] ?? '';
  const cls = statusColors[status] ?? 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${cls}`}>
      {emoji} {status}
    </span>
  );
}
