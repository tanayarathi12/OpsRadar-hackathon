'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, CheckCircle2, DatabaseZap, Loader2, ArrowRight } from 'lucide-react';
import { loadDemoWorkspaceAction, upsertBusinessProfileAction } from '@/app/actions';
import { useToast } from '@/components/ToastProvider';
import type { BusinessProfile } from '@/lib/types';

const INDUSTRIES = [
  'Facility & Cleaning Services',
  'Home & Commercial Maintenance',
  'Consulting & Advisory',
  'Healthcare & Wellness Clinic',
  'Events & Photography Studio',
  'Digital & Creative Agency',
  'Fitness & Personal Training',
  'Automotive & Repair',
  'Other Service Business',
];

export function OnboardingClient({
  profile,
}: {
  profile: BusinessProfile | null;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [businessName, setBusinessName] = useState(profile?.business_name ?? '');
  const [industry, setIndustry] = useState(profile?.industry ?? INDUSTRIES[0]);
  const [currency, setCurrency] = useState(profile?.currency ?? 'INR');
  const [dailyCapacity, setDailyCapacity] = useState(
    String(profile?.daily_capacity ?? 4)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaveTransition] = useTransition();
  const [isLoadingDemo, startDemoTransition] = useTransition();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startSaveTransition(async () => {
      const res = await upsertBusinessProfileAction({
        business_name: businessName,
        industry,
        currency,
        daily_capacity: Number(dailyCapacity),
      });

      if (!res.ok) {
        setError(res.error ?? 'Unable to save business profile.');
        notify({
          variant: 'error',
          title: 'Validation error',
          message: res.error,
        });
        return;
      }

      notify({
        variant: 'success',
        title: profile ? 'Business settings updated' : 'Business profile created',
        message: 'Your capacity threshold is now live in the Intelligence Engine.',
      });
      router.push('/dashboard');
      router.refresh();
    });
  };

  const handleLoadDemo = () => {
    setError(null);
    startDemoTransition(async () => {
      if (!profile) {
        const saveRes = await upsertBusinessProfileAction({
          business_name: businessName.trim() || 'OpsRadar Demo Services',
          industry: industry.trim() || INDUSTRIES[0],
          currency,
          daily_capacity: Number(dailyCapacity) || 4,
        });
        if (!saveRes.ok) {
          setError(saveRes.error ?? 'Save business details before loading demo data.');
          return;
        }
      }

      const res = await loadDemoWorkspaceAction();
      if (!res.ok) {
        setError(res.error ?? 'Failed to load demo workspace.');
        notify({
          variant: 'error',
          title: 'Demo load failed',
          message: res.error,
        });
        return;
      }

      notify({
        variant: 'success',
        title: 'Demo workspace ready',
        message: 'Realistic enquiries, bookings, and payments saved to Supabase.',
      });
      router.push('/intelligence');
      router.refresh();
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {profile ? 'Business Profile & Capacity Settings' : 'Set up your OpsRadar workspace'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          OpsRadar uses your daily service capacity and currency to calculate utilization
          alerts, revenue trends, and prioritized operational recommendations.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-5 flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Business Details</h2>
            <p className="text-xs text-slate-500">
              Stored securely in Supabase under your account ownership.
            </p>
          </div>
        </div>

        {error ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="business_name"
              className="block text-sm font-medium text-slate-700"
            >
              Business Name <span className="text-red-500">*</span>
            </label>
            <input
              id="business_name"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. CleanCraft Facility Services"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="industry"
                className="block text-sm font-medium text-slate-700"
              >
                Industry <span className="text-red-500">*</span>
              </label>
              <select
                id="industry"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                {INDUSTRIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="currency"
                className="block text-sm font-medium text-slate-700"
              >
                Currency
              </label>
              <select
                id="currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="daily_capacity"
              className="block text-sm font-medium text-slate-700"
            >
              Daily Service Capacity (max confirmed bookings/day){' '}
              <span className="text-red-500">*</span>
            </label>
            <input
              id="daily_capacity"
              type="number"
              min={1}
              max={10000}
              required
              value={dailyCapacity}
              onChange={(e) => setDailyCapacity(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            <p className="mt-1 text-xs text-slate-500">
              Capacity alerts trigger at 80% utilization (warning) and above 100% (critical).
              Recommended for small service teams: 3–6 bookings/day.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={isSaving || isLoadingDemo}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  {profile ? 'Save Changes' : 'Save & Continue to Dashboard'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <DatabaseZap className="h-4 w-4 text-teal-600" />
              Demo Workspace Seed
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Populate realistic enquiries, bookings, and partial/overdue payments in your
              Supabase database to inspect all six Intelligence Engine rules immediately.
            </p>
          </div>

          {profile?.demo_loaded ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Demo Data Loaded
            </span>
          ) : (
            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={isLoadingDemo || isSaving}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isLoadingDemo ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Seeding Supabase...
                </>
              ) : (
                <>
                  <DatabaseZap className="h-4 w-4 text-teal-400" />
                  Load Demo Workspace
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
