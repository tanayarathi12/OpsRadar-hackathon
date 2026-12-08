-- OpsRadar Initial Schema & Row-Level Security Policies
-- Target: Supabase PostgreSQL

create extension if not exists pgcrypto;

-- 1. business_profiles
create table if not exists public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(trim(business_name)) >= 2),
  industry text not null check (char_length(trim(industry)) >= 2),
  currency text not null default 'INR' check (char_length(trim(currency)) between 3 and 5),
  daily_capacity integer not null check (daily_capacity >= 1 and daily_capacity <= 10000),
  demo_loaded boolean not null default false,
  created_at timestamptz not null default now(),
  constraint business_profiles_owner_unique unique (owner_id)
);

-- 2. enquiries
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  customer_name text not null check (char_length(trim(customer_name)) >= 1),
  phone text not null default '',
  email text not null default '',
  service_name text not null check (char_length(trim(service_name)) >= 1),
  requested_date date not null,
  budget numeric(12, 2) not null default 0 check (budget >= 0),
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'converted', 'lost')),
  last_contacted_at timestamptz null,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 3. bookings
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  enquiry_id uuid null references public.enquiries(id) on delete set null,
  customer_name text not null check (char_length(trim(customer_name)) >= 1),
  service_name text not null check (char_length(trim(service_name)) >= 1),
  booking_date date not null,
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

-- 4. payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  amount numeric(12, 2) not null check (amount >= 0),
  due_date date not null,
  paid_at timestamptz null,
  status text not null default 'pending' check (status in ('pending', 'partial', 'paid', 'overdue')),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_business_profiles_owner_id
  on public.business_profiles (owner_id);

create index if not exists idx_enquiries_owner_id_status
  on public.enquiries (owner_id, status);

create index if not exists idx_enquiries_owner_id_requested_date
  on public.enquiries (owner_id, requested_date);

create index if not exists idx_bookings_owner_id_date
  on public.bookings (owner_id, booking_date);

create index if not exists idx_bookings_owner_id_status
  on public.bookings (owner_id, status);

create index if not exists idx_bookings_enquiry_id
  on public.bookings (enquiry_id);

create index if not exists idx_payments_owner_id_status
  on public.payments (owner_id, status);

create index if not exists idx_payments_booking_id
  on public.payments (booking_id);

create index if not exists idx_payments_owner_id_due_date
  on public.payments (owner_id, due_date);

-- Prevent collected payments (paid + partial) from exceeding booking total_amount
create or replace function public.enforce_payment_balance_limit()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_booking_total numeric(12, 2);
  v_other_collected numeric(12, 2);
begin
  if new.status in ('paid', 'partial') then
    select total_amount
      into v_booking_total
      from public.bookings
     where id = new.booking_id
       and owner_id = new.owner_id;

    if v_booking_total is null then
      raise exception 'Referenced booking does not exist or belongs to another owner';
    end if;

    select coalesce(sum(amount), 0)
      into v_other_collected
      from public.payments
     where booking_id = new.booking_id
       and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
       and status in ('paid', 'partial');

    if (v_other_collected + new.amount) > v_booking_total then
      raise exception 'Payment amount (%) exceeds remaining booking balance (%)',
        new.amount, (v_booking_total - v_other_collected);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_payment_balance_limit on public.payments;
create trigger trg_enforce_payment_balance_limit
  before insert or update on public.payments
  for each row
  execute function public.enforce_payment_balance_limit();

-- Enable Row Level Security on all application tables
alter table public.business_profiles enable row level security;
alter table public.enquiries enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;

-- RLS Policies: business_profiles
drop policy if exists "business_profiles_select_own" on public.business_profiles;
create policy "business_profiles_select_own"
  on public.business_profiles for select
  using (auth.uid() = owner_id);

drop policy if exists "business_profiles_insert_own" on public.business_profiles;
create policy "business_profiles_insert_own"
  on public.business_profiles for insert
  with check (auth.uid() = owner_id);

drop policy if exists "business_profiles_update_own" on public.business_profiles;
create policy "business_profiles_update_own"
  on public.business_profiles for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "business_profiles_delete_own" on public.business_profiles;
create policy "business_profiles_delete_own"
  on public.business_profiles for delete
  using (auth.uid() = owner_id);

-- RLS Policies: enquiries
drop policy if exists "enquiries_select_own" on public.enquiries;
create policy "enquiries_select_own"
  on public.enquiries for select
  using (auth.uid() = owner_id);

drop policy if exists "enquiries_insert_own" on public.enquiries;
create policy "enquiries_insert_own"
  on public.enquiries for insert
  with check (auth.uid() = owner_id);

drop policy if exists "enquiries_update_own" on public.enquiries;
create policy "enquiries_update_own"
  on public.enquiries for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "enquiries_delete_own" on public.enquiries;
create policy "enquiries_delete_own"
  on public.enquiries for delete
  using (auth.uid() = owner_id);

-- RLS Policies: bookings (also verify linked enquiry_id belongs to owner if provided)
drop policy if exists "bookings_select_own" on public.bookings;
create policy "bookings_select_own"
  on public.bookings for select
  using (auth.uid() = owner_id);

drop policy if exists "bookings_insert_own" on public.bookings;
create policy "bookings_insert_own"
  on public.bookings for insert
  with check (
    auth.uid() = owner_id
    and (
      enquiry_id is null
      or exists (
        select 1 from public.enquiries e
        where e.id = enquiry_id and e.owner_id = auth.uid()
      )
    )
  );

drop policy if exists "bookings_update_own" on public.bookings;
create policy "bookings_update_own"
  on public.bookings for update
  using (auth.uid() = owner_id)
  with check (
    auth.uid() = owner_id
    and (
      enquiry_id is null
      or exists (
        select 1 from public.enquiries e
        where e.id = enquiry_id and e.owner_id = auth.uid()
      )
    )
  );

drop policy if exists "bookings_delete_own" on public.bookings;
create policy "bookings_delete_own"
  on public.bookings for delete
  using (auth.uid() = owner_id);

-- RLS Policies: payments (also verify linked booking_id belongs to owner)
drop policy if exists "payments_select_own" on public.payments;
create policy "payments_select_own"
  on public.payments for select
  using (auth.uid() = owner_id);

drop policy if exists "payments_insert_own" on public.payments;
create policy "payments_insert_own"
  on public.payments for insert
  with check (
    auth.uid() = owner_id
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "payments_update_own" on public.payments;
create policy "payments_update_own"
  on public.payments for update
  using (auth.uid() = owner_id)
  with check (
    auth.uid() = owner_id
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "payments_delete_own" on public.payments;
create policy "payments_delete_own"
  on public.payments for delete
  using (auth.uid() = owner_id);
