import { toISODate } from './formatting';
import type { BookingStatus, EnquiryStatus, PaymentStatus } from './types';

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function addHours(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

export interface DemoSeedBundle {
  enquiries: Array<{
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
  }>;
  bookingsWithPayments: Array<{
    linkedEnquiryIndex?: number;
    customer_name: string;
    service_name: string;
    booking_date: string;
    total_amount: number;
    status: BookingStatus;
    created_at: string;
    payments: Array<{
      amount: number;
      due_date: string;
      paid_at: string | null;
      status: PaymentStatus;
      created_at: string;
    }>;
  }>;
}

export function buildDemoWorkspaceSeed(
  dailyCapacity: number,
  now = new Date()
): DemoSeedBundle {
  const safeCap = Math.max(1, dailyCapacity);

  const enquiries: DemoSeedBundle['enquiries'] = [
    {
      customer_name: 'Aarav Mehta',
      phone: '+91 98201 44120',
      email: 'aarav.mehta@example.in',
      service_name: 'Full Office Deep Clean & Sanitization',
      requested_date: toISODate(addDays(now, 2)),
      budget: 32000,
      status: 'new',
      last_contacted_at: null,
      notes: '3,500 sq ft commercial workspace in Bandra; needs weekend slot confirmation.',
      created_at: addHours(now, -110).toISOString(),
    },
    {
      customer_name: 'Priya Nair',
      phone: '+91 98450 88219',
      email: 'priya.nair@example.in',
      service_name: 'Quarterly HVAC Maintenance Contract',
      requested_date: toISODate(addDays(now, 3)),
      budget: 18500,
      status: 'contacted',
      last_contacted_at: addHours(now, -56).toISOString(),
      notes: 'Sent initial quote on WhatsApp; awaiting final site inspection time.',
      created_at: addHours(now, -90).toISOString(),
    },
    {
      customer_name: 'Rohan Kapoor',
      phone: '+91 99100 31542',
      email: 'rohan.k@example.in',
      service_name: 'Electrical Safety Audit',
      requested_date: toISODate(addDays(now, 1)),
      budget: 14000,
      status: 'qualified',
      last_contacted_at: addHours(now, -38).toISOString(),
      notes: 'Urgent compliance inspection prior to warehouse handover.',
      created_at: addHours(now, -72).toISOString(),
    },
    {
      customer_name: 'Sneha Kulkarni',
      phone: '+91 97654 21098',
      email: 'sneha.kulkarni@example.in',
      service_name: 'Villa Pest Control & Waterproofing',
      requested_date: toISODate(addDays(now, 6)),
      budget: 22000,
      status: 'qualified',
      last_contacted_at: addHours(now, -6).toISOString(),
      notes: 'Site walkthrough completed; proposal approved verbally.',
      created_at: addHours(now, -20).toISOString(),
    },
    {
      customer_name: 'Vikramaditya Rao',
      phone: '+91 98111 77403',
      email: 'vikram.rao@example.in',
      service_name: 'Annual Facility AMC Package',
      requested_date: toISODate(addDays(now, 1)),
      budget: 45000,
      status: 'converted',
      last_contacted_at: addHours(now, -48).toISOString(),
      notes: 'Converted to confirmed booking.',
      created_at: addDays(now, -12).toISOString(),
    },
    {
      customer_name: 'Meera Deshmukh',
      phone: '+91 98220 55310',
      email: 'meera.d@example.in',
      service_name: 'Modular Kitchen Deep Servicing',
      requested_date: toISODate(addDays(now, 2)),
      budget: 12000,
      status: 'converted',
      last_contacted_at: addHours(now, -72).toISOString(),
      notes: 'Converted; pending advance payment.',
      created_at: addDays(now, -9).toISOString(),
    },
    {
      customer_name: 'Karan Malhotra',
      phone: '+91 98990 12304',
      email: 'karan.m@example.in',
      service_name: 'Exterior Facade Pressure Wash',
      requested_date: toISODate(addDays(now, -3)),
      budget: 16000,
      status: 'lost',
      last_contacted_at: addDays(now, -8).toISOString(),
      notes: 'Went with lower-cost local vendor.',
      created_at: addDays(now, -14).toISOString(),
    },
    {
      customer_name: 'Ananya Chatterjee',
      phone: '+91 98300 66211',
      email: 'ananya.c@example.in',
      service_name: 'Commercial Carpet Restoration',
      requested_date: toISODate(addDays(now, -5)),
      budget: 11500,
      status: 'lost',
      last_contacted_at: addDays(now, -11).toISOString(),
      notes: 'Delayed response led to project postponement.',
      created_at: addDays(now, -18).toISOString(),
    },
    {
      customer_name: 'Devansh Joshi',
      phone: '+91 97240 99812',
      email: 'devansh.j@example.in',
      service_name: 'Solar Panel Cleaning & Checkup',
      requested_date: toISODate(addDays(now, -2)),
      budget: 9000,
      status: 'lost',
      last_contacted_at: addDays(now, -7).toISOString(),
      notes: 'Timeline mismatch.',
      created_at: addDays(now, -10).toISOString(),
    },
  ];

  const bookingsWithPayments: DemoSeedBundle['bookingsWithPayments'] = [
    // 1. Tomorrow with partial payment -> triggers Rule B (Critical)
    {
      linkedEnquiryIndex: 4,
      customer_name: 'Vikramaditya Rao',
      service_name: 'Annual Facility AMC Package',
      booking_date: toISODate(addDays(now, 1)),
      total_amount: 45000,
      status: 'confirmed',
      created_at: addDays(now, -6).toISOString(),
      payments: [
        {
          amount: 15000,
          due_date: toISODate(addDays(now, -4)),
          paid_at: addDays(now, -4).toISOString(),
          status: 'partial',
          created_at: addDays(now, -5).toISOString(),
        },
        {
          amount: 30000,
          due_date: toISODate(addDays(now, 1)),
          paid_at: null,
          status: 'pending',
          created_at: addDays(now, -5).toISOString(),
        },
      ],
    },
    // 2. In 2 days, completely unpaid -> triggers Rule B (High)
    {
      linkedEnquiryIndex: 5,
      customer_name: 'Meera Deshmukh',
      service_name: 'Modular Kitchen Deep Servicing',
      booking_date: toISODate(addDays(now, 2)),
      total_amount: 12000,
      status: 'confirmed',
      created_at: addDays(now, -4).toISOString(),
      payments: [
        {
          amount: 12000,
          due_date: toISODate(addDays(now, 1)),
          paid_at: null,
          status: 'pending',
          created_at: addDays(now, -4).toISOString(),
        },
      ],
    },
    // 3. Overdue payment (6 days past due) on completed service -> triggers Rule C (High/Critical)
    {
      customer_name: 'Siddharth Verma',
      service_name: 'Studio Acoustic & Deep Clean',
      booking_date: toISODate(addDays(now, -10)),
      total_amount: 24000,
      status: 'completed',
      created_at: addDays(now, -15).toISOString(),
      payments: [
        {
          amount: 8000,
          due_date: toISODate(addDays(now, -12)),
          paid_at: addDays(now, -12).toISOString(),
          status: 'partial',
          created_at: addDays(now, -14).toISOString(),
        },
        {
          amount: 16000,
          due_date: toISODate(addDays(now, -6)),
          paid_at: null,
          status: 'overdue',
          created_at: addDays(now, -10).toISOString(),
        },
      ],
    },
    // 4. Overdue payment (2 days past due, still marked pending -> auto-detected overdue)
    {
      customer_name: 'Neha Bansal',
      service_name: 'Post-Renovation Turnkey Cleanup',
      booking_date: toISODate(addDays(now, -4)),
      total_amount: 11000,
      status: 'completed',
      created_at: addDays(now, -9).toISOString(),
      payments: [
        {
          amount: 4000,
          due_date: toISODate(addDays(now, -6)),
          paid_at: addDays(now, -6).toISOString(),
          status: 'partial',
          created_at: addDays(now, -8).toISOString(),
        },
        {
          amount: 7000,
          due_date: toISODate(addDays(now, -2)),
          paid_at: null,
          status: 'pending',
          created_at: addDays(now, -6).toISOString(),
        },
      ],
    },
    // 5. Pending future booking -> triggers Low operational reminder
    {
      customer_name: 'Tanvi Sethi',
      service_name: 'Boutique Showroom Glass & Floor Polish',
      booking_date: toISODate(addDays(now, 8)),
      total_amount: 14500,
      status: 'pending',
      created_at: addDays(now, -2).toISOString(),
      payments: [],
    },
    // 6. Prior 30-day baseline revenue bookings (40-50 days ago) for Rule F + charts
    {
      customer_name: 'Horizon Co-Working Hub',
      service_name: 'Monthly Facility Overhaul',
      booking_date: toISODate(addDays(now, -42)),
      total_amount: 34000,
      status: 'completed',
      created_at: addDays(now, -48).toISOString(),
      payments: [
        {
          amount: 34000,
          due_date: toISODate(addDays(now, -40)),
          paid_at: addDays(now, -40).toISOString(),
          status: 'paid',
          created_at: addDays(now, -45).toISOString(),
        },
      ],
    },
    {
      customer_name: 'Apex Diagnostics Clinic',
      service_name: 'Sterile Wing Deep Sanitization',
      booking_date: toISODate(addDays(now, -36)),
      total_amount: 26000,
      status: 'completed',
      created_at: addDays(now, -41).toISOString(),
      payments: [
        {
          amount: 26000,
          due_date: toISODate(addDays(now, -35)),
          paid_at: addDays(now, -35).toISOString(),
          status: 'paid',
          created_at: addDays(now, -38).toISOString(),
        },
      ],
    },
  ];

  // Add confirmed bookings on Day +5 to demonstrate Capacity Risk (Rule D)
  // Keep seed size reasonable (cap at 6 extra bookings if user configured huge capacity)
  const overflowCount = Math.min(safeCap + 1, 6);
  const sampleClients = [
    ['Arjun Khanna', 'AC Duct & Filter Service', 8500],
    ['Kavita Iyer', 'Marble Floor Crystallization', 13500],
    ['Nikhil Bose', 'Commercial Pantry Maintenance', 9500],
    ['Pooja Sharma', 'Full Home Upholstery Care', 11000],
    ['Harshvardhan Gill', 'Terrace Waterproof Coating', 19000],
    ['Ritu Agarwal', 'Showroom Lighting & Electrical Check', 7800],
  ] as const;

  for (let i = 0; i < overflowCount; i++) {
    const [name, service, amt] = sampleClients[i % sampleClients.length];
    bookingsWithPayments.push({
      customer_name: name,
      service_name: service,
      booking_date: toISODate(addDays(now, 5)),
      total_amount: amt,
      status: 'confirmed',
      created_at: addDays(now, -3).toISOString(),
      payments: [
        {
          amount: amt,
          due_date: toISODate(addDays(now, 5)),
          paid_at: addDays(now, -2).toISOString(),
          status: 'paid',
          created_at: addDays(now, -3).toISOString(),
        },
      ],
    });
  }

  return { enquiries, bookingsWithPayments };
}
