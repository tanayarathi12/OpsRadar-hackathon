'use client';

import React, { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CreditCard,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createBookingAction,
  deleteBookingAction,
  updateBookingAction,
  updateBookingStatusAction,
} from '@/app/actions';
import { ConfirmModal } from '@/components/ConfirmModal';
import { StatusBadge } from '@/components/StatusBadge';
import { useToast } from '@/components/ToastProvider';
import { formatCurrency, formatDate, toISODate } from '@/lib/formatting';
import type {
  Booking,
  BookingBalanceSummary,
  BookingStatus,
  Enquiry,
} from '@/lib/types';
import { BOOKING_STATUSES } from '@/lib/validation';

interface BookingsClientProps {
  bookings: Booking[];
  enquiries: Enquiry[];
  balances: Record<string, BookingBalanceSummary>;
  dailyCapacity: number;
  currency: string;
  highlightId?: string;
  initialDateFilter?: string;
  fromEnquiryId?: string;
}

interface BookingFormState {
  enquiry_id: string;
  customer_name: string;
  service_name: string;
  booking_date: string;
  total_amount: string;
  status: BookingStatus;
}

export function BookingsClient({
  bookings,
  enquiries,
  balances,
  dailyCapacity,
  currency,
  highlightId,
  initialDateFilter,
  fromEnquiryId,
}: BookingsClientProps) {
  const router = useRouter();
  const { notify } = useToast();

  const initialSourceEnquiry = fromEnquiryId
    ? enquiries.find((e) => e.id === fromEnquiryId)
    : undefined;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [dateFilter, setDateFilter] = useState(initialDateFilter ?? '');
  const [modalOpen, setModalOpen] = useState(Boolean(initialSourceEnquiry));
  const [editing, setEditing] = useState<Booking | null>(null);
  const [form, setForm] = useState<BookingFormState>(() => {
    if (initialSourceEnquiry) {
      return {
        enquiry_id: initialSourceEnquiry.id,
        customer_name: initialSourceEnquiry.customer_name,
        service_name: initialSourceEnquiry.service_name,
        booking_date: initialSourceEnquiry.requested_date,
        total_amount: String(initialSourceEnquiry.budget),
        status: 'confirmed',
      };
    }
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return {
      enquiry_id: '',
      customer_name: '',
      service_name: '',
      booking_date: toISODate(tomorrow),
      total_amount: '0',
      status: 'pending',
    };
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);
  const [isPending, startTransition] = useTransition();

  const enquiryMap = useMemo(
    () => new Map(enquiries.map((e) => [e.id, e])),
    [enquiries]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (dateFilter && b.booking_date !== dateFilter) return false;
      if (q) {
        const hay = `${b.customer_name} ${b.service_name} ${b.booking_date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, search, statusFilter, dateFilter]);

  const confirmedOnFormDate = useMemo(() => {
    return bookings.filter(
      (b) =>
        b.booking_date === form.booking_date &&
        b.status === 'confirmed' &&
        b.id !== editing?.id
    ).length;
  }, [bookings, form.booking_date, editing]);

  const openCreate = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setEditing(null);
    setForm({
      enquiry_id: '',
      customer_name: '',
      service_name: '',
      booking_date: toISODate(tomorrow),
      total_amount: '0',
      status: 'pending',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Booking) => {
    setEditing(item);
    setForm({
      enquiry_id: item.enquiry_id ?? '',
      customer_name: item.customer_name,
      service_name: item.service_name,
      booking_date: item.booking_date,
      total_amount: String(item.total_amount),
      status: item.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleEnquirySelect = (enquiryId: string) => {
    const enq = enquiryMap.get(enquiryId);
    if (enq && !editing) {
      setForm({
        ...form,
        enquiry_id: enquiryId,
        customer_name: enq.customer_name,
        service_name: enq.service_name,
        booking_date: enq.requested_date,
        total_amount: String(enq.budget),
      });
    } else {
      setForm({ ...form, enquiry_id: enquiryId });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      enquiry_id: form.enquiry_id || null,
      customer_name: form.customer_name,
      service_name: form.service_name,
      booking_date: form.booking_date,
      total_amount: Number(form.total_amount),
      status: form.status,
    };

    startTransition(async () => {
      const res = editing
        ? await updateBookingAction(editing.id, payload)
        : await createBookingAction(payload);

      if (!res.ok) {
        setFormError(res.error ?? 'Unable to save booking.');
        notify({ variant: 'error', title: 'Booking save failed', message: res.error });
        return;
      }

      notify({
        variant: 'success',
        title: editing ? 'Booking updated' : 'Booking created',
        message: 'Capacity and payment risk rules recalculated.',
      });
      setModalOpen(false);
      router.refresh();
    });
  };

  const handleStatusChange = (id: string, status: BookingStatus) => {
    startTransition(async () => {
      const res = await updateBookingStatusAction(id, status);
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Booking status updated',
          message: `Marked as ${status}.`,
        });
        router.refresh();
      } else {
        notify({ variant: 'error', title: 'Update failed', message: res.error });
      }
    });
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deleteBookingAction(deleteTarget.id);
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Booking deleted',
          message: `Removed booking for ${deleteTarget.customer_name}.`,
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Bookings</h1>
          <p className="mt-1 text-sm text-slate-600">
            Schedule services, manage daily capacity ({dailyCapacity}/day), and monitor
            booking balances.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" />
          New Booking
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...BOOKING_STATUSES] as const).map((status) => (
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
          {dateFilter ? (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800"
            >
              Date: {formatDate(dateFilter)}
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by booking date"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
          />
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or service..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none sm:w-64"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No bookings found</p>
            <p className="mt-1 text-xs text-slate-500">
              {bookings.length === 0
                ? 'Create your first booking or convert an enquiry.'
                : 'Clear your date or status filters to see all bookings.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer & Service</th>
                  <th className="px-4 py-3">Booking Date</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const balance = balances[item.id];
                  const linkedEnquiry = item.enquiry_id
                    ? enquiryMap.get(item.enquiry_id)
                    : null;
                  const isHighlighted = highlightId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className={isHighlighted ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-slate-900">{item.customer_name}</p>
                        <p className="text-xs text-slate-600">{item.service_name}</p>
                        {linkedEnquiry ? (
                          <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            From enquiry ({linkedEnquiry.customer_name})
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top text-slate-700">
                        {formatDate(item.booking_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top font-semibold tabular-nums text-slate-900">
                        {formatCurrency(item.total_amount, currency)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top text-xs">
                        {item.status === 'cancelled' ? (
                          <span className="text-slate-400">Cancelled</span>
                        ) : balance && balance.outstandingBalance > 0 ? (
                          <div>
                            <p className="font-semibold tabular-nums text-amber-700">
                              {formatCurrency(balance.outstandingBalance, currency)} due
                            </p>
                            <p className="text-[11px] tabular-nums text-slate-500">
                              Paid {formatCurrency(balance.paidAmount, currency)}
                            </p>
                          </div>
                        ) : (
                          <span className="font-semibold text-emerald-700">Paid in full</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        <div className="flex items-center gap-2">
                          <StatusBadge value={item.status} />
                          <select
                            aria-label={`Change status for ${item.customer_name}`}
                            value={item.status}
                            disabled={isPending}
                            onChange={(e) =>
                              handleStatusChange(item.id, e.target.value as BookingStatus)
                            }
                            className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-700"
                          >
                            {BOOKING_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {item.status !== 'cancelled' &&
                          (balance?.outstandingBalance ?? item.total_amount) > 0 ? (
                            <Link
                              href={`/payments?booking=${item.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-100"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </Link>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Edit ${item.customer_name}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete ${item.customer_name}`}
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
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">
                {editing ? 'Edit Booking' : 'New Service Booking'}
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
                  Link to Enquiry (optional)
                </label>
                <select
                  value={form.enquiry_id}
                  onChange={(e) => handleEnquirySelect(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">Standalone booking (no linked enquiry)</option>
                  {enquiries.map((enq) => (
                    <option key={enq.id} value={enq.id}>
                      {enq.customer_name} — {enq.service_name} ({enq.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.customer_name}
                    onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Service *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.service_name}
                    onChange={(e) => setForm({ ...form, service_name: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Booking Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.booking_date}
                    onChange={(e) => setForm({ ...form, booking_date: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Total Amount ({currency}) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.total_amount}
                    onChange={(e) => setForm({ ...form, total_amount: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as BookingStatus })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-teal-600 focus:outline-none"
                  >
                    {BOOKING_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Capacity check for {formatDate(form.booking_date)}:{' '}
                <span className="font-semibold">
                  {confirmedOnFormDate + (form.status === 'confirmed' ? 1 : 0)} / {dailyCapacity}
                </span>{' '}
                confirmed slots
                {confirmedOnFormDate + (form.status === 'confirmed' ? 1 : 0) > dailyCapacity ? (
                  <span className="ml-1 font-semibold text-red-600">
                    (Exceeds daily capacity!)
                  </span>
                ) : null}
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
                  {editing ? 'Save Changes' : 'Create Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete booking?"
        description={`Deleting the booking for ${deleteTarget?.customer_name ?? 'this customer'} will also remove its linked payment records.`}
        loading={isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
