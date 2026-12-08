import { redirect } from 'next/navigation';
import { PaymentsClient } from '@/components/PaymentsClient';
import { toISODate } from '@/lib/formatting';
import { computeBookingBalances } from '@/lib/intelligence-engine';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ highlight?: string; booking?: string }>;
}) {
  const params = await searchParams;
  const session = await getAuthenticatedWorkspace();
  if (!session.user || !session.dataset) {
    redirect('/login');
  }
  if (!session.dataset.profile) {
    redirect('/onboarding');
  }

  const todayISO = toISODate(new Date());
  const balances = computeBookingBalances(
    session.dataset.bookings,
    session.dataset.payments,
    todayISO
  );

  return (
    <PaymentsClient
      payments={session.dataset.payments}
      bookings={session.dataset.bookings}
      balances={balances}
      currency={session.dataset.profile.currency}
      todayISO={todayISO}
      highlightId={params.highlight}
      initialBookingId={params.booking}
    />
  );
}
