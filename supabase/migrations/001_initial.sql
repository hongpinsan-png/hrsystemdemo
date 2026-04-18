-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Drivers (also used as the auth profile table)
create table public.drivers (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  phone text unique not null,
  email text,
  role text not null default 'driver' check (role in ('driver', 'boss')),
  base_salary numeric not null default 0,
  per_trip_rate numeric not null default 0,
  meal_rate numeric not null default 0,
  fuel_rate numeric not null default 0,
  overnight_rate numeric not null default 0,
  toll_cap numeric not null default 0,
  epf_no text,
  socso_no text,
  bank_account text,
  bank_code text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Attendance
create table public.attendance (
  id uuid primary key default uuid_generate_v4(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  date date not null,
  clock_in_time timestamptz,
  clock_in_lat numeric,
  clock_in_lng numeric,
  clock_out_time timestamptz,
  clock_out_lat numeric,
  clock_out_lng numeric,
  corrected_by uuid references public.drivers(id),
  notes text,
  unique(driver_id, date)
);

-- Trips
create table public.trips (
  id uuid primary key default uuid_generate_v4(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  date date not null,
  trip_count integer not null default 0,
  unique(driver_id, date)
);

-- Allowance claims
create table public.allowance_claims (
  id uuid primary key default uuid_generate_v4(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  date date not null,
  type text not null check (type in ('meal', 'fuel', 'toll', 'parking', 'overnight')),
  amount numeric not null,
  notes text,
  receipt_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid references public.drivers(id),
  reviewed_at timestamptz,
  auto_generated boolean not null default false,
  created_at timestamptz not null default now()
);

-- Payroll periods
create table public.payroll_periods (
  id uuid primary key default uuid_generate_v4(),
  month text not null unique,
  status text not null default 'open' check (status in ('open', 'locked')),
  locked_at timestamptz,
  locked_by uuid references public.drivers(id)
);

-- Payroll records (computed on lock)
create table public.payroll_records (
  id uuid primary key default uuid_generate_v4(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  period_id uuid not null references public.payroll_periods(id) on delete cascade,
  days_worked integer not null default 0,
  trips_count integer not null default 0,
  base_salary numeric not null default 0,
  trip_pay numeric not null default 0,
  meal_total numeric not null default 0,
  fuel_total numeric not null default 0,
  toll_total numeric not null default 0,
  overnight_total numeric not null default 0,
  gross_pay numeric not null default 0,
  employee_epf numeric not null default 0,
  employer_epf numeric not null default 0,
  employee_socso numeric not null default 0,
  employer_socso numeric not null default 0,
  net_pay numeric not null default 0,
  unique(driver_id, period_id)
);

-- Storage bucket for receipts
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false)
  on conflict do nothing;

-- ============================================================
-- Row-Level Security
-- ============================================================

alter table public.drivers enable row level security;
alter table public.attendance enable row level security;
alter table public.trips enable row level security;
alter table public.allowance_claims enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_records enable row level security;

-- Helper: is the current user a boss?
create or replace function public.is_boss()
returns boolean language sql security definer as $$
  select exists (
    select 1 from public.drivers where id = auth.uid() and role = 'boss'
  );
$$;

-- drivers: boss sees all, driver sees own row
create policy "boss_all_drivers" on public.drivers for all to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_own" on public.drivers for select to authenticated
  using (id = auth.uid());

-- attendance: boss all, driver own
create policy "boss_all_attendance" on public.attendance for all to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_own_attendance" on public.attendance for select to authenticated
  using (driver_id = auth.uid());
create policy "driver_insert_attendance" on public.attendance for insert to authenticated
  with check (driver_id = auth.uid());
create policy "driver_update_attendance" on public.attendance for update to authenticated
  using (driver_id = auth.uid());

-- trips: boss all, driver own
create policy "boss_all_trips" on public.trips for all to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_own_trips" on public.trips for select to authenticated
  using (driver_id = auth.uid());
create policy "driver_insert_trips" on public.trips for insert to authenticated
  with check (driver_id = auth.uid());
create policy "driver_update_trips" on public.trips for update to authenticated
  using (driver_id = auth.uid());

-- allowance_claims: boss all, driver can only select/insert own rows (never update/delete)
create policy "boss_all_claims" on public.allowance_claims for all to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_own_claims" on public.allowance_claims for select to authenticated
  using (driver_id = auth.uid());
create policy "driver_insert_claims" on public.allowance_claims for insert to authenticated
  with check (driver_id = auth.uid());
-- Explicitly block drivers from modifying or deleting claims after submission
create policy "driver_no_update_claims" on public.allowance_claims for update to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_no_delete_claims" on public.allowance_claims for delete to authenticated
  using (is_boss());

-- payroll_periods: boss all, driver read
create policy "boss_all_periods" on public.payroll_periods for all to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_read_periods" on public.payroll_periods for select to authenticated
  using (true);

-- payroll_records: boss all, driver own
create policy "boss_all_records" on public.payroll_records for all to authenticated
  using (is_boss()) with check (is_boss());
create policy "driver_own_records" on public.payroll_records for select to authenticated
  using (driver_id = auth.uid());

-- Storage: drivers can upload to receipts/<their uid>/*
create policy "driver_upload_receipt" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts' and
    (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "driver_view_own_receipt" on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts' and
    (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "boss_all_receipts" on storage.objects for all to authenticated
  using (bucket_id = 'receipts' and is_boss())
  with check (bucket_id = 'receipts' and is_boss());
