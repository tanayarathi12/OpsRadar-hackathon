import { describe, expect, it } from 'vitest';
import {
  bookingSchema,
  businessProfileSchema,
  enquirySchema,
  paymentSchema,
  validatePaymentAgainstBooking,
} from '../validation';

describe('Validation & Financial Integrity', () => {
  it('validates business profile onboarding input', () => {
    expect(
      businessProfileSchema.safeParse({
        business_name: 'Apex Studio',
        industry: 'Photography',
        currency: 'INR',
        daily_capacity: 5,
      }).success
    ).toBe(true);

    expect(
      businessProfileSchema.safeParse({
        business_name: 'A',
        industry: 'Tech',
        daily_capacity: 0,
      }).success
    ).toBe(false);
  });

  it('rejects negative budgets, invalid emails, and invalid enquiry statuses', () => {
    expect(
      enquirySchema.safeParse({
        customer_name: 'Riya',
        email: 'not-an-email',
        service_name: 'Audit',
        requested_date: '2026-12-20',
        budget: 5000,
        status: 'new',
      }).success
    ).toBe(false);

    expect(
      enquirySchema.safeParse({
        customer_name: 'Riya',
        email: 'riya@example.com',
        service_name: 'Audit',
        requested_date: '2026-12-20',
        budget: -100,
        status: 'new',
      }).success
    ).toBe(false);

    expect(
      enquirySchema.safeParse({
        customer_name: 'Riya',
        email: '',
        service_name: 'Audit',
        requested_date: '2026-12-20',
        budget: 5000,
        status: 'converted',
      }).success
    ).toBe(true);
  });

  it('rejects negative booking amounts and zero/negative payments', () => {
    expect(
      bookingSchema.safeParse({
        customer_name: 'Client',
        service_name: 'Cleaning',
        booking_date: '2026-12-12',
        total_amount: -50,
        status: 'pending',
      }).success
    ).toBe(false);

    expect(
      paymentSchema.safeParse({
        booking_id: '550e8400-e29b-41d4-a716-446655440000',
        amount: 0,
        due_date: '2026-12-12',
        status: 'paid',
      }).success
    ).toBe(false);
  });

  it('prevents recording payments beyond the remaining booking balance', () => {
    const booking = { id: 'b1', total_amount: 10000, status: 'confirmed' as const };
    const existing = [
      { id: 'p1', booking_id: 'b1', amount: 6000, status: 'partial' as const },
    ];

    const okResult = validatePaymentAgainstBooking({
      booking,
      existingPayments: existing,
      newAmount: 4000,
      newStatus: 'paid',
    });
    expect(okResult.valid).toBe(true);
    expect(okResult.remainingBalance).toBe(4000);

    const overpayResult = validatePaymentAgainstBooking({
      booking,
      existingPayments: existing,
      newAmount: 4001,
      newStatus: 'paid',
    });
    expect(overpayResult.valid).toBe(false);
    if (!overpayResult.valid) {
      expect(overpayResult.error).toContain('exceeds');
    }

    const cancelledResult = validatePaymentAgainstBooking({
      booking: { id: 'b2', total_amount: 10000, status: 'cancelled' },
      existingPayments: [],
      newAmount: 1000,
      newStatus: 'paid',
    });
    expect(cancelledResult.valid).toBe(false);
  });
});
