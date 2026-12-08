export type EnquiryStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'lost';
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type PaymentStatus = 'pending' | 'partial' | 'paid' | 'overdue';

export interface BusinessProfile {
  id: string;
  owner_id: string;
  business_name: string;
  industry: string;
  currency: string;
  daily_capacity: number;
  demo_loaded: boolean;
  created_at: string;
}

export interface Enquiry {
  id: string;
  owner_id: string;
  customer_name: string;
  phone: string;
  email: string;
  service_name: string;
  requested_date: string;
  budget: number;
  status: EnquiryStatus;
  last_contacted_at: string | null;
  notes: string;
  created_at: string;
}

export interface Booking {
  id: string;
  owner_id: string;
  enquiry_id: string | null;
  customer_name: string;
  service_name: string;
  booking_date: string;
  total_amount: number;
  status: BookingStatus;
  created_at: string;
}

export interface Payment {
  id: string;
  owner_id: string;
  booking_id: string;
  amount: number;
  due_date: string;
  paid_at: string | null;
  status: PaymentStatus;
  created_at: string;
}

export type AlertCategory =
  | 'unanswered_enquiry'
  | 'upcoming_unpaid_booking'
  | 'overdue_payment'
  | 'capacity_risk'
  | 'conversion_performance'
  | 'revenue_performance'
  | 'operational_reminder';

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export interface ScoreFactor {
  factor: string;
  points: number;
  detail: string;
}

export interface OperationalAlert {
  id: string;
  category: AlertCategory;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  title: string;
  whatHappened: string;
  whyItMatters: string;
  recommendedAction: string;
  affectedRecordLabel: string;
  relatedType: 'enquiry' | 'booking' | 'payment' | 'capacity' | 'analytics';
  relatedId: string | null;
  relatedHref: string;
  relevantDate: string;
  scoreBreakdown: ScoreFactor[];
}

export interface BookingBalanceSummary {
  bookingId: string;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  overdueAmount: number;
  outstandingBalance: number;
}

export interface OperationalMetrics {
  totalEnquiries: number;
  activeEnquiries: number;
  convertedEnquiries: number;
  totalBookings: number;
  upcomingBookingsCount: number;
  confirmedBookingsCount: number;
  conversionRate: number | null;
  conversionRate30d: number | null;
  conversionSampleSize30d: number;
  totalRevenue: number;
  recentRevenue30d: number;
  previousRevenue30d: number;
  revenueChangePct: number | null;
  pendingPaymentsAmount: number;
  overduePaymentsAmount: number;
  overduePaymentsCount: number;
}

export interface IntelligenceReport {
  generatedAt: string;
  alerts: OperationalAlert[];
  summary: {
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    totalAlerts: number;
    healthScore: number;
  };
  metrics: OperationalMetrics;
  bookingBalances: Record<string, BookingBalanceSummary>;
}

export interface WorkspaceDataset {
  profile: BusinessProfile | null;
  enquiries: Enquiry[];
  bookings: Booking[];
  payments: Payment[];
}
