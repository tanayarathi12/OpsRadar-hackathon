import { redirect } from 'next/navigation';
import { EnquiriesClient } from '@/components/EnquiriesClient';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ highlight?: string }>;
}) {
  const params = await searchParams;
  const session = await getAuthenticatedWorkspace();
  if (!session.user || !session.dataset) {
    redirect('/login');
  }
  if (!session.dataset.profile) {
    redirect('/onboarding');
  }

  return (
    <EnquiriesClient
      enquiries={session.dataset.enquiries}
      currency={session.dataset.profile.currency}
      highlightId={params.highlight}
    />
  );
}
