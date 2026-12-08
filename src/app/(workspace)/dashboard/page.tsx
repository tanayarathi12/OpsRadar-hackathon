import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CalendarCheck2,
  Clock,
  CreditCard,
  Inbox,
  TrendingUp,
} from 'lucide-react';
import { DashboardCharts, type RevenueBucket } from '@/components/DashboardCharts';
import { LoadDemoBanner } from '@/components/LoadDemoBanner';
import { StatusBadge } from '@/components/StatusBadge';
import { formatCurrency, formatDate, toISODate } from '@/lib/formatting';
import { analyzeOperations, resolveEffectivePaymentStatus } from '@/lib/intelligence-engine';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getAuthenticatedWorkspace();
  if (!session.user || !session.dataset) {
    redirect('/login');
  }

  if (!session.dataset.profile) {
    redirect('/onboarding');
  }

  const { dataset } = session;
  const currency = dataset.profile?.currency ?? 'INR';
  const now = new Date();
  const todayISO = toISODate(now);
  const report = analyzeOperations(dataset, now);
  const { metrics, summary, alerts, bookingBalances } = report;

  const isEmpty =
    dataset.enquiries.length === 0 &&
    dataset.bookings.length === 0 &&
    dataset.payments.length === 0;

  // Build 4 real 14-day revenue trend buckets ending today
  const revenueTrend: RevenueBucket[] = [];
  for (let i = 3; i >= 0; i--) {
    const end = new Date(now);
    end.setDate(end.getDate() - i * 14);
    const start = new Date(end);
    start.setDate(start.getDate() - 13);

    const startMs = new Date(`${toISODate(start)}T00:00:00Z`).getTime();
    const endMs = new Date(`${toISODate(end)}T23:59:59Z`).getTime();

    const collected = dataset.payments
      .filter((p) => p.status === 'paid' || p.status === 'partial')
      .filter((p) => {
        const ts = new Date(p.paid_at ?? p.created_at).getTime();
        return ts >= startMs && ts <= endMs;
      })
      .reduce((acc, p) => acc + Number(p.amount ?? 0), 0);

    revenueTrend.push({
      label: `${start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`,
      collected,
    });
  }

  const enquiryDistribution = [
    {
      name: 'New',
      count: dataset.enquiries.filter((e) => e.status === 'new').length,
      color: '#0284c7',
    },
    {
      name: 'Contacted',
      count: dataset.enquiries.filter((e) => e.status === 'contacted').length,
      color: '#6366f1',
    },
    {
      name: 'Qualified',
      count: dataset.enquiries.filter((e) => e.status === 'qualified').length,
      color: '#d97706',
    },
    {
      name: 'Converted',
      count: dataset.enquiries.filter((e) => e.status === 'converted').length,
      color: '#0d9488',
    },
    {
      name: 'Lost',
      count: dataset.enquiries.filter((e) => e.status === 'lost').length,
      color: '#64748b',
    },
  ];

  const recentEnquiries = dataset.enquiries.slice(0, 5);
  const upcomingBookings = dataset.bookings
    .filter((b) => b.status !== 'cancelled' && b.status !== 'completed' && b.booking_date >= todayISO)
    .slice(0, 5);

  const overdueList = dataset.payments.filter(
    (p) =>
      resolveEffectivePaymentStatus(p, todayISO) === 'overdue' &&
      (bookingBalances[p.booking_id]?.outstandingBalance ?? 0) > 0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time metrics and prioritized operational decisions for{' '}
            <span className="font-medium text-slate-800">
              {dataset.profile?.business_name}
            </span>
            .
          </p>
        </div>

        <Link
          href="/intelligence"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <BrainCircuit className="h-4 w-4 text-teal-400" />
          Open Intelligence Centre
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {isEmpty ? <LoadDemoBanner /> : null}

      {/* Top KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Enquiries</span>
            <Inbox className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {metrics.totalEnquiries}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.activeEnquiries} active · Conversion{' '}
            <span className="font-semibold text-slate-700">
              {metrics.conversionRate !== null
                ? `${metrics.conversionRate.toFixed(1)}%`
                : 'N/A'}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Bookings & Upcoming</span>
            <CalendarCheck2 className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {metrics.totalBookings}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.upcomingBookingsCount} upcoming · {metrics.confirmedBookingsCount} confirmed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Collected Revenue</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {formatCurrency(metrics.totalRevenue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Last 30d: {formatCurrency(metrics.recentRevenue30d, currency)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending & Overdue</span>
            <CreditCard className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {formatCurrency(metrics.pendingPaymentsAmount + metrics.overduePaymentsAmount, currency)}
          </p>
          <p className="mt-1 text-xs">
            <span className={overdueList.length > 0 ? 'font-semibold text-red-600' : 'text-slate-500'}>
              {formatCurrency(metrics.overduePaymentsAmount, currency)} overdue ({overdueList.length})
            </span>
          </p>
        </div>
      </div>

      {/* Priority Operational Alerts Preview */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Operational Risk Alerts
              </h2>
              <p className="text-xs text-slate-500">
                Health Score: <span className="font-semibold text-slate-800">{summary.healthScore}/100</span>{' '}
                · {summary.criticalCount} critical · {summary.highCount} high · {summary.mediumCount} medium
              </p>
            </div>
          </div>

          <Link
            href="/intelligence"
            className="text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            View all {summary.totalAlerts} recommendations →
          </Link>
        </div>

        {alerts.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            No active operational risks detected. All enquiries, bookings, capacity, and payments are healthy.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {alerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={alert.priorityLevel} />
                    <span className="rounded bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700">
                      Score {alert.priorityScore}/100
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {alert.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{alert.whatHappened}</p>
                  <p className="text-xs font-medium text-teal-800">
                    Next action: {alert.recommendedAction}
                  </p>
                </div>

                <Link
                  href={alert.relatedHref}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Inspect
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Business Insights Charts */}
      <DashboardCharts
        revenueTrend={revenueTrend}
        enquiryDistribution={enquiryDistribution}
        currency={currency}
      />

      {/* Recent Enquiries & Upcoming Bookings */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Enquiries</h2>
            <Link
              href="/enquiries"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Manage enquiries →
            </Link>
          </div>
          {recentEnquiries.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No enquiries recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentEnquiries.map((enq) => (
                <div
                  key={enq.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {enq.customer_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {enq.service_name} · Req {formatDate(enq.requested_date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-xs font-semibold tabular-nums text-slate-700">
                      {formatCurrency(enq.budget, currency)}
                    </span>
                    <StatusBadge value={enq.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Upcoming Bookings</h2>
            <Link
              href="/bookings"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Manage bookings →
            </Link>
          </div>
          {upcomingBookings.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No upcoming bookings scheduled.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingBookings.map((booking) => {
                const balance = bookingBalances[booking.id];
                return (
                  <div
                    key={booking.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {booking.customer_name}
                      </p>
                      <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                        <Clock className="h-3 w-3 shrink-0" />
                        {formatDate(booking.booking_date)} · {booking.service_name}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="text-right">
                        <p className="text-xs font-semibold tabular-nums text-slate-800">
                          {formatCurrency(booking.total_amount, currency)}
                        </p>
                        {balance && balance.outstandingBalance > 0 ? (
                          <p className="text-[11px] font-medium tabular-nums text-amber-700">
                            Due {formatCurrency(balance.outstandingBalance, currency)}
                          </p>
                        ) : (
                          <p className="text-[11px] text-emerald-700">Paid</p>
                        )}
                      </div>
                      <StatusBadge value={booking.status} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
