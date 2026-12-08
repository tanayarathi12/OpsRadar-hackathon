import { daysBetweenDates, formatCurrency, toISODate } from './formatting';
import type {
  Booking,
  BookingBalanceSummary,
  IntelligenceReport,
  OperationalAlert,
  OperationalMetrics,
  Payment,
  PaymentStatus,
  PriorityLevel,
  ScoreFactor,
  WorkspaceDataset,
} from './types';

export const ENGINE_CONFIG = {
  UNANSWERED_HOURS_THRESHOLD: 24,
  UPCOMING_BOOKING_WINDOW_DAYS: 3,
  CAPACITY_WARNING_RATIO: 0.8,
  MINIMUM_CONVERSION_SAMPLE: 5,
  LOW_CONVERSION_THRESHOLD: 0.25,
  MINIMUM_REVENUE_BASELINE_COUNT: 2,
  SIGNIFICANT_REVENUE_DROP_RATIO: 0.2,
  REPORTING_WINDOW_DAYS: 30,
} as const;

export function scoreToPriorityLevel(score: number): PriorityLevel {
  if (score >= 85) return 'critical';
  if (score >= 65) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Determines effective payment status at runtime so pending payments past due_date
 * are automatically treated as overdue even before a background job updates the row.
 */
export function resolveEffectivePaymentStatus(
  payment: Pick<Payment, 'status' | 'due_date'>,
  todayISO: string
): PaymentStatus {
  if (payment.status === 'paid' || payment.status === 'partial') {
    return payment.status;
  }
  if (payment.status === 'overdue') {
    return 'overdue';
  }
  if (payment.due_date < todayISO) {
    return 'overdue';
  }
  return 'pending';
}

/**
 * Computes accurate per-booking payment & outstanding balance summaries.
 */
export function computeBookingBalances(
  bookings: Booking[],
  payments: Payment[],
  todayISO: string
): Record<string, BookingBalanceSummary> {
  const result: Record<string, BookingBalanceSummary> = {};

  for (const booking of bookings) {
    result[booking.id] = {
      bookingId: booking.id,
      totalAmount: Number(booking.total_amount) || 0,
      paidAmount: 0,
      pendingAmount: 0,
      overdueAmount: 0,
      outstandingBalance: booking.status === 'cancelled' ? 0 : Number(booking.total_amount) || 0,
    };
  }

  for (const payment of payments) {
    const summary = result[payment.booking_id];
    if (!summary) continue;

    const amount = Math.max(0, Number(payment.amount) || 0);
    const effectiveStatus = resolveEffectivePaymentStatus(payment, todayISO);

    if (effectiveStatus === 'paid' || effectiveStatus === 'partial') {
      summary.paidAmount += amount;
    } else if (effectiveStatus === 'overdue') {
      summary.overdueAmount += amount;
    } else {
      summary.pendingAmount += amount;
    }
  }

  for (const booking of bookings) {
    const summary = result[booking.id];
    if (!summary) continue;
    if (booking.status === 'cancelled') {
      summary.outstandingBalance = 0;
    } else {
      summary.outstandingBalance = Math.max(0, summary.totalAmount - summary.paidAmount);
    }
  }

  return result;
}

/**
 * Computes all operational KPIs directly from database records.
 */
export function computeOperationalMetrics(
  dataset: WorkspaceDataset,
  bookingBalances: Record<string, BookingBalanceSummary>,
  now = new Date()
): OperationalMetrics {
  const { enquiries, bookings, payments } = dataset;
  const todayISO = toISODate(now);
  const thirtyDaysAgoMs = now.getTime() - ENGINE_CONFIG.REPORTING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const sixtyDaysAgoMs = now.getTime() - ENGINE_CONFIG.REPORTING_WINDOW_DAYS * 2 * 24 * 60 * 60 * 1000;

  const totalEnquiries = enquiries.length;
  const activeEnquiries = enquiries.filter(
    (e) => e.status === 'new' || e.status === 'contacted' || e.status === 'qualified'
  ).length;
  const convertedEnquiries = enquiries.filter((e) => e.status === 'converted').length;
  const conversionRate = totalEnquiries > 0 ? (convertedEnquiries / totalEnquiries) * 100 : null;

  const enquiries30d = enquiries.filter(
    (e) => new Date(e.created_at).getTime() >= thirtyDaysAgoMs
  );
  const converted30d = enquiries30d.filter((e) => e.status === 'converted').length;
  const conversionSampleSize30d = enquiries30d.length;
  const conversionRate30d =
    conversionSampleSize30d > 0 ? (converted30d / conversionSampleSize30d) * 100 : null;

  const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
  const totalBookings = bookings.length;
  const upcomingBookingsCount = activeBookings.filter(
    (b) => b.booking_date >= todayISO && b.status !== 'completed'
  ).length;
  const confirmedBookingsCount = bookings.filter((b) => b.status === 'confirmed').length;

  let totalRevenue = 0;
  let recentRevenue30d = 0;
  let previousRevenue30d = 0;

  for (const payment of payments) {
    if (payment.status !== 'paid' && payment.status !== 'partial') continue;
    const amount = Math.max(0, Number(payment.amount) || 0);
    totalRevenue += amount;

    const timestampMs = new Date(payment.paid_at ?? payment.created_at).getTime();
    if (timestampMs >= thirtyDaysAgoMs && timestampMs <= now.getTime()) {
      recentRevenue30d += amount;
    } else if (timestampMs >= sixtyDaysAgoMs && timestampMs < thirtyDaysAgoMs) {
      previousRevenue30d += amount;
    }
  }

  const revenueChangePct =
    previousRevenue30d > 0
      ? ((recentRevenue30d - previousRevenue30d) / previousRevenue30d) * 100
      : null;

  let pendingPaymentsAmount = 0;
  let overduePaymentsAmount = 0;
  let overduePaymentsCount = 0;

  for (const payment of payments) {
    const balance = bookingBalances[payment.booking_id];
    if (!balance || balance.outstandingBalance <= 0) continue;

    const effectiveStatus = resolveEffectivePaymentStatus(payment, todayISO);
    const amount = Math.max(0, Number(payment.amount) || 0);

    if (effectiveStatus === 'overdue') {
      overduePaymentsAmount += Math.min(amount, balance.outstandingBalance);
      overduePaymentsCount += 1;
    } else if (effectiveStatus === 'pending') {
      pendingPaymentsAmount += Math.min(amount, balance.outstandingBalance);
    }
  }

  // Also include unscheduled outstanding booking balances under pending receivables
  // so bookings without explicit payment schedules are still reflected accurately.
  for (const booking of activeBookings) {
    const summary = bookingBalances[booking.id];
    if (!summary || summary.outstandingBalance <= 0) continue;
    const scheduledUnpaid = summary.pendingAmount + summary.overdueAmount;
    if (summary.outstandingBalance > scheduledUnpaid) {
      pendingPaymentsAmount += summary.outstandingBalance - scheduledUnpaid;
    }
  }

  return {
    totalEnquiries,
    activeEnquiries,
    convertedEnquiries,
    totalBookings,
    upcomingBookingsCount,
    confirmedBookingsCount,
    conversionRate,
    conversionRate30d,
    conversionSampleSize30d,
    totalRevenue,
    recentRevenue30d,
    previousRevenue30d,
    revenueChangePct,
    pendingPaymentsAmount,
    overduePaymentsAmount,
    overduePaymentsCount,
  };
}

/**
 * OpsRadar Explainable Business Intelligence & Decision Engine.
 * Evaluates deterministic business rules A through F over real database records.
 */
export function analyzeOperations(
  dataset: WorkspaceDataset,
  now = new Date()
): IntelligenceReport {
  const todayISO = toISODate(now);
  const currency = dataset.profile?.currency ?? 'INR';
  const dailyCapacity = Math.max(1, dataset.profile?.daily_capacity ?? 5);

  const bookingBalances = computeBookingBalances(dataset.bookings, dataset.payments, todayISO);
  const metrics = computeOperationalMetrics(dataset, bookingBalances, now);
  const bookingMap = new Map<string, Booking>(dataset.bookings.map((b) => [b.id, b]));

  const alertsMap = new Map<string, OperationalAlert>();
  const addAlert = (alert: OperationalAlert) => {
    if (!alertsMap.has(alert.id)) {
      alertsMap.set(alert.id, alert);
    }
  };

  // =========================================================================
  // RULE A: UNANSWERED ENQUIRIES (> 24 hours without contact, escalated by date)
  // =========================================================================
  for (const enquiry of dataset.enquiries) {
    if (enquiry.status === 'converted' || enquiry.status === 'lost') continue;

    const referenceISO = enquiry.last_contacted_at ?? enquiry.created_at;
    const referenceMs = new Date(referenceISO).getTime();
    if (Number.isNaN(referenceMs)) continue;

    const hoursSinceContact = (now.getTime() - referenceMs) / (1000 * 60 * 60);
    if (hoursSinceContact <= ENGINE_CONFIG.UNANSWERED_HOURS_THRESHOLD) continue;

    const daysUnanswered = Math.floor(hoursSinceContact / 24);
    const daysUntilRequested = daysBetweenDates(todayISO, enquiry.requested_date);

    const factors: ScoreFactor[] = [
      {
        factor: 'Unanswered > 24h baseline',
        points: 45,
        detail: `${Math.round(hoursSinceContact)}h since last contact`,
      },
    ];

    const ageBonus = Math.min(25, Math.floor((hoursSinceContact - 24) / 24) * 8);
    if (ageBonus > 0) {
      factors.push({
        factor: 'Follow-up delay escalation',
        points: ageBonus,
        detail: `+8 pts per additional day unanswered (${daysUnanswered}d total)`,
      });
    }

    let urgencyPoints = 0;
    if (daysUntilRequested <= 1 && daysUntilRequested >= -2) {
      urgencyPoints = 25;
      factors.push({
        factor: 'Imminent requested service date',
        points: urgencyPoints,
        detail:
          daysUntilRequested < 0
            ? `Requested date passed ${Math.abs(daysUntilRequested)}d ago`
            : daysUntilRequested === 0
              ? 'Requested for today'
              : 'Requested for tomorrow',
      });
    } else if (daysUntilRequested > 1 && daysUntilRequested <= 3) {
      urgencyPoints = 18;
      factors.push({
        factor: 'Approaching service date (≤ 3 days)',
        points: urgencyPoints,
        detail: `Requested in ${daysUntilRequested} days`,
      });
    } else if (daysUntilRequested > 3 && daysUntilRequested <= 7) {
      urgencyPoints = 10;
      factors.push({
        factor: 'Near-term service date (≤ 7 days)',
        points: urgencyPoints,
        detail: `Requested in ${daysUntilRequested} days`,
      });
    }

    if (Number(enquiry.budget) >= 25000) {
      factors.push({
        factor: 'High-value opportunity',
        points: 5,
        detail: `Estimated budget ${formatCurrency(Number(enquiry.budget), currency)}`,
      });
    }

    const priorityScore = clampScore(factors.reduce((sum, f) => sum + f.points, 0));
    const priorityLevel = scoreToPriorityLevel(priorityScore);

    addAlert({
      id: `unanswered-enquiry-${enquiry.id}`,
      category: 'unanswered_enquiry',
      priorityScore,
      priorityLevel,
      title: `Unanswered enquiry from ${enquiry.customer_name}`,
      whatHappened: `${enquiry.customer_name} enquired about "${enquiry.service_name}" (requested for ${enquiry.requested_date}) and has not been contacted for ${daysUnanswered} day(s) (${Math.round(hoursSinceContact)} hours).`,
      whyItMatters:
        daysUntilRequested <= 3
          ? `The requested service date is ${daysUntilRequested <= 0 ? 'today or overdue' : `only ${daysUntilRequested} day(s) away`}, making lead drop-off and lost revenue (${formatCurrency(Number(enquiry.budget), currency)}) highly likely.`
          : `Delayed responses beyond 24 hours sharply reduce enquiry-to-booking conversion rates and risk losing ${formatCurrency(Number(enquiry.budget), currency)} in potential business.`,
      recommendedAction: `Call or email ${enquiry.customer_name}${enquiry.phone ? ` (${enquiry.phone})` : ''} immediately to confirm availability for ${enquiry.requested_date}, update their enquiry status, and log the contact timestamp.`,
      affectedRecordLabel: `${enquiry.customer_name} — ${enquiry.service_name}`,
      relatedType: 'enquiry',
      relatedId: enquiry.id,
      relatedHref: `/enquiries?highlight=${enquiry.id}`,
      relevantDate: enquiry.requested_date,
      scoreBreakdown: factors,
    });
  }

  // =========================================================================
  // RULE B: UPCOMING UNPAID BOOKINGS (next 3 days with outstanding balance)
  // =========================================================================
  for (const booking of dataset.bookings) {
    if (booking.status !== 'pending' && booking.status !== 'confirmed') continue;

    const daysUntilBooking = daysBetweenDates(todayISO, booking.booking_date);
    if (daysUntilBooking < 0 || daysUntilBooking > ENGINE_CONFIG.UPCOMING_BOOKING_WINDOW_DAYS) {
      continue;
    }

    const balance = bookingBalances[booking.id];
    if (!balance || balance.outstandingBalance <= 0) continue;

    const factors: ScoreFactor[] = [
      {
        factor: 'Upcoming booking with unpaid balance',
        points: 55,
        detail: `${formatCurrency(balance.outstandingBalance, currency)} outstanding`,
      },
    ];

    const proximityPoints =
      daysUntilBooking === 0 ? 35 : daysUntilBooking === 1 ? 30 : daysUntilBooking === 2 ? 20 : 10;
    factors.push({
      factor: 'Service proximity urgency',
      points: proximityPoints,
      detail:
        daysUntilBooking === 0
          ? 'Scheduled for today'
          : daysUntilBooking === 1
            ? 'Scheduled for tomorrow'
            : `Scheduled in ${daysUntilBooking} days`,
    });

    if (balance.paidAmount === 0 && Number(booking.total_amount) > 0) {
      factors.push({
        factor: 'Zero deposit collected',
        points: 5,
        detail: '100% of booking amount remains unpaid',
      });
    }

    const priorityScore = clampScore(factors.reduce((sum, f) => sum + f.points, 0));

    addAlert({
      id: `upcoming-unpaid-booking-${booking.id}`,
      category: 'upcoming_unpaid_booking',
      priorityScore,
      priorityLevel: scoreToPriorityLevel(priorityScore),
      title: `Upcoming unpaid booking: ${booking.customer_name}`,
      whatHappened: `${booking.customer_name}'s "${booking.service_name}" booking is scheduled for ${booking.booking_date} (${daysUntilBooking === 0 ? 'today' : `in ${daysUntilBooking} day(s)`}) with ${formatCurrency(balance.outstandingBalance, currency)} unpaid out of ${formatCurrency(balance.totalAmount, currency)}.`,
      whyItMatters: `Delivering services before securing payment or confirming commitment increases no-show risk and creates uncollected receivables.`,
      recommendedAction: `Contact ${booking.customer_name} today to confirm attendance and collect the remaining ${formatCurrency(balance.outstandingBalance, currency)} deposit or full settlement before service delivery.`,
      affectedRecordLabel: `${booking.customer_name} — ${booking.service_name} (${booking.booking_date})`,
      relatedType: 'booking',
      relatedId: booking.id,
      relatedHref: `/bookings?highlight=${booking.id}`,
      relevantDate: booking.booking_date,
      scoreBreakdown: factors,
    });
  }

  // =========================================================================
  // RULE C: OVERDUE PAYMENTS (past due_date with remaining balance)
  // =========================================================================
  for (const payment of dataset.payments) {
    const booking = bookingMap.get(payment.booking_id);
    if (!booking || booking.status === 'cancelled') continue;

    const effectiveStatus = resolveEffectivePaymentStatus(payment, todayISO);
    if (effectiveStatus !== 'overdue') continue;

    const balance = bookingBalances[payment.booking_id];
    if (!balance || balance.outstandingBalance <= 0) continue;

    const overdueAmount = Math.min(Number(payment.amount) || 0, balance.outstandingBalance);
    if (overdueAmount <= 0) continue;

    const daysOverdue = Math.max(1, daysBetweenDates(payment.due_date, todayISO));
    const factors: ScoreFactor[] = [
      {
        factor: 'Payment past due date',
        points: 60,
        detail: `Due on ${payment.due_date}`,
      },
      {
        factor: 'Overdue duration escalation',
        points: Math.min(30, daysOverdue * 3),
        detail: `${daysOverdue} day(s) overdue (+3 pts/day, max 30)`,
      },
    ];

    if (overdueAmount >= 15000) {
      factors.push({
        factor: 'High overdue receivable',
        points: 8,
        detail: `${formatCurrency(overdueAmount, currency)} outstanding`,
      });
    } else if (overdueAmount >= 5000) {
      factors.push({
        factor: 'Material overdue receivable',
        points: 4,
        detail: `${formatCurrency(overdueAmount, currency)} outstanding`,
      });
    }

    const priorityScore = clampScore(factors.reduce((sum, f) => sum + f.points, 0));

    addAlert({
      id: `overdue-payment-${payment.id}`,
      category: 'overdue_payment',
      priorityScore,
      priorityLevel: scoreToPriorityLevel(priorityScore),
      title: `Overdue payment from ${booking.customer_name}`,
      whatHappened: `A payment of ${formatCurrency(overdueAmount, currency)} for "${booking.service_name}" was due on ${payment.due_date} and is now ${daysOverdue} day(s) overdue.`,
      whyItMatters: `Uncollected overdue balances directly strain cash flow and become significantly harder to recover after 14+ days.`,
      recommendedAction: `Send an immediate payment reminder to ${booking.customer_name} for ${formatCurrency(overdueAmount, currency)} and record the payment once settled in Payments.`,
      affectedRecordLabel: `${booking.customer_name} — ${formatCurrency(overdueAmount, currency)} due ${payment.due_date}`,
      relatedType: 'payment',
      relatedId: payment.id,
      relatedHref: `/payments?highlight=${payment.id}`,
      relevantDate: payment.due_date,
      scoreBreakdown: factors,
    });
  }

  // =========================================================================
  // RULE D: CAPACITY RISK (confirmed bookings vs daily business capacity)
  // =========================================================================
  const confirmedByDate = new Map<string, Booking[]>();
  for (const booking of dataset.bookings) {
    if (booking.status !== 'confirmed') continue;
    if (booking.booking_date < todayISO) continue;
    const list = confirmedByDate.get(booking.booking_date) ?? [];
    list.push(booking);
    confirmedByDate.set(booking.booking_date, list);
  }

  for (const [dateISO, dayBookings] of confirmedByDate.entries()) {
    const ratio = dayBookings.length / dailyCapacity;
    if (ratio < ENGINE_CONFIG.CAPACITY_WARNING_RATIO) continue;

    const utilizationPct = Math.round(ratio * 100);
    const isExceeded = dayBookings.length > dailyCapacity;

    const factors: ScoreFactor[] = isExceeded
      ? [
          {
            factor: 'Daily capacity exceeded',
            points: 90,
            detail: `${dayBookings.length} confirmed vs ${dailyCapacity} daily slots (${utilizationPct}%)`,
          },
          {
            factor: 'Overflow volume',
            points: Math.min(10, (dayBookings.length - dailyCapacity) * 5),
            detail: `${dayBookings.length - dailyCapacity} booking(s) over capacity`,
          },
        ]
      : [
          {
            factor: 'High daily capacity utilization (≥ 80%)',
            points: 55,
            detail: `${dayBookings.length} of ${dailyCapacity} slots filled (${utilizationPct}%)`,
          },
          {
            factor: 'Utilization headroom pressure',
            points: Math.round((utilizationPct - 80) * 0.75),
            detail: `${dailyCapacity - dayBookings.length} slot(s) remaining`,
          },
        ];

    const priorityScore = clampScore(factors.reduce((sum, f) => sum + f.points, 0));

    addAlert({
      id: `capacity-risk-${dateISO}`,
      category: 'capacity_risk',
      priorityScore,
      priorityLevel: scoreToPriorityLevel(priorityScore),
      title: isExceeded
        ? `Capacity exceeded on ${dateISO} (${dayBookings.length}/${dailyCapacity})`
        : `Approaching capacity on ${dateISO} (${utilizationPct}%)`,
      whatHappened: `${dayBookings.length} confirmed bookings are scheduled on ${dateISO} against your configured daily capacity of ${dailyCapacity} (${utilizationPct}% utilization).`,
      whyItMatters: isExceeded
        ? `Operating above capacity risks service delays, staff burnout, and poor customer experience.`
        : `Once daily capacity reaches 80%+, any additional confirmed booking or urgent request will cause overbooking.`,
      recommendedAction: isExceeded
        ? `Reschedule ${dayBookings.length - dailyCapacity} booking(s) on ${dateISO} to adjacent days or arrange backup service capacity immediately.`
        : `Pause new same-day confirmations for ${dateISO} or prepare overflow resources before accepting additional bookings.`,
      affectedRecordLabel: `${dateISO} — ${dayBookings.length}/${dailyCapacity} confirmed bookings`,
      relatedType: 'capacity',
      relatedId: dayBookings[0]?.id ?? null,
      relatedHref: `/bookings?date=${dateISO}`,
      relevantDate: dateISO,
      scoreBreakdown: factors,
    });
  }

  // =========================================================================
  // RULE E: CONVERSION PERFORMANCE (30-day window with sample size guard)
  // =========================================================================
  if (
    metrics.conversionSampleSize30d >= ENGINE_CONFIG.MINIMUM_CONVERSION_SAMPLE &&
    metrics.conversionRate30d !== null &&
    metrics.conversionRate30d < ENGINE_CONFIG.LOW_CONVERSION_THRESHOLD * 100
  ) {
    const rateRounded = Math.round(metrics.conversionRate30d * 10) / 10;
    const recentEnquiries = dataset.enquiries.filter(
      (e) =>
        new Date(e.created_at).getTime() >=
        now.getTime() - ENGINE_CONFIG.REPORTING_WINDOW_DAYS * 24 * 60 * 60 * 1000
    );
    const convertedCount = recentEnquiries.filter((e) => e.status === 'converted').length;
    const lostCount = recentEnquiries.filter((e) => e.status === 'lost').length;

    const factors: ScoreFactor[] = [
      {
        factor: 'Low 30-day enquiry conversion (< 25%)',
        points: metrics.conversionRate30d < 10 ? 70 : 52,
        detail: `${convertedCount} converted of ${metrics.conversionSampleSize30d} enquiries (${rateRounded}%)`,
      },
    ];

    if (lostCount >= 3) {
      factors.push({
        factor: 'Elevated lost enquiry volume',
        points: 8,
        detail: `${lostCount} enquiries marked lost in last 30 days`,
      });
    }

    const priorityScore = clampScore(factors.reduce((sum, f) => sum + f.points, 0));

    addAlert({
      id: 'conversion-performance-30d',
      category: 'conversion_performance',
      priorityScore,
      priorityLevel: scoreToPriorityLevel(priorityScore),
      title: `Low 30-day enquiry conversion rate (${rateRounded}%)`,
      whatHappened: `Only ${convertedCount} out of ${metrics.conversionSampleSize30d} enquiries created in the last 30 days converted into bookings (${rateRounded}%, below the 25% benchmark).`,
      whyItMatters: `Low conversion means customer acquisition effort and incoming demand are leaking before generating revenue.`,
      recommendedAction: `Audit lost and stalled enquiries in the Enquiries pipeline, tighten first-response time under 24 hours, and review pricing/service fit.`,
      affectedRecordLabel: `Last 30 days — ${convertedCount}/${metrics.conversionSampleSize30d} converted`,
      relatedType: 'analytics',
      relatedId: null,
      relatedHref: '/enquiries',
      relevantDate: todayISO,
      scoreBreakdown: factors,
    });
  }

  // =========================================================================
  // RULE F: REVENUE PERFORMANCE (recent 30d vs previous 30d with sufficiency guard)
  // =========================================================================
  const thirtyDaysAgoMs = now.getTime() - ENGINE_CONFIG.REPORTING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const sixtyDaysAgoMs = now.getTime() - ENGINE_CONFIG.REPORTING_WINDOW_DAYS * 2 * 24 * 60 * 60 * 1000;
  const previousPaidCount = dataset.payments.filter((p) => {
    if (p.status !== 'paid' && p.status !== 'partial') return false;
    const ts = new Date(p.paid_at ?? p.created_at).getTime();
    return ts >= sixtyDaysAgoMs && ts < thirtyDaysAgoMs;
  }).length;

  if (
    previousPaidCount >= ENGINE_CONFIG.MINIMUM_REVENUE_BASELINE_COUNT &&
    metrics.previousRevenue30d > 0 &&
    metrics.revenueChangePct !== null &&
    metrics.revenueChangePct <= -(ENGINE_CONFIG.SIGNIFICANT_REVENUE_DROP_RATIO * 100)
  ) {
    const dropPct = Math.abs(Math.round(metrics.revenueChangePct * 10) / 10);
    const factors: ScoreFactor[] = [
      {
        factor: 'Significant 30-day revenue decline (≥ 20%)',
        points: dropPct >= 40 ? 76 : 58,
        detail: `${formatCurrency(metrics.recentRevenue30d, currency)} vs ${formatCurrency(metrics.previousRevenue30d, currency)} prior 30d (-${dropPct}%)`,
      },
      {
        factor: 'Validated baseline sufficiency',
        points: 4,
        detail: `${previousPaidCount} settled payments in previous period`,
      },
    ];

    const priorityScore = clampScore(factors.reduce((sum, f) => sum + f.points, 0));

    addAlert({
      id: 'revenue-performance-30d',
      category: 'revenue_performance',
      priorityScore,
      priorityLevel: scoreToPriorityLevel(priorityScore),
      title: `Collected revenue down ${dropPct}% vs prior 30 days`,
      whatHappened: `Collected revenue over the last 30 days (${formatCurrency(metrics.recentRevenue30d, currency)}) declined by ${dropPct}% compared to the preceding 30-day period (${formatCurrency(metrics.previousRevenue30d, currency)}).`,
      whyItMatters: `Sustained revenue contraction reduces operating margin and often reflects either slower conversion or delayed receivables collection.`,
      recommendedAction: `Prioritize collecting ${formatCurrency(metrics.overduePaymentsAmount + metrics.pendingPaymentsAmount, currency)} in pending/overdue balances and convert qualified open enquiries.`,
      affectedRecordLabel: `30-day revenue trend (${formatCurrency(metrics.recentRevenue30d, currency)})`,
      relatedType: 'analytics',
      relatedId: null,
      relatedHref: '/payments',
      relevantDate: todayISO,
      scoreBreakdown: factors,
    });
  }

  // =========================================================================
  // LOW-PRIORITY OPERATIONAL REMINDERS (pending bookings > 3 days away)
  // =========================================================================
  for (const booking of dataset.bookings) {
    if (booking.status !== 'pending') continue;
    const daysUntil = daysBetweenDates(todayISO, booking.booking_date);
    if (daysUntil <= ENGINE_CONFIG.UPCOMING_BOOKING_WINDOW_DAYS || daysUntil > 14) continue;

    const factors: ScoreFactor[] = [
      {
        factor: 'Unconfirmed future booking',
        points: 28,
        detail: `Scheduled in ${daysUntil} days (${booking.booking_date})`,
      },
    ];

    const priorityScore = clampScore(28);
    addAlert({
      id: `operational-reminder-booking-${booking.id}`,
      category: 'operational_reminder',
      priorityScore,
      priorityLevel: scoreToPriorityLevel(priorityScore),
      title: `Confirm upcoming pending booking: ${booking.customer_name}`,
      whatHappened: `Booking for "${booking.service_name}" on ${booking.booking_date} (in ${daysUntil} days) is still marked as pending.`,
      whyItMatters: `Confirming bookings early locks in your schedule and prevents last-minute capacity surprises.`,
      recommendedAction: `Send a quick confirmation message to ${booking.customer_name} and update booking status to Confirmed once verified.`,
      affectedRecordLabel: `${booking.customer_name} — ${booking.service_name}`,
      relatedType: 'booking',
      relatedId: booking.id,
      relatedHref: `/bookings?highlight=${booking.id}`,
      relevantDate: booking.booking_date,
      scoreBreakdown: factors,
    });
  }

  const alerts = Array.from(alertsMap.values()).sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    return a.relevantDate.localeCompare(b.relevantDate);
  });

  const criticalCount = alerts.filter((a) => a.priorityLevel === 'critical').length;
  const highCount = alerts.filter((a) => a.priorityLevel === 'high').length;
  const mediumCount = alerts.filter((a) => a.priorityLevel === 'medium').length;
  const lowCount = alerts.filter((a) => a.priorityLevel === 'low').length;

  // Transparent operational health score (starts at 100, deducts weighted penalty per risk tier)
  const penalty = criticalCount * 18 + highCount * 10 + mediumCount * 5 + lowCount * 2;
  const healthScore = clampScore(100 - penalty);

  return {
    generatedAt: now.toISOString(),
    alerts,
    summary: {
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
      totalAlerts: alerts.length,
      healthScore,
    },
    metrics,
    bookingBalances,
  };
}
