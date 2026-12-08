import { createClient } from './supabase/server';
import { getSupabaseEnv } from './supabase/env';
import type {
  Booking,
  BusinessProfile,
  Enquiry,
  Payment,
  WorkspaceDataset,
} from './types';

export interface WorkspaceSessionResult {
  configured: boolean;
  user: { id: string; email: string } | null;
  dataset: WorkspaceDataset | null;
  error: string | null;
}

export async function getAuthenticatedWorkspace(): Promise<WorkspaceSessionResult> {
  const env = getSupabaseEnv();
  if (!env.isConfigured) {
    return {
      configured: false,
      user: null,
      dataset: null,
      error: 'Supabase environment variables are not configured.',
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        configured: true,
        user: null,
        dataset: null,
        error: null,
      };
    }

    const [profileRes, enquiriesRes, bookingsRes, paymentsRes] = await Promise.all([
      supabase
        .from('business_profiles')
        .select('*')
        .eq('owner_id', user.id)
        .maybeSingle(),
      supabase
        .from('enquiries')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('bookings')
        .select('*')
        .eq('owner_id', user.id)
        .order('booking_date', { ascending: true }),
      supabase
        .from('payments')
        .select('*')
        .eq('owner_id', user.id)
        .order('due_date', { ascending: true }),
    ]);

    const firstError =
      profileRes.error ??
      enquiriesRes.error ??
      bookingsRes.error ??
      paymentsRes.error;

    if (firstError) {
      return {
        configured: true,
        user: { id: user.id, email: user.email ?? '' },
        dataset: null,
        error: firstError.message,
      };
    }

    const enquiries: Enquiry[] = (enquiriesRes.data ?? []).map((row) => ({
      ...row,
      budget: Number(row.budget ?? 0),
    }));

    const bookings: Booking[] = (bookingsRes.data ?? []).map((row) => ({
      ...row,
      total_amount: Number(row.total_amount ?? 0),
    }));

    const payments: Payment[] = (paymentsRes.data ?? []).map((row) => ({
      ...row,
      amount: Number(row.amount ?? 0),
    }));

    const profile: BusinessProfile | null = profileRes.data
      ? {
          ...profileRes.data,
          daily_capacity: Number(profileRes.data.daily_capacity ?? 5),
          demo_loaded: Boolean(profileRes.data.demo_loaded),
        }
      : null;

    return {
      configured: true,
      user: { id: user.id, email: user.email ?? '' },
      dataset: {
        profile,
        enquiries,
        bookings,
        payments,
      },
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      user: null,
      dataset: null,
      error: err instanceof Error ? err.message : 'Failed to load workspace data.',
    };
  }
}
