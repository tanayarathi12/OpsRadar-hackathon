'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { buildDemoWorkspaceSeed } from '@/lib/demo-data';
import { createClient } from '@/lib/supabase/server';
import {
  bookingSchema,
  businessProfileSchema,
  enquirySchema,
  paymentSchema,
  validatePaymentAgainstBooking,
} from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/types';

export interface ActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

function revalidateAllWorkspaceRoutes() {
  revalidatePath('/dashboard');
  revalidatePath('/intelligence');
  revalidatePath('/enquiries');
  revalidatePath('/bookings');
  revalidatePath('/payments');
  revalidatePath('/onboarding');
}

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    throw new Error('Authentication required. Please sign in again.');
  }
  return { supabase, user };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function upsertBusinessProfileAction(
  rawInput: unknown
): Promise<ActionResult> {
  try {
    const parsed = businessProfileSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid business profile.' };
    }

    const { supabase, user } = await requireUser();
    const { data: existing } = await supabase
      .from('business_profiles')
      .select('id')
      .eq('owner_id', user.id)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from('business_profiles')
        .update({
          business_name: parsed.data.business_name,
          industry: parsed.data.industry,
          currency: parsed.data.currency.toUpperCase(),
          daily_capacity: parsed.data.daily_capacity,
        })
        .eq('id', existing.id)
        .eq('owner_id', user.id);

      if (error) return { ok: false, error: error.message };
    } else {
      const { error } = await supabase.from('business_profiles').insert({
        owner_id: user.id,
        business_name: parsed.data.business_name,
        industry: parsed.data.industry,
        currency: parsed.data.currency.toUpperCase(),
        daily_capacity: parsed.data.daily_capacity,
        demo_loaded: false,
      });

      if (error) return { ok: false, error: error.message };
    }

    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save business profile.',
    };
  }
}

export async function loadDemoWorkspaceAction(): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();

    const { data: profile, error: profileErr } = await supabase
      .from('business_profiles')
      .select('id, daily_capacity, demo_loaded')
      .eq('owner_id', user.id)
      .maybeSingle();

    if (profileErr) return { ok: false, error: profileErr.message };
    if (!profile) {
      return {
        ok: false,
        error: 'Complete your business profile setup before loading demo data.',
      };
    }

    if (profile.demo_loaded) {
      return {
        ok: false,
        error: 'Demo workspace data has already been loaded for your account.',
      };
    }

    // Claim demo_loaded atomically to avoid accidental duplicate insertion on double-click
    const { data: claimed, error: claimErr } = await supabase
      .from('business_profiles')
      .update({ demo_loaded: true })
      .eq('id', profile.id)
      .eq('owner_id', user.id)
      .eq('demo_loaded', false)
      .select('id')
      .maybeSingle();

    if (claimErr) return { ok: false, error: claimErr.message };
    if (!claimed) {
      return {
        ok: false,
        error: 'Demo workspace data has already been loaded.',
      };
    }

    const seed = buildDemoWorkspaceSeed(Number(profile.daily_capacity) || 4);

    const enquiryPayload = seed.enquiries.map((e) => ({
      ...e,
      owner_id: user.id,
    }));

    const { data: insertedEnquiries, error: enqErr } = await supabase
      .from('enquiries')
      .insert(enquiryPayload)
      .select('id');

    if (enqErr || !insertedEnquiries) {
      await supabase
        .from('business_profiles')
        .update({ demo_loaded: false })
        .eq('id', profile.id)
        .eq('owner_id', user.id);
      return { ok: false, error: enqErr?.message ?? 'Failed to insert demo enquiries.' };
    }

    const bookingPayload = seed.bookingsWithPayments.map((b) => ({
      owner_id: user.id,
      enquiry_id:
        b.linkedEnquiryIndex !== undefined
          ? insertedEnquiries[b.linkedEnquiryIndex]?.id ?? null
          : null,
      customer_name: b.customer_name,
      service_name: b.service_name,
      booking_date: b.booking_date,
      total_amount: b.total_amount,
      status: b.status,
      created_at: b.created_at,
    }));

    const { data: insertedBookings, error: bookErr } = await supabase
      .from('bookings')
      .insert(bookingPayload)
      .select('id');

    if (bookErr || !insertedBookings) {
      return { ok: false, error: bookErr?.message ?? 'Failed to insert demo bookings.' };
    }

    const paymentPayload: Array<{
      owner_id: string;
      booking_id: string;
      amount: number;
      due_date: string;
      paid_at: string | null;
      status: PaymentStatus;
      created_at: string;
    }> = [];

    seed.bookingsWithPayments.forEach((b, idx) => {
      const bookingId = insertedBookings[idx]?.id;
      if (!bookingId) return;
      for (const p of b.payments) {
        paymentPayload.push({
          owner_id: user.id,
          booking_id: bookingId,
          amount: p.amount,
          due_date: p.due_date,
          paid_at: p.paid_at,
          status: p.status,
          created_at: p.created_at,
        });
      }
    });

    if (paymentPayload.length > 0) {
      const { error: payErr } = await supabase.from('payments').insert(paymentPayload);
      if (payErr) {
        return { ok: false, error: payErr.message };
      }
    }

    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to load demo workspace.',
    };
  }
}

