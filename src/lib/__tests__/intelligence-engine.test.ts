import { describe, expect, it } from 'vitest';
import {
  analyzeOperations,
  computeBookingBalances,
  resolveEffectivePaymentStatus,
  scoreToPriorityLevel,
} from '../intelligence-engine';
import { buildDemoWorkspaceSeed } from '../demo-data';
import type {
  Booking,
  BusinessProfile,
  Enquiry,
  Payment,
  WorkspaceDataset,
} from '../types';

const NOW = new Date('2026-12-08T10:00:00.000Z');

function makeProfile(overrides: Partial<BusinessProfile> = {}): BusinessProfile {
  return {
    id: 'prof-1',
    owner_id: 'user-1',
    business_name: 'SparkleOps Services',
    industry: 'Facility Management',
    currency: 'INR',
    daily_capacity: 4,
    demo_loaded: false,
    created_at: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeEnquiry(overrides: Partial<Enquiry> = {}): Enquiry {
  return {
    id: 'enq-1',
    owner_id: 'user-1',
    customer_name: 'Rahul Sharma',
    phone: '+91 9800000001',
    email: 'rahul@example.com',
    service_name: 'Office Cleaning',
    requested_date: '2026-12-15',
    budget: 12000,
    status: 'new',
    last_contacted_at: null,
    notes: '',
    created_at: '2026-12-08T06:00:00.000Z',
    ...overrides,
  };
}

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'book-1',
    owner_id: 'user-1',
    enquiry_id: null,
    customer_name: 'Priya Verma',
    service_name: 'HVAC Audit',
    booking_date: '2026-12-12',
    total_amount: 10000,
    status: 'confirmed',
    created_at: '2026-12-05T08:00:00.000Z',
    ...overrides,
  };
}

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'pay-1',
    owner_id: 'user-1',
    booking_id: 'book-1',
    amount: 5000,
    due_date: '2026-12-10',
    paid_at: null,
    status: 'pending',
    created_at: '2026-12-05T08:00:00.000Z',
    ...overrides,
  };
}

