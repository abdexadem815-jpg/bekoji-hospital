import type { AppointmentStatus } from '../../../shared/types.ts';

type StatusValue = AppointmentStatus | 'Active' | 'Inactive';

const STATUS_STYLES: Record<StatusValue, string> = {
  Scheduled: 'bg-blue-50 text-blue-800 border-blue-200',
  Confirmed: 'bg-[#E6F2F1] text-[#0F5E59] border-[#99D5D0]',
  'Checked In': 'bg-amber-50 text-amber-800 border-amber-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  'No Show': 'bg-slate-100 text-slate-700 border-slate-300',
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-300',
};

export function StatusTag({ status }: { status: StatusValue }) {
  const classes = STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700 border-slate-300';
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${classes}`}
    >
      {status}
    </span>
  );
}
