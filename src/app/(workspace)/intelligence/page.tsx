import { redirect } from 'next/navigation';
import { IntelligenceClient } from '@/components/IntelligenceClient';
import { analyzeOperations } from '@/lib/intelligence-engine';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function IntelligencePage() {
  const session = await getAuthenticatedWorkspace();
  if (!session.user || !session.dataset) {
    redirect('/login');
  }
  if (!session.dataset.profile) {
    redirect('/onboarding');
  }

  const report = analyzeOperations(session.dataset);
  return <IntelligenceClient report={report} />;
}
