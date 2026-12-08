import { z } from 'zod';
import type { Booking, Payment } from './types';

export const ENQUIRY_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'converted',
  'lost',
] as const;

export const BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
] as const;

export const PAYMENT_STATUSES = [
  'pending',
  'partial',
  'paid',
  'overdue',
] as const;

const dateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date (YYYY-MM-DD)');

export const businessProfileSchema = z.object({
  business_name: z
    .string()
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(120, 'Business name is too long'),
  industry: z
    .string()
    .trim()
    .min(2, 'Industry must be at least 2 characters')
    .max(80, 'Industry name is too long'),
  currency: z
    .string()
    .trim()
    .min(3, 'Currency code must be 3-5 characters')
    .max(5, 'Currency code must be 3-5 characters')
    .default('INR'),
  daily_capacity: z.coerce
    .number()
    .int('Daily capacity must be a whole number')
    .min(1, 'Daily capacity must be at least 1')
    .max(10000, 'Daily capacity cannot exceed 10,000'),
});

export const enquirySchema = z.object({
  customer_name: z
    .string()
    .trim()
    .min(1, 'Customer name is required')
    .max(120, 'Customer name is too long'),
  phone: z.string().trim().max(30, 'Phone number is too long').default(''),
  email: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || z.string().email().safeParse(val).success,
      'Enter a valid email address'
    )
    .default(''),
  service_name: z
    .string()
    .trim()
    .min(1, 'Requested service is required')
    .max(120, 'Service name is too long'),
  requested_date: dateStringSchema,
  budget: z.coerce
    .number()
    .finite('Budget must be a valid number')
    .min(0, 'Budget cannot be negative')
    .max(100000000, 'Budget exceeds allowed maximum'),
  status: z.enum(ENQUIRY_STATUSES).default('new'),
  last_contacted_at: z.string().nullable().optional(),
  notes: z.string().trim().max(1000, 'Notes cannot exceed 1000 characters').default(''),
});

export const bookingSchema = z.object({
  enquiry_id: z.string().uuid().nullable().optional(),
  customer_name: z
    .string()
    .trim()
    .min(1, 'Customer name is required')
    .max(120, 'Customer name is too long'),
  service_name: z
    .string()
    .trim()
    .min(1, 'Service name is required')
    .max(120, 'Service name is too long'),
  booking_date: dateStringSchema,
  total_amount: z.coerce
    .number()
    .finite('Total amount must be a valid number')
    .min(0, 'Total amount cannot be negative')
    .max(100000000, 'Total amount exceeds allowed maximum'),
  status: z.enum(BOOKING_STATUSES).default('pending'),
});

export const paymentSchema = z.object({
  booking_id: z.string().uuid('Select a valid booking'),
  amount: z.coerce
    .number()
    .finite('Payment amount must be a valid number')
    .positive('Payment amount must be greater than zero')
    .max(100000000, 'Payment amount exceeds allowed maximum'),
  due_date: dateStringSchema,
  paid_at: z.string().nullable().optional(),
  status: z.enum(PAYMENT_STATUSES).default('pending'),
});

export function validatePaymentAgainstBooking(params: {
  booking: Pick<Booking, 'id' | 'total_amount' | 'status'>;
  existingPayments: Array<Pick<Payment, 'id' | 'booking_id' | 'amount' | 'status'>>;
  newAmount: number;
  newStatus: Payment['status'];
  editingPaymentId?: string | null;
}): { valid: true; remainingBalance: number } | { valid: false; error: string; remainingBalance: number } {
  const { booking, existingPayments, newAmount, newStatus, editingPaymentId } = params;

  if (booking.status === 'cancelled') {
    return {
      valid: false,
      error: 'Cannot record payments against a cancelled booking.',
      remainingBalance: 0,
    };
  }

  if (!Number.isFinite(newAmount) || newAmount <= 0) {
    return {
      valid: false,
      error: 'Payment amount must be greater than zero.',
      remainingBalance: 0,
    };
  }

  const bookingPayments = existingPayments.filter(
    (p) => p.booking_id === booking.id && p.id !== editingPaymentId
  );

  const collectedAlready = bookingPayments
    .filter((p) => p.status === 'paid' || p.status === 'partial')
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const remainingBalance = Math.max(0, Number(booking.total_amount) - collectedAlready);

  if ((newStatus === 'paid' || newStatus === 'partial') && newAmount > remainingBalance + 0.001) {
    return {
      valid: false,
      error: `Payment amount (${newAmount.toFixed(2)}) exceeds the remaining booking balance (${remainingBalance.toFixed(2)}).`,
      remainingBalance,
    };
  }

  if ((newStatus === 'pending' || newStatus === 'overdue') && newAmount > remainingBalance + 0.001) {
    return {
      valid: false,
      error: `Scheduled payment (${newAmount.toFixed(2)}) exceeds the remaining unpaid balance (${remainingBalance.toFixed(2)}).`,
      remainingBalance,
    };
  }

  return { valid: true, remainingBalance };
}
