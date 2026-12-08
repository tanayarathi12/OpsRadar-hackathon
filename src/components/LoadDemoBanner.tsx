'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DatabaseZap, Loader2 } from 'lucide-react';
import { loadDemoWorkspaceAction } from '@/app/actions';
import { useToast } from '@/components/ToastProvider';

export function LoadDemoBanner() {
  const router = useRouter();
  const { notify } = useToast();
  const [isPending, startTransition] = useTransition();

  const handleLoad = () => {
    startTransition(async () => {
      const res = await loadDemoWorkspaceAction();
      if (res.ok) {
        notify({
          variant: 'success',
          title: 'Demo workspace loaded',
          message: 'Sample records inserted into Supabase.',
        });
        router.refresh();
      } else {
        notify({
          variant: 'error',
          title: 'Failed to load demo workspace',
          message: res.error,
        });
      }
    });
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/70 p-5 sm:flex-row sm:items-center">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">
          Your workspace is currently empty
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Add enquiries and bookings manually, or load realistic demo records into Supabase
          to test the Intelligence Engine right away.
        </p>
      </div>
      <button
        type="button"
        onClick={handleLoad}
        disabled={isPending}
        className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading...
          </>
        ) : (
          <>
            <DatabaseZap className="h-4 w-4" />
            Load Demo Workspace
          </>
        )}
      </button>
    </div>
  );
}
