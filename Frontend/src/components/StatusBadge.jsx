import { cn } from '../lib/utils.js';

const STYLES = {
  verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  settled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  online: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  unsettled: 'bg-amber-50 text-amber-700 border-amber-200',
  requested: 'bg-amber-50 text-amber-700 border-amber-200',
  arrived: 'bg-amber-50 text-amber-700 border-amber-200',

  accepted: 'bg-sky-50 text-sky-700 border-sky-200',
  started: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  refunded: 'bg-purple-50 text-purple-700 border-purple-200',

  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
  offline: 'bg-slate-100 text-slate-600 border-slate-200',
  no_revenue: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function StatusBadge({ status, label, className }) {
  const key = String(status || '').toLowerCase();
  const display = label || String(status || 'unknown').replace(/_/g, ' ');
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium capitalize leading-none',
        STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200',
        className
      )}
    >
      {display}
    </span>
  );
}
