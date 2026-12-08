'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BrainCircuit,
  ChevronDown,
  ChevronUp,
  Info,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDate } from '@/lib/formatting';
import type { AlertCategory, IntelligenceReport, PriorityLevel } from '@/lib/types';

const CATEGORY_LABELS: Record<AlertCategory | 'all', string> = {
  all: 'All Categories',
  unanswered_enquiry: 'Unanswered Enquiries',
  upcoming_unpaid_booking: 'Upcoming Unpaid Bookings',
  overdue_payment: 'Overdue Payments',
  capacity_risk: 'Capacity Risk',
  conversion_performance: 'Conversion Performance',
  revenue_performance: 'Revenue Performance',
  operational_reminder: 'Operational Reminders',
};

const PRIORITY_FILTERS: Array<{ value: PriorityLevel | 'all'; label: string }> = [
  { value: 'all', label: 'All Priorities' },
  { value: 'critical', label: 'Critical (85–100)' },
  { value: 'high', label: 'High (65–84)' },
  { value: 'medium', label: 'Medium (40–64)' },
  { value: 'low', label: 'Low (0–39)' },
];

export function IntelligenceClient({ report }: { report: IntelligenceReport }) {
  const [categoryFilter, setCategoryFilter] = useState<AlertCategory | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'all'>('all');
  const [search, setSearch] = useState('');
  const [expandedScores, setExpandedScores] = useState<Record<string, boolean>>({});
  const [showMethodology, setShowMethodology] = useState(false);

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.alerts.filter((alert) => {
      if (categoryFilter !== 'all' && alert.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && alert.priorityLevel !== priorityFilter) return false;
      if (q) {
        const hay = `${alert.title} ${alert.whatHappened} ${alert.affectedRecordLabel} ${alert.recommendedAction}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report.alerts, categoryFilter, priorityFilter, search]);

  const toggleScore = (id: string) => {
    setExpandedScores((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
            <BrainCircuit className="h-3.5 w-3.5" />
            Deterministic Decision Engine
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Intelligence Centre
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Prioritized, explainable actions computed from live Supabase records using
            transparent weighted business rules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowMethodology((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Info className="h-4 w-4 text-teal-600" />
          {showMethodology ? 'Hide Scoring Model' : 'View Scoring Rules'}
        </button>
      </div>

      {showMethodology ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-700 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Transparent Priority Scoring Model (0–100)
          </h2>
          <p className="mt-1 text-slate-600">
            Every recommendation uses deterministic weighted rule points rather than
            random numbers or black-box predictions:
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">Priority Bands</p>
              <p className="mt-1">
                Critical: 85–100 · High: 65–84 · Medium: 40–64 · Low: 0–39
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">Rules A & B (Pipeline & Cash)</p>
              <p className="mt-1">
                Enquiries &gt;24h unanswered (+45 base, +8/day, +25 if date ≤1d). Unpaid
                bookings ≤3d (+55 base, +35 today / +30 tomorrow).
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">Rules C–F (Risk & Trends)</p>
              <p className="mt-1">
                Overdue (+60 base, +3/day). Capacity ≥80% warning / &gt;100% critical (90+).
                Conversion/Revenue guarded by minimum sample thresholds.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Operational Health</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {report.summary.healthScore}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'critical' ? 'all' : 'critical')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            priorityFilter === 'critical'
              ? 'border-red-400 bg-red-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-red-700">Critical Alerts</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-red-700">
            {report.summary.criticalCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'high' ? 'all' : 'high')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            priorityFilter === 'high'
              ? 'border-amber-400 bg-amber-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-amber-700">High Priority</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
            {report.summary.highCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'medium' ? 'all' : 'medium')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            priorityFilter === 'medium'
              ? 'border-sky-400 bg-sky-50'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-sky-700">Medium Priority</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700">
            {report.summary.mediumCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'low' ? 'all' : 'low')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            priorityFilter === 'low'
              ? 'border-slate-400 bg-slate-100'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-slate-600">Low / Reminders</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
            {report.summary.lowCount}
          </p>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(CATEGORY_LABELS) as Array<AlertCategory | 'all'>).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as PriorityLevel | 'all')}
            aria-label="Filter by priority level"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            {PRIORITY_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or action..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none sm:w-56"
            />
          </div>
        </div>
      </div>

      {/* Recommendations List */}
      {filteredAlerts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <ShieldCheck className="mx-auto h-10 w-10 text-teal-600" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {report.alerts.length === 0
              ? 'All operations look clear'
              : 'No recommendations match your active filters'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {report.alerts.length === 0
              ? 'No unanswered enquiries, unpaid urgent bookings, overdue receivables, or capacity risks were detected.'
              : 'Clear category or priority filters to view all operational alerts.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAlerts.map((alert) => {
            const isExpanded = Boolean(expandedScores[alert.id]);
            const borderAccent =
              alert.priorityLevel === 'critical'
                ? 'border-l-4 border-l-red-600'
                : alert.priorityLevel === 'high'
                  ? 'border-l-4 border-l-amber-500'
                  : alert.priorityLevel === 'medium'
                    ? 'border-l-4 border-l-sky-500'
                    : 'border-l-4 border-l-slate-400';

            return (
              <article
                key={alert.id}
                className={`rounded-xl border border-slate-200 bg-white p-5 shadow-xs ${borderAccent}`}
              >
                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={alert.priorityLevel} />
                      <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white">
                        Score {alert.priorityScore}/100
                      </span>
                      <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {CATEGORY_LABELS[alert.category]}
                      </span>
                      <span className="text-xs text-slate-500">
                        Relevant date: {formatDate(alert.relevantDate)}
                      </span>
                    </div>
                    <h2 className="mt-2.5 text-base font-semibold text-slate-900">
                      {alert.title}
                    </h2>
                  </div>

                  <Link
                    href={alert.relatedHref}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    Open Record
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        1. What happened
                      </p>
                      <p className="mt-1 text-sm text-slate-800">{alert.whatHappened}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        2. Why it is important
                      </p>
                      <p className="mt-1 text-sm text-slate-700">{alert.whyItMatters}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                        3. Recommended action
                      </p>
                      <p className="mt-1 text-sm font-medium text-slate-900">
                        {alert.recommendedAction}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        4. Affected record
                      </p>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {alert.affectedRecordLabel}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => toggleScore(alert.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    Score calculation breakdown ({alert.scoreBreakdown.length} factors)
                  </button>

                  {isExpanded ? (
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {alert.scoreBreakdown.map((factor, idx) => (
                        <div
                          key={`${alert.id}-factor-${idx}`}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between font-semibold text-slate-800">
                            <span>{factor.factor}</span>
                            <span className="tabular-nums text-teal-700">
                              +{factor.points}
                            </span>
                          </div>
                          <p className="mt-0.5 text-slate-600">{factor.detail}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
