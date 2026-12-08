'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createPaymentAction,
  deletePaymentAction,
  markPaymentPaidAction,
  updatePaymentAction,
} from '@/app/actions';
import { ConfirmModal } from '@/components/ConfirmModal';
import { StatusBadge } from '@/components/StatusBadge';
import { useToast } from '@/components/ToastProvider';
import { formatCurrency, formatDate } from '@/lib/formatting';
import { resolveEffectivePaymentStatus } from '@/lib/intelligence-engine';
import type {
  Booking,
  BookingBalanceSummary,
  Payment,
  PaymentStatus,
} from '@/lib/types';
import { PAYMENT_STATUSES, validatePaymentAgainstBooking } from '@/lib/validation';

interface PaymentsClientProps {
  payments: Payment[];
  bookings: Booking[];
  balances: Record<string, BookingBalanceSummary>;
  currency: string;
  todayISO: string;
  highlightId?: string;
  initialBookingId?: string;
}

interface PaymentFormState {
  booking_id: string;
  amount: string;
  due_date: string;
  status: PaymentStatus;
}

export function PaymentsClient({
  payments,
  bookings,
  balances,
  currency,
  todayISO,
  highlightId,
  initialBookingId,
}: PaymentsClientProps) {
  const router = useRouter();
  const { notify } = useToast();

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== 'cancelled'),
    [bookings]
  );

  const initialBooking = initialBookingId
    ? activeBookings.find((b) => b.id === initialBookingId)
    : undefined;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(Boolean(initialBooking));
  const [editing, setEditing] = useState<Payment | null>(null);
  const [form, setForm] = useState<PaymentFormState>(() => {
    if (initialBooking) {
      const bal = balances[initialBooking.id]?.outstandingBalance ?? initialBooking.total_amount;
      return {
        booking_id: initialBooking.id,
        amount: String(bal > 0 ? bal : initialBooking.total_amount),
        due_date: todayISO,
        status: 'paid',
      };
    }
    return {
      booking_id: activeBookings[0]?.id ?? '',
      amount: '',
      due_date: todayISO,
      status: 'paid',
    };
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);
  const [isPending, startTransition] = useTransition();

  const bookingMap = useMemo(
    () => new Map(bookings.map((b) => [b.id, b])),
    [bookings]
  );

  const totals = useMemo(() => {
    let collected = 0;
    let pending = 0;
    let overdue = 0;
    for (const p of payments) {
      const eff = resolveEffectivePaymentStatus(p, todayISO);
      const amt = Number(p.amount) || 0;
      if (eff === 'paid' || eff === 'partial') collected += amt;
      else if (eff === 'overdue') overdue += amt;
      else pending += amt;
    }
    return { collected, pending, overdue };
  }, [payments, todayISO]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      const eff = resolveEffectivePaymentStatus(p, todayISO);
      if (statusFilter !== 'all' && eff !== statusFilter) return false;
      if (q) {
        const booking = bookingMap.get(p.booking_id);
        const hay = `${booking?.customer_name ?? ''} ${booking?.service_name ?? ''} ${p.due_date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payments, todayISO, statusFilter, search, bookingMap]);

  const selectedBooking = bookingMap.get(form.booking_id);
  const selectedBalanceInfo = useMemo(() => {
    if (!selectedBooking) return null;
    const otherCollected = payments
      .filter(
        (p) =>
          p.booking_id === selectedBooking.id &&
          p.id !== editing?.id &&
          (p.status === 'paid' || p.status === 'partial')
      )
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const remaining = Math.max(0, Number(selectedBooking.total_amount) - otherCollected);
    return {
      total: Number(selectedBooking.total_amount),
      otherCollected,
      remaining,
    };
  }, [selectedBooking, payments, editing]);

  const openCreate = () => {
    const firstWithBalance =
      activeBookings.find((b) => (balances[b.id]?.outstandingBalance ?? 0) > 0) ??
      activeBookings[0];
    const defaultRemaining = firstWithBalance
      ? balances[firstWithBalance.id]?.outstandingBalance ?? firstWithBalance.total_amount
      : 0;

    setEditing(null);
    setForm({
      booking_id: firstWithBalance?.id ?? '',
      amount: defaultRemaining > 0 ? String(defaultRemaining) : '',
      due_date: todayISO,
      status: 'paid',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Payment) => {
    setEditing(p);
    setForm({
      booking_id: p.booking_id,
      amount: String(p.amount),
      due_date: p.due_date,
      status: p.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedBooking) {
      setFormError('Select a booking before recording a payment.');
      return;
    }

    const numericAmount = Number(form.amount);
    const validation = validatePaymentAgainstBooking({
      booking: {
        id: selectedBooking.id,
        total_amount: Number(selectedBooking.total_amount),
        status: selectedBooking.status,
      },
      existingPayments: payments,
      newAmount: numericAmount,
      newStatus: form.status,
      editingPaymentId: editing?.id ?? null,
    });

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    const payload = {
      booking_id: form.booking_id,
      amount: numericAmount,
      due_date: form.due_date,
      status: form.status,
      paid_at:
        form.status === 'paid' || form.status === 'partial'
          ? editing?.paid_at ?? new Date().toISOString()
          : null,
    };

    startTransition(async () => {
      const res = editing
        ? await updatePaymentAction(editing.id, payload)
        : await createPaymentAction(payload);

      if (!res.ok) {
        setFormError(res.error ?? 'Failed to save payment.');
        notify({ variant: 'error', title: 'Payment error', message: res.error });
        return;
      }

      notify({
        variant: 'success',
        title: editing ? 'Payment updated' : 'Payment recorded',
        message: 'Balances and intelligence alerts updated.',
      });
      setModalOpen(false);
      router.refresh();
    });
  };

  const handleMarkPaid = (p: Payment) => {
    startTransition(async () => {
      const res = await markPaymentPaidAction(p.id);
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Payment marked as paid',
          message: 'Outstanding balance updated.',
        });
        router.refresh();
      } else {
        notify({ variant: 'error', title: 'Could not mark paid', message: res.error });
      }
    });
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deletePaymentAction(deleteTarget.id);
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Payment deleted',
          message: 'Payment ledger updated.',
        });
        setDeleteTarget(null);
        router.refresh();
      } else {
        notify({ variant: 'error', title: 'Delete failed', message: res.error });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track collected revenue, partial payments, outstanding booking balances, and
            overdue receivables.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={activeBookings.length === 0}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Record Payment
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Collected</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
            {formatCurrency(totals.collected, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Scheduled Pending</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
            {formatCurrency(totals.pending, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Overdue Receivables</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-red-600">
            {formatCurrency(totals.overdue, currency)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(['all', ...PAYMENT_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or service..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none md:w-72"
          />
        </div>
      </div>

      {/* Payments Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No payment records found</p>
            <p className="mt-1 text-xs text-slate-500">
              {activeBookings.length === 0
                ? 'Create a booking first before recording payments.'
                : 'Record a payment against an active booking to track balances.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Booking & Customer</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Booking Outstanding</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const booking = bookingMap.get(item.booking_id);
                  const balance = balances[item.booking_id];
                  const effectiveStatus = resolveEffectivePaymentStatus(item, todayISO);
                  const autoDetectedOverdue =
                    item.status === 'pending' && effectiveStatus === 'overdue';
                  const isHighlighted = highlightId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className={isHighlighted ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-slate-900">
                          {booking?.customer_name ?? 'Unknown customer'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {booking?.service_name ?? 'Booking'} · Total{' '}
                          {formatCurrency(booking?.total_amount ?? 0, currency)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top font-semibold tabular-nums text-slate-900">
                        {formatCurrency(item.amount, currency)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top text-slate-700">
                        {formatDate(item.due_date)}
                        {item.paid_at ? (
                          <span className="block text-[11px] text-emerald-700">
                            Paid {formatDate(item.paid_at)}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge value={effectiveStatus} />
                          {autoDetectedOverdue ? (
                            <span className="text-[10px] font-medium text-red-600">
                              Auto-detected past due
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top text-xs">
                        {balance ? (
                          balance.outstandingBalance > 0 ? (
                            <span className="font-semibold tabular-nums text-amber-700">
                              {formatCurrency(balance.outstandingBalance, currency)} left
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700">Settled</span>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {effectiveStatus === 'pending' || effectiveStatus === 'overdue' ? (
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(item)}
                              disabled={isPending}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark Paid
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label="Edit payment"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            aria-label="Delete payment"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? 'Edit Payment Record' : 'Record Payment'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Booking *
                </label>
                <select
                  required
                  value={form.booking_id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const bal = balances[nextId]?.outstandingBalance ?? 0;
                    setForm({
                      ...form,
                      booking_id: nextId,
                      amount: !editing && bal > 0 ? String(bal) : form.amount,
                    });
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {activeBookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.customer_name} — {b.service_name} ({formatDate(b.booking_date)})
                    </option>
                  ))}
                </select>
              </div>

              {selectedBalanceInfo ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <div className="flex justify-between">
                    <span>Booking Total:</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(selectedBalanceInfo.total, currency)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>Already Paid:</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(selectedBalanceInfo.otherCollected, currency)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 text-slate-900">
                    <span className="font-semibold">Remaining Balance:</span>
                    <span className="font-bold tabular-nums text-teal-700">
                      {formatCurrency(selectedBalanceInfo.remaining, currency)}
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Amount ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={selectedBalanceInfo?.remaining ?? undefined}
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Status</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as PaymentStatus })
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-teal-600 focus:outline-none"
                >
                  {PAYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {editing ? 'Save Payment' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete payment record?"
        description="Deleting this payment record will recalculate the booking's outstanding balance and operational alerts."
        loading={isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
