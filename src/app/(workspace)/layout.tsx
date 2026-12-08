import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { analyzeOperations } from '@/lib/intelligence-engine';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAuthenticatedWorkspace();

  if (!session.configured) {
    redirect('/login?setup=required');
  }

  if (!session.user) {
    redirect('/login');
  }

  if (session.error || !session.dataset) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-lg rounded-xl border border-red-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">
            Workspace Database Error
          </h1>
          <p className="mt-2 text-sm text-red-700">
            {session.error ?? 'Unable to query your Supabase workspace tables.'}
          </p>
          <p className="mt-3 text-xs text-slate-600">
            Ensure <code className="font-mono">supabase/migrations/0001_initial_schema.sql</code>{' '}
            has been applied to your Supabase project and RLS policies are active.
          </p>
        </div>
      </div>
    );
  }

  const report = analyzeOperations(session.dataset);
  const urgentAlertCount = report.summary.criticalCount + report.summary.highCount;

  return (
    <AppShell
      profile={session.dataset.profile}
      userEmail={session.user.email}
      urgentAlertCount={urgentAlertCount}
    >
      {children}
    </AppShell>
  );
}
