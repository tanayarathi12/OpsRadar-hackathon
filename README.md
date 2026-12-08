# OpsRadar — Intelligent Business Operations & Decision Engine

**OpsRadar** is a full-stack business operations and explainable decision-engine platform built for small and medium-sized service-based businesses. Instead of merely storing enquiries, bookings, and payment ledgers, OpsRadar continuously analyzes operational records in PostgreSQL and produces prioritized, transparent, actionable recommendations.

---

## Table of Contents

1. [Problem Statement](#problem-statement)
2. [Target Users](#target-users)
3. [Proposed Solution](#proposed-solution)
4. [Core Features](#core-features)
5. [Explainable Intelligence & Decision Engine](#explainable-intelligence--decision-engine)
6. [Technology Stack](#technology-stack)
7. [Architecture](#architecture)
8. [Database Schema & Security (RLS)](#database-schema--security-rls)
9. [Installation & Local Setup](#installation--local-setup)
10. [Environment Variables](#environment-variables)
11. [Supabase Setup (`opsradar-hackathon`)](#supabase-setup-opsradar-hackathon)
12. [Testing](#testing)
13. [GitHub & Vercel Deployment](#github--vercel-deployment)
14. [Assumptions & Limitations](#assumptions--limitations)
15. [Live Application URL](#live-application-url)

---

## Problem Statement

Small and medium-sized service businesses juggle customer enquiries, scheduled bookings, daily staff/slot capacity, and partial/overdue payments. Standard CRUD trackers store these records but fail to answer the critical daily questions:

1. Which customer enquiries need immediate attention before the lead goes cold?
2. Which upcoming bookings carry unpaid balances and risk no-shows?
3. Which payments are overdue and how much cash is actually at risk?
4. Which upcoming service days are approaching or exceeding daily capacity?
5. Why is enquiry-to-booking conversion underperforming?
6. Is collected revenue declining relative to the prior period?
7. What single action should the business owner take **next**?

---

## Target Users

- Small and medium-sized service businesses (facility & cleaning services, home/commercial maintenance, clinics, consulting practices, studios, agencies, fitness & repair businesses).
- Business owners and operations managers who need immediate daily clarity without enterprise ERP complexity.

---

## Proposed Solution

OpsRadar combines:

- **Authenticated Multi-Tenant Operations Tracking** backed by Supabase PostgreSQL and Row Level Security (`auth.uid()`).
- **An Explainable Deterministic Decision Engine** (`src/lib/intelligence-engine.ts`) that scores operational risks from `0–100` using documented business rules—with zero black-box AI or external paid APIs.

---

## Core Features

- **Authentication & Onboarding:** Email/password Sign Up, Login, Logout, SSR cookie session persistence, protected routes, and business capacity setup (`business_profiles`).
- **One-Click Demo Workspace:** Inserts realistic sample enquiries, bookings, and partial/overdue payments directly into Supabase under the logged-in user, with idempotent duplicate-insertion protection (`demo_loaded` flag).
- **Main Dashboard:** Live KPIs (Total Enquiries, Bookings, Conversion Rate, Collected Revenue, Pending & Overdue Receivables, Upcoming Bookings), Recharts Revenue Trend & Enquiry Funnel charts, and Top Operational Risk Alerts.
- **Enquiry Management:** Full CRUD, search, status filtering (`new`, `contacted`, `qualified`, `converted`, `lost`), one-click **Log Contact**, and one-click **Convert to Booking**.
- **Booking Management:** Full CRUD, enquiry linking, live daily capacity check during scheduling, status updates (`pending`, `confirmed`, `completed`, `cancelled`), and per-booking outstanding balance tracking.
- **Payment Management:** Record full or partial payments, due dates, automatic runtime overdue detection, strict client/server/PostgreSQL overpayment prevention, and one-click **Mark Paid**.
- **Intelligence Centre:** Dedicated decision workspace with priority tier filters, category filters, transparent score factor breakdowns, and direct record navigation.

---

## Explainable Intelligence & Decision Engine

Located in `src/lib/intelligence-engine.ts`, the engine evaluates six deterministic rules over live database records:

### Decision Rules

| Rule | Category | Trigger & Logic |
| :--- | :--- | :--- |
| **Rule A** | Unanswered Enquiries | Flags active enquiries (`new`, `contacted`, `qualified`) with >24 hours since `last_contacted_at` (or `created_at`). Score escalates (+8 pts/day unanswered, up to +25 pts) and spikes (+10 to +25 pts) as `requested_date` approaches. |
| **Rule B** | Upcoming Unpaid Bookings | Flags `pending`/`confirmed` bookings occurring within the next 3 days that have `outstandingBalance > 0`. Tomorrow/today bookings escalate to Critical (85–95 pts). |
| **Rule C** | Overdue Payments | Flags payments explicitly marked `overdue` or `pending` past `due_date` (when booking still has `outstandingBalance > 0`). Escalates +3 pts per day overdue (max +30) plus receivable size weighting. |
| **Rule D** | Capacity Risk | Compares `confirmed` bookings per future date against `daily_capacity`. Triggers High/Medium warning at `>= 80%` utilization and Critical alert (90–100 pts) when `> 100%` capacity. |
| **Rule E** | Conversion Performance | Evaluates 30-day enquiry conversion rate. Only flags low conversion (`< 25%`) when sample size is sufficient (`>= 5` enquiries in the 30-day window). |
| **Rule F** | Revenue Performance | Compares recent 30-day collected revenue against the preceding 30-day period. Only flags declines (`>= 20%` drop) when baseline data is sufficient (`>= 2` settled payments and `previousRevenue > 0`). |

### Priority Bands & Explainability

- **Critical:** `85–100`
- **High:** `65–84`
- **Medium:** `40–64`
- **Low:** `0–39`

Every alert answers four explicit questions and exposes its exact `scoreBreakdown` factors:
1. **What happened?**
2. **Why is it important?**
3. **What should the business owner do?**
4. **Which record is affected?** (with direct deep-link navigation)

---

## Technology Stack

- **Framework:** Next.js 16 (App Router, Server Actions, Server Components)
- **Language:** TypeScript (strict mode)
- **UI & Styling:** React 19, Tailwind CSS v4, Lucide React
- **Charts:** Recharts
- **Validation:** Zod
- **Backend & Auth:** Supabase PostgreSQL, Supabase Auth, `@supabase/ssr`
- **Testing:** Vitest

---

## Architecture

```text
Browser / Client Components (Enquiries, Bookings, Payments, Intelligence filters)
        │
        ▼ (Server Actions + Zod validation + Balance checks)
Next.js App Router Server Layer (src/app/actions.ts, src/lib/workspace-data.ts)
        │
        ├──▶ Deterministic Intelligence Engine (src/lib/intelligence-engine.ts)
        │
        ▼ (@supabase/ssr authenticated session cookies)
Supabase PostgreSQL + Row Level Security (auth.uid() = owner_id)
```

---

## Database Schema & Security (RLS)

Migration file: `supabase/migrations/0001_initial_schema.sql`

### Tables
1. `business_profiles` (`id`, `owner_id`, `business_name`, `industry`, `currency`, `daily_capacity`, `demo_loaded`, `created_at`)
2. `enquiries` (`id`, `owner_id`, `customer_name`, `phone`, `email`, `service_name`, `requested_date`, `budget`, `status`, `last_contacted_at`, `notes`, `created_at`)
3. `bookings` (`id`, `owner_id`, `enquiry_id`, `customer_name`, `service_name`, `booking_date`, `total_amount`, `status`, `created_at`)
4. `payments` (`id`, `owner_id`, `booking_id`, `amount`, `due_date`, `paid_at`, `status`, `created_at`)

### Security & Integrity Controls
- **Row Level Security (RLS)** enabled on all 4 tables with explicit `SELECT`, `INSERT`, `UPDATE` (`USING` + `WITH CHECK`), and `DELETE` policies tied to `auth.uid() = owner_id`.
- Cross-tenant foreign key protection inside `bookings` and `payments` RLS policies (`EXISTS` check verifying referenced `enquiry_id` / `booking_id` belongs to `auth.uid()`).
- Non-negative financial constraints and valid status `CHECK` constraints at the PostgreSQL level.
- Trigger `enforce_payment_balance_limit()` ensuring collected (`paid` + `partial`) payments on a booking can never exceed `bookings.total_amount`.
- Zero service-role keys or private credentials exposed in client or server code.

---

## Installation & Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase project URL and anon key

# 3. Run development server
npm run dev
```

---

## Environment Variables

Only public client-safe Supabase credentials are required:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Never add `SUPABASE_SERVICE_ROLE_KEY` or database passwords to client-exposed files or `.env.example`.

---

## Supabase Setup (`opsradar-hackathon`)

1. Sign in to [Supabase](https://supabase.com/dashboard) and create a new project named **`opsradar-hackathon`** in a region close to India (e.g., **Mumbai — `ap-south-1`** or **Singapore — `ap-southeast-1`**).
2. Open **SQL Editor** in the Supabase dashboard and run the full contents of `supabase/migrations/0001_initial_schema.sql`.
3. Under **Authentication -> Providers -> Email**, keep Email Auth enabled (for smooth hackathon demo testing, you may optionally disable "Confirm email" under Email provider settings if immediate login without email verification is preferred).
4. Under **Project Settings -> API**, copy the **Project URL** and **anon / public key** into `.env.local` (and Vercel Environment Variables).

---

## Testing

Run unit tests, TypeScript checks, ESLint, and production build:

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

Test coverage (`src/lib/__tests__/`):
- All 6 Intelligence Engine rules (Rules A–F), weighted scoring, priority bands, sample-size guards, duplicate suppression, sorting, and explainability fields.
- Zod validation schemas and payment-balance overpayment/cancelled-booking rejection logic.
- Demo workspace seed data balance integrity.

---

## GitHub & Vercel Deployment

### Push to GitHub (`opsradar-hackathon`, single `main` branch)

```bash
gh auth login
gh repo create opsradar-hackathon --public --source=. --remote=origin --push
```

Or with standard `git`:

```bash
git remote add origin https://github.com/<your-username>/opsradar-hackathon.git
git push -u origin main
```

### Deploy to Vercel

1. Import `opsradar-hackathon` in [Vercel](https://vercel.com/new).
2. Add Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Deploy with default Next.js build settings (`npm run build`).
4. Add your Vercel deployment URL to Supabase **Authentication -> URL Configuration -> Site URL / Redirect URLs**.

---

## Assumptions & Limitations

- **Deterministic Intelligence:** Recommendations are computed using explicit, auditable business rules rather than machine learning or external LLM APIs.
- **Single-Owner Business Model:** Each authenticated user owns one `business_profile` and isolated operational records (`owner_id = auth.uid()`). Multi-user team roles (RBAC) are intentionally excluded from the MVP scope.
- **Currency Formatting:** Defaults to `INR` (`en-IN` locale formatting), with optional selection of `USD`, `EUR`, or `GBP` during onboarding.

---

## Live Application URL

- **Status:** Pending Supabase project credentials (`opsradar-hackathon`) and Vercel deployment authorization.
