import { redirect } from 'next/navigation';
import { BookingsClient } from '@/components/BookingsClient';
import { toISODate } from '@/lib/formatting';
import { computeBookingBalances } from '@/lib/intelligence-engine';
import { getAuthenticatedWorkspace } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ highlight?: string; date?: string; fromEnquiry?: string }>;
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
    <BookingsClient
      bookings={session.dataset.bookings}
      enquiries={session.dataset.enquiries}
      balances={balances}
      dailyCapacity={session.dataset.profile.daily_capacity}
      currency={session.dataset.profile.currency}
      highlightId={params.highlight}
      initialDateFilter={params.date}
      fromEnquiryId={params.fromEnquiry}
    />
  );
}
