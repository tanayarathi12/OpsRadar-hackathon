'use client';

import React, { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CalendarPlus,
  Edit3,
  Loader2,
  Mail,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  createEnquiryAction,
  deleteEnquiryAction,
  markEnquiryContactedAction,
  updateEnquiryAction,
} from '@/app/actions';
import { ConfirmModal } from '@/components/ConfirmModal';
import { StatusBadge } from '@/components/StatusBadge';
import { useToast } from '@/components/ToastProvider';
import { formatCurrency, formatDate, formatRelativeHours, toISODate } from '@/lib/formatting';
import type { Enquiry, EnquiryStatus } from '@/lib/types';
import { ENQUIRY_STATUSES } from '@/lib/validation';

interface EnquiriesClientProps {
  enquiries: Enquiry[];
  currency: string;
  highlightId?: string;
}

interface EnquiryFormState {
  customer_name: string;
  phone: string;
  email: string;
  service_name: string;
  requested_date: string;
  budget: string;
  status: EnquiryStatus;
  last_contacted_at: string;
  notes: string;
}

function makeEmptyForm(): EnquiryFormState {
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 3);
  return {
    customer_name: '',
    phone: '',
    email: '',
    service_name: '',
    requested_date: toISODate(nextWeek),
    budget: '0',
    status: 'new',
    last_contacted_at: '',
    notes: '',
  };
}

export function EnquiriesClient({
  enquiries,
  currency,
  highlightId,
}: EnquiriesClientProps) {
  const router = useRouter();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<EnquiryStatus | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Enquiry | null>(null);
  const [form, setForm] = useState<EnquiryFormState>(makeEmptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Enquiry | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.customer_name} ${item.service_name} ${item.phone} ${item.email} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enquiries, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(makeEmptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Enquiry) => {
    setEditing(item);
    setForm({
      customer_name: item.customer_name,
      phone: item.phone,
      email: item.email,
      service_name: item.service_name,
      requested_date: item.requested_date,
      budget: String(item.budget),
      status: item.status,
      last_contacted_at: item.last_contacted_at
        ? item.last_contacted_at.slice(0, 16)
        : '',
      notes: item.notes,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = {
      customer_name: form.customer_name,
      phone: form.phone,
      email: form.email,
      service_name: form.service_name,
      requested_date: form.requested_date,
      budget: Number(form.budget),
      status: form.status,
      last_contacted_at: form.last_contacted_at
        ? new Date(form.last_contacted_at).toISOString()
        : null,
      notes: form.notes,
    };

    startTransition(async () => {
      const res = editing
        ? await updateEnquiryAction(editing.id, payload)
        : await createEnquiryAction(payload);

      if (!res.ok) {
        setFormError(res.error ?? 'Failed to save enquiry.');
        notify({ variant: 'error', title: 'Enquiry save failed', message: res.error });
        return;
      }

      notify({
        variant: 'success',
        title: editing ? 'Enquiry updated' : 'Enquiry created',
        message: 'Intelligence recommendations updated.',
      });
      setModalOpen(false);
      router.refresh();
    });
  };

  const handleLogContact = (item: Enquiry) => {
    startTransition(async () => {
      const res = await markEnquiryContactedAction(item.id);
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Contact logged',
          message: `Updated last contacted time for ${item.customer_name}.`,
        });
        router.refresh();
      } else {
        notify({ variant: 'error', title: 'Action failed', message: res.error });
      }
    });
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deleteEnquiryAction(deleteTarget.id);
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Enquiry deleted',
          message: `${deleteTarget.customer_name}'s enquiry has been removed.`,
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Enquiries</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track incoming leads, follow-up cadence, requested service dates, and conversion.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" />
          New Enquiry
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(['all', ...ENQUIRY_STATUSES] as const).map((status) => (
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
            placeholder="Search customer, service, phone..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none md:w-72"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">No enquiries found</p>
            <p className="mt-1 text-xs text-slate-500">
              {enquiries.length === 0
                ? 'Create your first customer enquiry or load the Demo Workspace.'
                : 'Adjust your search query or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Requested Service</th>
                  <th className="px-4 py-3">Req. Date</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Contacted</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const isHighlighted = highlightId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={isHighlighted ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-slate-900">{item.customer_name}</p>
                        <div className="mt-0.5 space-y-0.5 text-xs text-slate-500">
                          {item.phone ? (
                            <p className="flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {item.phone}
                            </p>
                          ) : null}
                          {item.email ? (
                            <p className="flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {item.email}
                            </p>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-medium text-slate-800">{item.service_name}</p>
                        {item.notes ? (
                          <p className="mt-0.5 line-clamp-2 max-w-xs text-xs text-slate-500">
                            {item.notes}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top text-slate-700">
                        {formatDate(item.requested_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top font-semibold tabular-nums text-slate-900">
                        {formatCurrency(item.budget, currency)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top">
                        <StatusBadge value={item.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 align-top text-xs text-slate-600">
                        {item.last_contacted_at ? (
                          <span>
                            {formatRelativeHours(item.last_contacted_at)}
                            <span className="block text-[11px] text-slate-400">
                              {formatDate(item.last_contacted_at)}
                            </span>
                          </span>
                        ) : (
                          <span className="font-medium text-amber-700">Never contacted</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {item.status !== 'converted' && item.status !== 'lost' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleLogContact(item)}
                                disabled={isPending}
                                title="Log contact now"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <PhoneCall className="h-3.5 w-3.5 text-teal-600" />
                                Contacted
                              </button>
                              <Link
                                href={`/bookings?fromEnquiry=${item.id}`}
                                title="Convert to booking"
                                className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-100"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                                Book
                              </Link>
                            </>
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
                {editing ? 'Edit Enquiry' : 'New Customer Enquiry'}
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
                  <label className="block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="client@example.com"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Requested Service *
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
                    Requested Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.requested_date}
                    onChange={(e) => setForm({ ...form, requested_date: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Budget ({currency}) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={form.budget}
                    onChange={(e) => setForm({ ...form, budget: e.target.value })}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as EnquiryStatus })
                    }
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-teal-600 focus:outline-none"
                  >
                    {ENQUIRY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Last Contacted At (optional)
                </label>
                <input
                  type="datetime-local"
                  value={form.last_contacted_at}
                  onChange={(e) =>
                    setForm({ ...form, last_contacted_at: e.target.value })
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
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
                  {editing ? 'Save Changes' : 'Create Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete enquiry?"
        description={`Are you sure you want to permanently delete the enquiry from ${deleteTarget?.customer_name ?? 'this customer'}?`}
        loading={isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
