'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BrainCircuit,
  CalendarCheck2,
  CreditCard,
  DatabaseZap,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  X,
} from 'lucide-react';
import { loadDemoWorkspaceAction, signOutAction } from '@/app/actions';
import { useToast } from '@/components/ToastProvider';
import type { BusinessProfile } from '@/lib/types';

interface AppShellProps {
  profile: BusinessProfile | null;
  userEmail: string;
  urgentAlertCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/intelligence', label: 'Intelligence Centre', icon: BrainCircuit, showAlertBadge: true },
  { href: '/enquiries', label: 'Enquiries', icon: Inbox },
  { href: '/bookings', label: 'Bookings', icon: CalendarCheck2 },
  { href: '/payments', label: 'Payments', icon: CreditCard },
  { href: '/onboarding', label: 'Business Setup', icon: Settings2 },
];

export function AppShell({
  profile,
  userEmail,
  urgentAlertCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { notify } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDemoPending, startDemoTransition] = useTransition();

  const handleLoadDemo = () => {
    startDemoTransition(async () => {
      const res = await loadDemoWorkspaceAction();
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Demo workspace loaded',
          message: 'Sample enquiries, bookings, and payments saved to Supabase.',
        });
        router.refresh();
      } else {
        notify({
          variant: 'error',
          title: 'Could not load demo data',
          message: res.error ?? 'Unknown error',
        });
      }
    });
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/30">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-semibold tracking-tight text-white">
              OpsRadar
            </span>
            <span className="block text-[11px] font-medium text-slate-400">
              Operations Decision Engine
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {profile ? (
        <div className="mx-4 mt-4 rounded-lg border border-slate-800 bg-slate-800/50 px-3.5 py-2.5">
          <p className="truncate text-sm font-medium text-white">
            {profile.business_name}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-400">
            {profile.industry} · {profile.daily_capacity}/day cap
          </p>
        </div>
      ) : null}

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-teal-600/15 text-teal-300 ring-1 ring-teal-500/30'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-4 w-4 ${
                    active ? 'text-teal-400' : 'text-slate-400'
                  }`}
                />
                {item.label}
              </span>
              {item.showAlertBadge && urgentAlertCount > 0 ? (
                <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-xs font-semibold tabular-nums text-red-300 ring-1 ring-red-500/30">
                  {urgentAlertCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-slate-800 p-4">
        {profile && !profile.demo_loaded ? (
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={isDemoPending}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-2 text-xs font-semibold text-teal-300 transition-colors hover:bg-teal-500/20 disabled:opacity-50"
          >
            <DatabaseZap className="h-4 w-4" />
            {isDemoPending ? 'Loading Demo Data...' : 'Load Demo Workspace'}
          </button>
        ) : null}

        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-800/60 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-200">{userEmail}</p>
            <p className="text-[11px] text-slate-400">Authenticated</p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-700 hover:text-white"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">{sidebarBody}</aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-slate-900">OpsRadar</span>
          <Link
            href="/intelligence"
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
          >
            <BrainCircuit className="h-3.5 w-3.5 text-teal-600" />
            {urgentAlertCount}
          </Link>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