// ============================================================================
// ENQUIRIES CRUD
// ============================================================================

export async function createEnquiryAction(rawInput: unknown): Promise<ActionResult> {
  try {
    const parsed = enquirySchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid enquiry input.' };
    }

    const { supabase, user } = await requireUser();
    const shouldStampContact =
      parsed.data.status !== 'new' && !parsed.data.last_contacted_at;

    const { error } = await supabase.from('enquiries').insert({
      owner_id: user.id,
      customer_name: parsed.data.customer_name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      service_name: parsed.data.service_name,
      requested_date: parsed.data.requested_date,
      budget: parsed.data.budget,
      status: parsed.data.status,
      last_contacted_at: shouldStampContact
        ? new Date().toISOString()
        : parsed.data.last_contacted_at || null,
      notes: parsed.data.notes,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create enquiry.' };
  }
}

export async function updateEnquiryAction(
  id: string,
  rawInput: unknown
): Promise<ActionResult> {
  try {
    const parsed = enquirySchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid enquiry input.' };
    }

    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from('enquiries')
      .update({
        customer_name: parsed.data.customer_name,
        phone: parsed.data.phone,
        email: parsed.data.email,
        service_name: parsed.data.service_name,
        requested_date: parsed.data.requested_date,
        budget: parsed.data.budget,
        status: parsed.data.status,
        last_contacted_at: parsed.data.last_contacted_at || null,
        notes: parsed.data.notes,
      })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to update enquiry.' };
  }
}

export async function markEnquiryContactedAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: existing } = await supabase
      .from('enquiries')
      .select('status')
      .eq('id', id)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (!existing) return { ok: false, error: 'Enquiry not found.' };

    const nextStatus = existing.status === 'new' ? 'contacted' : existing.status;
    const { error } = await supabase
      .from('enquiries')
      .update({
        status: nextStatus,
        last_contacted_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to log contact.' };
  }
}

export async function deleteEnquiryAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from('enquiries')
      .delete()
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to delete enquiry.' };
  }
}

// ============================================================================
// BOOKINGS CRUD
// ============================================================================

export async function createBookingAction(rawInput: unknown): Promise<ActionResult> {
  try {
    const parsed = bookingSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid booking input.' };
    }

    const { supabase, user } = await requireUser();
    const enquiryId = parsed.data.enquiry_id || null;

    const { error } = await supabase.from('bookings').insert({
      owner_id: user.id,
      enquiry_id: enquiryId,
      customer_name: parsed.data.customer_name,
      service_name: parsed.data.service_name,
      booking_date: parsed.data.booking_date,
      total_amount: parsed.data.total_amount,
      status: parsed.data.status,
    });

    if (error) return { ok: false, error: error.message };

    if (enquiryId) {
      await supabase
        .from('enquiries')
        .update({ status: 'converted', last_contacted_at: new Date().toISOString() })
        .eq('id', enquiryId)
        .eq('owner_id', user.id);
    }

    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to create booking.' };
  }
}

export async function updateBookingAction(
  id: string,
  rawInput: unknown
): Promise<ActionResult> {
  try {
    const parsed = bookingSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid booking input.' };
    }

    const { supabase, user } = await requireUser();

    // Prevent reducing booking total_amount below already collected payments
    const { data: collectedPayments } = await supabase
      .from('payments')
      .select('amount, status')
      .eq('booking_id', id)
      .eq('owner_id', user.id)
      .in('status', ['paid', 'partial']);

    const collectedTotal = (collectedPayments ?? []).reduce(
      (sum, p) => sum + Number(p.amount ?? 0),
      0
    );

    if (parsed.data.total_amount < collectedTotal) {
      return {
        ok: false,
        error: `Booking amount cannot be lower than already collected payments (${collectedTotal.toFixed(2)}).`,
      };
    }

    const { error } = await supabase
      .from('bookings')
      .update({
        enquiry_id: parsed.data.enquiry_id || null,
        customer_name: parsed.data.customer_name,
        service_name: parsed.data.service_name,
        booking_date: parsed.data.booking_date,
        total_amount: parsed.data.total_amount,
        status: parsed.data.status,
      })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to update booking.' };
  }
}

