-- Roamquest community backend (Supabase free tier).
-- Run once in the Supabase SQL editor. Then put the project URL and anon key in js/config.js.

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  spot_key text not null check (length(spot_key) < 80),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  overnight text check (overnight in ('yes','no','unsure','na')),
  price text check (price in ('free','paid','')),
  amount text check (length(amount) < 20),
  quiet smallint check (quiet between 0 and 5),
  has text[] check (cardinality(has) <= 10),
  note text check (length(note) <= 300),
  author text check (length(author) <= 30),
  device text check (length(device) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists reports_spot on public.reports (spot_key);
create index if not exists reports_geo on public.reports (lat, lon);

create table if not exists public.spots (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (length(key) < 80),
  type text not null check (type in ('mine','mh','camp','water','dump','wc','view')),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  name text check (length(name) <= 60),
  tags jsonb not null default '{}'::jsonb check (pg_column_size(tags) < 2000),
  author text check (length(author) <= 30),
  device text check (length(device) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists spots_geo on public.spots (lat, lon);

create table if not exists public.pins (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('help','offer','warning','meetup')),
  title text not null check (length(title) between 3 and 80),
  body text check (length(body) <= 300),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  author text check (length(author) <= 30),
  device text check (length(device) <= 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours' check (expires_at <= now() + interval '7 days')
);
create index if not exists pins_geo on public.pins (lat, lon);

alter table public.reports enable row level security;
alter table public.spots enable row level security;
alter table public.pins enable row level security;

-- Everyone can read. Anyone with the app can add. Nobody can edit or delete from the app.
create policy "read reports" on public.reports for select using (true);
create policy "add reports" on public.reports for insert with check (true);
create policy "read spots" on public.spots for select using (true);
create policy "add spots" on public.spots for insert with check (true);
create policy "read live pins" on public.pins for select using (expires_at > now());
create policy "add pins" on public.pins for insert with check (true);

-- Simple flood protection: at most 30 rows per device per hour in each table.
create or replace function public.rq_rate_limit() returns trigger language plpgsql as $$
begin
  if new.device is not null and (select count(*) from public.reports where device = new.device and created_at > now() - interval '1 hour')
     + (select count(*) from public.spots where device = new.device and created_at > now() - interval '1 hour')
     + (select count(*) from public.pins where device = new.device and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate limit';
  end if;
  return new;
end $$;
create trigger rq_rl_reports before insert on public.reports for each row execute function public.rq_rate_limit();
create trigger rq_rl_spots before insert on public.spots for each row execute function public.rq_rate_limit();
create trigger rq_rl_pins before insert on public.pins for each row execute function public.rq_rate_limit();
