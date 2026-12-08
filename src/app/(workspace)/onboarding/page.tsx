import { OnboardingClient } from '@/components/OnboardingClient';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const session = await getAuthenticatedWorkspace();
  return <OnboardingClient profile={session.dataset?.profile ?? null} />;
}
