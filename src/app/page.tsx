import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  CalendarCheck2,
  CreditCard,
  Inbox,
  ShieldCheck,
} from 'lucide-react';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

const DECISION_RULES = [
  {
    code: 'Rule A',
    title: 'Unanswered Enquiries',
    description:
      'Flags leads untouched for over 24 hours and escalates priority score as the requested service date approaches.',
  },
  {
    code: 'Rule B',
    title: 'Upcoming Unpaid Bookings',
    description:
      'Surfaces bookings within the next 3 days that still carry an unpaid balance so you can lock in commitment.',
  },
  {
    code: 'Rule C',
    title: 'Overdue Payments',
    description:
      'Detects invoices past their due date, computes exact outstanding receivables, and ranks recovery urgency.',
  },
  {
    code: 'Rule D',
    title: 'Capacity Risk',
    description:
      'Monitors confirmed bookings against daily capacity — warning at 80%+ utilization and alerting critically above 100%.',
  },
  {
    code: 'Rule E',
    title: 'Conversion Performance',
    description:
      'Evaluates 30-day enquiry-to-booking conversion with statistical sample-size guards to prevent false alarms.',
  },
  {
    code: 'Rule F',
    title: 'Revenue Performance',
    description:
      'Compares recent 30-day collected revenue against the prior equivalent period when baseline data is sufficient.',
  },
];

export default async function HomePage() {
  const session = await getAuthenticatedWorkspace();
  const isLoggedIn = Boolean(session.user);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-slate-900">
                OpsRadar
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Intelligent Business Operations
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <section className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            <BrainCircuit className="h-3.5 w-3.5" />
            Explainable Deterministic Decision Engine
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Stop storing operational data without knowing what to do next.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            OpsRadar connects your customer enquiries, service bookings, capacity limits,
            and payment receivables in PostgreSQL — then explains exactly which risks need
            your attention today, why they matter, and what action to take first.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={isLoggedIn ? '/dashboard' : '/signup'}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {isLoggedIn ? 'Go to Dashboard' : 'Launch Your Workspace'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign In
            </Link>
          </div>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Inbox,
              title: 'Enquiry Pipeline',
              text: 'Track lead contact timestamps, requested dates, budgets, and conversion.',
            },
            {
              icon: CalendarCheck2,
              title: 'Booking & Capacity',
              text: 'Manage confirmed schedules against daily service slot capacity.',
            },
            {
              icon: CreditCard,
              title: 'Payment Integrity',
              text: 'Prevent overpayments, track partial settlements, and spot overdue dues.',
            },
            {
              icon: ShieldCheck,
              title: 'Tenant Isolation (RLS)',
              text: 'Row-Level Security ensures every business only reads its own records.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-teal-700">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-sm font-semibold text-slate-900">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.text}</p>
              </div>
            );
          })}
        </section>

        <section className="mt-14 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Six Transparent Operational Decision Rules
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Every alert includes a deterministic 0–100 priority score, clear reasoning,
                and direct navigation to the affected record.
              </p>
            </div>
            <span className="text-xs font-medium text-teal-700">
              Zero black-box AI · Auditable math
            </span>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DECISION_RULES.map((rule) => (
              <div
                key={rule.code}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <span className="inline-block rounded bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-teal-300">
                  {rule.code}
                </span>
                <h3 className="mt-2.5 text-sm font-semibold text-slate-900">
                  {rule.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {rule.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
