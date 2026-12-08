import type {
  BookingStatus,
  EnquiryStatus,
  PaymentStatus,
  PriorityLevel,
} from '@/lib/types';

const STATUS_STYLES: Record<string, string> = {
  // Enquiry statuses
  new: 'bg-sky-50 text-sky-700 border-sky-200',
  contacted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  qualified: 'bg-amber-50 text-amber-700 border-amber-200',
  converted: 'bg-teal-50 text-teal-700 border-teal-200',
  lost: 'bg-slate-100 text-slate-600 border-slate-200',

  // Booking statuses
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  confirmed: 'bg-teal-50 text-teal-700 border-teal-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',

  // Payment statuses
  partial: 'bg-sky-50 text-sky-700 border-sky-200',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',

  // Priority levels
  critical: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
  low: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function StatusBadge({
  value,
}: {
  value: EnquiryStatus | BookingStatus | PaymentStatus | PriorityLevel | string;
}) {
  const style = STATUS_STYLES[value] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${style}`}
    >
      {value}
    </span>
  );
}