export async function updateBookingStatusAction(
  id: string,
  status: BookingStatus
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from('bookings')
      .update({ status })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to update booking status.',
    };
  }
}

export async function deleteBookingAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from('bookings')
      .delete()
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to delete booking.' };
  }
}

// ============================================================================
// PAYMENTS CRUD (with strict balance integrity)
// ============================================================================

export async function createPaymentAction(rawInput: unknown): Promise<ActionResult> {
  try {
    const parsed = paymentSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid payment input.' };
    }

    const { supabase, user } = await requireUser();
    const [{ data: booking }, { data: existingPayments }] = await Promise.all([
      supabase
        .from('bookings')
        .select('id, total_amount, status')
        .eq('id', parsed.data.booking_id)
        .eq('owner_id', user.id)
        .maybeSingle(),
      supabase
        .from('payments')
        .select('id, booking_id, amount, status')
        .eq('booking_id', parsed.data.booking_id)
        .eq('owner_id', user.id),
    ]);

    if (!booking) {
      return { ok: false, error: 'Selected booking was not found.' };
    }

    const check = validatePaymentAgainstBooking({
      booking: {
        id: booking.id,
        total_amount: Number(booking.total_amount),
        status: booking.status,
      },
      existingPayments: (existingPayments ?? []).map((p) => ({
        id: p.id,
        booking_id: p.booking_id,
        amount: Number(p.amount),
        status: p.status,
      })),
      newAmount: parsed.data.amount,
      newStatus: parsed.data.status,
    });

    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const isSettled = parsed.data.status === 'paid' || parsed.data.status === 'partial';
    const paidAt = isSettled
      ? parsed.data.paid_at || new Date().toISOString()
      : null;

    const { error } = await supabase.from('payments').insert({
      owner_id: user.id,
      booking_id: parsed.data.booking_id,
      amount: parsed.data.amount,
      due_date: parsed.data.due_date,
      paid_at: paidAt,
      status: parsed.data.status,
    });

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to record payment.' };
  }
}

export async function updatePaymentAction(
  id: string,
  rawInput: unknown
): Promise<ActionResult> {
  try {
    const parsed = paymentSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid payment input.' };
    }

    const { supabase, user } = await requireUser();
    const [{ data: booking }, { data: existingPayments }] = await Promise.all([
      supabase
        .from('bookings')
        .select('id, total_amount, status')
        .eq('id', parsed.data.booking_id)
        .eq('owner_id', user.id)
        .maybeSingle(),
      supabase
        .from('payments')
        .select('id, booking_id, amount, status')
        .eq('booking_id', parsed.data.booking_id)
        .eq('owner_id', user.id),
    ]);

    if (!booking) {
      return { ok: false, error: 'Selected booking was not found.' };
    }

    const check = validatePaymentAgainstBooking({
      booking: {
        id: booking.id,
        total_amount: Number(booking.total_amount),
        status: booking.status,
      },
      existingPayments: (existingPayments ?? []).map((p) => ({
        id: p.id,
        booking_id: p.booking_id,
        amount: Number(p.amount),
        status: p.status,
      })),
      newAmount: parsed.data.amount,
      newStatus: parsed.data.status,
      editingPaymentId: id,
    });

    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const isSettled = parsed.data.status === 'paid' || parsed.data.status === 'partial';
    const paidAt = isSettled
      ? parsed.data.paid_at || new Date().toISOString()
      : null;

    const { error } = await supabase
      .from('payments')
      .update({
        booking_id: parsed.data.booking_id,
        amount: parsed.data.amount,
        due_date: parsed.data.due_date,
        paid_at: paidAt,
        status: parsed.data.status,
      })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to update payment.' };
  }
}

export async function markPaymentPaidAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { data: payment } = await supabase
      .from('payments')
      .select('*')
      .eq('id', id)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (!payment) return { ok: false, error: 'Payment record not found.' };

    return await updatePaymentAction(id, {
      booking_id: payment.booking_id,
      amount: Number(payment.amount),
      due_date: payment.due_date,
      paid_at: new Date().toISOString(),
      status: 'paid',
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to mark payment paid.' };
  }
}

export async function deletePaymentAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const { error } = await supabase
      .from('payments')
      .delete()
      .eq('id', id)
      .eq('owner_id', user.id);

    if (error) return { ok: false, error: error.message };
    revalidateAllWorkspaceRoutes();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to delete payment.' };
  }
}