describe('Intelligence Engine - Rules & Scoring', () => {
  it('maps scores to priority levels consistently', () => {
    expect(scoreToPriorityLevel(95)).toBe('critical');
    expect(scoreToPriorityLevel(85)).toBe('critical');
    expect(scoreToPriorityLevel(84)).toBe('high');
    expect(scoreToPriorityLevel(65)).toBe('high');
    expect(scoreToPriorityLevel(64)).toBe('medium');
    expect(scoreToPriorityLevel(40)).toBe('medium');
    expect(scoreToPriorityLevel(39)).toBe('low');
    expect(scoreToPriorityLevel(0)).toBe('low');
  });

  it('Rule A: detects unanswered enquiries > 24h and escalates when requested_date is near', () => {
    const dataset: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [
        makeEnquiry({
          id: 'enq-urgent',
          customer_name: 'Urgent Lead',
          requested_date: '2026-12-09', // tomorrow
          created_at: '2026-12-05T06:00:00.000Z', // ~76h unanswered
          budget: 30000,
        }),
        makeEnquiry({
          id: 'enq-fresh',
          customer_name: 'Fresh Lead',
          requested_date: '2026-12-09',
          created_at: '2026-12-08T05:00:00.000Z', // 5h old -> should NOT trigger
        }),
        makeEnquiry({
          id: 'enq-lost',
          customer_name: 'Lost Lead',
          status: 'lost',
          created_at: '2026-12-01T00:00:00.000Z', // lost -> should NOT trigger
        }),
      ],
      bookings: [],
      payments: [],
    };

    const report = analyzeOperations(dataset, NOW);
    const ruleA = report.alerts.filter((a) => a.category === 'unanswered_enquiry');

    expect(ruleA).toHaveLength(1);
    expect(ruleA[0].relatedId).toBe('enq-urgent');
    expect(ruleA[0].priorityLevel).toBe('critical');
    expect(ruleA[0].priorityScore).toBeGreaterThanOrEqual(85);
    expect(ruleA[0].whatHappened).toContain('Urgent Lead');
    expect(ruleA[0].whyItMatters.length).toBeGreaterThan(10);
    expect(ruleA[0].recommendedAction.length).toBeGreaterThan(10);
    expect(ruleA[0].affectedRecordLabel).toContain('Urgent Lead');
    expect(ruleA[0].scoreBreakdown.length).toBeGreaterThan(1);
  });

  it('Rule B: flags upcoming bookings within 3 days with unpaid balance as high/critical', () => {
    const dataset: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [],
      bookings: [
        makeBooking({
          id: 'book-tomorrow-unpaid',
          customer_name: 'Tomorrow Unpaid',
          booking_date: '2026-12-09', // tomorrow
          total_amount: 15000,
          status: 'confirmed',
        }),
        makeBooking({
          id: 'book-tomorrow-paid',
          customer_name: 'Tomorrow Paid',
          booking_date: '2026-12-09',
          total_amount: 10000,
          status: 'confirmed',
        }),
        makeBooking({
          id: 'book-later',
          customer_name: 'Later Booking',
          booking_date: '2026-12-20', // > 3 days
          total_amount: 10000,
          status: 'confirmed',
        }),
      ],
      payments: [
        makePayment({
          id: 'p-partial',
          booking_id: 'book-tomorrow-unpaid',
          amount: 5000,
          status: 'partial',
          paid_at: '2026-12-06T00:00:00.000Z',
        }),
        makePayment({
          id: 'p-full',
          booking_id: 'book-tomorrow-paid',
          amount: 10000,
          status: 'paid',
          paid_at: '2026-12-06T00:00:00.000Z',
        }),
      ],
    };

    const report = analyzeOperations(dataset, NOW);
    const ruleB = report.alerts.filter((a) => a.category === 'upcoming_unpaid_booking');

    expect(ruleB).toHaveLength(1);
    expect(ruleB[0].relatedId).toBe('book-tomorrow-unpaid');
    expect(ruleB[0].priorityLevel).toBe('critical'); // 55 + 30 = 85
    expect(report.bookingBalances['book-tomorrow-unpaid'].outstandingBalance).toBe(10000);
    expect(report.bookingBalances['book-tomorrow-paid'].outstandingBalance).toBe(0);
  });

  it('Rule C: detects explicit and past-due pending payments as overdue', () => {
    expect(
      resolveEffectivePaymentStatus({ status: 'pending', due_date: '2026-12-05' }, '2026-12-08')
    ).toBe('overdue');
    expect(
      resolveEffectivePaymentStatus({ status: 'paid', due_date: '2026-12-05' }, '2026-12-08')
    ).toBe('paid');

    const dataset: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [],
      bookings: [
        makeBooking({ id: 'b1', total_amount: 20000, booking_date: '2026-12-01', status: 'completed' }),
      ],
      payments: [
        makePayment({
          id: 'p-overdue',
          booking_id: 'b1',
          amount: 20000,
          due_date: '2026-12-01', // 7 days overdue -> 60 + 21 + 8 = 89 (Critical)
          status: 'pending',
        }),
      ],
    };

    const report = analyzeOperations(dataset, NOW);
    const ruleC = report.alerts.filter((a) => a.category === 'overdue_payment');

    expect(ruleC).toHaveLength(1);
    expect(ruleC[0].priorityLevel).toBe('critical');
    expect(report.metrics.overduePaymentsAmount).toBe(20000);
    expect(report.metrics.overduePaymentsCount).toBe(1);
  });

  it('Rule D: flags >=80% capacity as warning and >100% capacity as critical', () => {
    const dataset: WorkspaceDataset = {
      profile: makeProfile({ daily_capacity: 4 }),
      enquiries: [],
      bookings: [
        // 4/4 on Dec 14 => 100% (warning)
        makeBooking({ id: 'c1', booking_date: '2026-12-14', status: 'confirmed' }),
        makeBooking({ id: 'c2', booking_date: '2026-12-14', status: 'confirmed' }),
        makeBooking({ id: 'c3', booking_date: '2026-12-14', status: 'confirmed' }),
        makeBooking({ id: 'c4', booking_date: '2026-12-14', status: 'confirmed' }),
        // 5/4 on Dec 16 => 125% (critical)
        makeBooking({ id: 'o1', booking_date: '2026-12-16', status: 'confirmed' }),
        makeBooking({ id: 'o2', booking_date: '2026-12-16', status: 'confirmed' }),
        makeBooking({ id: 'o3', booking_date: '2026-12-16', status: 'confirmed' }),
        makeBooking({ id: 'o4', booking_date: '2026-12-16', status: 'confirmed' }),
        makeBooking({ id: 'o5', booking_date: '2026-12-16', status: 'confirmed' }),
      ],
      payments: [],
    };

    const report = analyzeOperations(dataset, NOW);
    const ruleD = report.alerts.filter((a) => a.category === 'capacity_risk');

    expect(ruleD).toHaveLength(2);
    const dec16 = ruleD.find((a) => a.relevantDate === '2026-12-16');
    const dec14 = ruleD.find((a) => a.relevantDate === '2026-12-14');
    expect(dec16?.priorityLevel).toBe('critical');
    expect(dec14?.priorityLevel).toBe('high');
  });

  it('Rule E: flags low conversion only when sample size >= 5', () => {
    const smallSample: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [
        makeEnquiry({ id: 'e1', status: 'lost', created_at: '2026-12-08T08:00:00.000Z' }),
        makeEnquiry({ id: 'e2', status: 'lost', created_at: '2026-12-08T08:00:00.000Z' }),
      ],
      bookings: [],
      payments: [],
    };
    const smallReport = analyzeOperations(smallSample, NOW);
    expect(smallReport.alerts.filter((a) => a.category === 'conversion_performance')).toHaveLength(0);

    const largeSample: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [
        makeEnquiry({ id: 'e1', status: 'converted', created_at: '2026-12-08T08:00:00.000Z' }),
        makeEnquiry({ id: 'e2', status: 'lost', created_at: '2026-12-08T08:00:00.000Z' }),
        makeEnquiry({ id: 'e3', status: 'lost', created_at: '2026-12-08T08:00:00.000Z' }),
        makeEnquiry({ id: 'e4', status: 'lost', created_at: '2026-12-08T08:00:00.000Z' }),
        makeEnquiry({ id: 'e5', status: 'new', created_at: '2026-12-08T08:00:00.000Z' }),
      ],
      bookings: [],
      payments: [],
    };
    const largeReport = analyzeOperations(largeSample, NOW);
    const convAlerts = largeReport.alerts.filter((a) => a.category === 'conversion_performance');
    expect(convAlerts).toHaveLength(1);
    expect(largeReport.metrics.conversionRate30d).toBe(20);
  });

  it('Rule F: flags significant revenue decline only when sufficient baseline data exists', () => {
    const dataset: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [],
      bookings: [
        makeBooking({ id: 'b1', total_amount: 50000, status: 'completed' }),
        makeBooking({ id: 'b2', total_amount: 50000, status: 'completed' }),
      ],
      payments: [
        // Prior 30d (Nov 1..Nov 7): 2 payments totaling 60,000
        makePayment({
          id: 'p-prev-1',
          booking_id: 'b1',
          amount: 30000,
          status: 'paid',
          paid_at: '2026-11-02T10:00:00.000Z',
        }),
        makePayment({
          id: 'p-prev-2',
          booking_id: 'b1',
          amount: 30000,
          status: 'paid',
          paid_at: '2026-11-05T10:00:00.000Z',
        }),
        // Recent 30d: 15,000 (-75%)
        makePayment({
          id: 'p-rec-1',
          booking_id: 'b2',
          amount: 15000,
          status: 'paid',
          paid_at: '2026-12-01T10:00:00.000Z',
        }),
      ],
    };

    const report = analyzeOperations(dataset, NOW);
    const revAlerts = report.alerts.filter((a) => a.category === 'revenue_performance');
    expect(revAlerts).toHaveLength(1);
    expect(revAlerts[0].priorityLevel).toBe('high');
    expect(report.metrics.recentRevenue30d).toBe(15000);
    expect(report.metrics.previousRevenue30d).toBe(60000);
    expect(report.metrics.revenueChangePct).toBe(-75);
  });

  it('sorts alerts strictly by descending priority score and produces valid demo workspace seed', () => {
    const seed = buildDemoWorkspaceSeed(3, NOW);
    const enquiries: Enquiry[] = seed.enquiries.map((e, idx) => ({
      id: `demo-enq-${idx}`,
      owner_id: 'user-1',
      ...e,
    }));
    const bookings: Booking[] = [];
    const payments: Payment[] = [];

    seed.bookingsWithPayments.forEach((b, bIdx) => {
      const bookingId = `demo-book-${bIdx}`;
      bookings.push({
        id: bookingId,
        owner_id: 'user-1',
        enquiry_id: b.linkedEnquiryIndex !== undefined ? `demo-enq-${b.linkedEnquiryIndex}` : null,
        customer_name: b.customer_name,
        service_name: b.service_name,
        booking_date: b.booking_date,
        total_amount: b.total_amount,
        status: b.status,
        created_at: b.created_at,
      });
      b.payments.forEach((p, pIdx) => {
        payments.push({
          id: `demo-pay-${bIdx}-${pIdx}`,
          owner_id: 'user-1',
          booking_id: bookingId,
          ...p,
        });
      });
    });

    const report = analyzeOperations(
      { profile: makeProfile({ daily_capacity: 3 }), enquiries, bookings, payments },
      NOW
    );

    expect(report.alerts.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < report.alerts.length; i++) {
      expect(report.alerts[i - 1].priorityScore).toBeGreaterThanOrEqual(
        report.alerts[i].priorityScore
      );
    }

    // Verify demo balances never go negative
    const balances = computeBookingBalances(bookings, payments, '2026-12-08');
    for (const b of bookings) {
      expect(balances[b.id].paidAmount).toBeLessThanOrEqual(b.total_amount);
      expect(balances[b.id].outstandingBalance).toBeGreaterThanOrEqual(0);
    }
  });

  it('computes accurate dashboard metrics including conversion rate, revenue, pending, and overdue balances', () => {
    const dataset: WorkspaceDataset = {
      profile: makeProfile(),
      enquiries: [
        makeEnquiry({ id: 'e1', status: 'converted' }),
        makeEnquiry({ id: 'e2', status: 'new' }),
        makeEnquiry({ id: 'e3', status: 'qualified' }),
        makeEnquiry({ id: 'e4', status: 'lost' }),
      ],
      bookings: [
        makeBooking({ id: 'b1', booking_date: '2026-12-10', total_amount: 20000, status: 'confirmed' }),
        makeBooking({ id: 'b2', booking_date: '2026-12-15', total_amount: 10000, status: 'pending' }),
        makeBooking({ id: 'b3', booking_date: '2026-12-18', total_amount: 5000, status: 'cancelled' }),
      ],
      payments: [
        makePayment({
          id: 'p1',
          booking_id: 'b1',
          amount: 12000,
          status: 'partial',
          paid_at: '2026-12-06T10:00:00.000Z',
        }),
        makePayment({
          id: 'p2',
          booking_id: 'b1',
          amount: 8000,
          due_date: '2026-12-05',
          status: 'pending', // past due -> overdue
        }),
      ],
    };

    const report = analyzeOperations(dataset, NOW);
    expect(report.metrics.totalEnquiries).toBe(4);
    expect(report.metrics.activeEnquiries).toBe(2);
    expect(report.metrics.conversionRate).toBe(25);
    expect(report.metrics.totalBookings).toBe(3);
    expect(report.metrics.upcomingBookingsCount).toBe(2); // b3 is cancelled
    expect(report.metrics.totalRevenue).toBe(12000);
    expect(report.metrics.overduePaymentsAmount).toBe(8000);
    expect(report.metrics.pendingPaymentsAmount).toBe(10000); // unscheduled b2 balance
  });
});
