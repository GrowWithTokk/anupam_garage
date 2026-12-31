create table if not exists public.garage_admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.garage_visitor_greetings (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.garage_bookings (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  phone text not null check (char_length(btrim(phone)) between 10 and 15),
  vehicle text not null check (char_length(btrim(vehicle)) between 1 and 120),
  service text not null check (char_length(btrim(service)) between 1 and 120),
  preferred_date date not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.garage_orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  phone text not null check (char_length(btrim(phone)) between 10 and 15),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  total integer not null check (total >= 0),
  status text not null default 'new' check (status in ('new', 'contacted', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_garage_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.garage_admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_garage_admin() from public;
grant execute on function public.is_garage_admin() to authenticated;

alter table public.garage_admin_users enable row level security;
alter table public.garage_visitor_greetings enable row level security;
alter table public.garage_bookings enable row level security;
alter table public.garage_orders enable row level security;

drop policy if exists "Admins can read their own garage admin row" on public.garage_admin_users;
create policy "Admins can read their own garage admin row"
  on public.garage_admin_users for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Visitors can submit named garage greetings" on public.garage_visitor_greetings;
create policy "Visitors can submit named garage greetings"
  on public.garage_visitor_greetings for insert to anon, authenticated
  with check (char_length(btrim(name)) between 1 and 80);

drop policy if exists "Admins can read garage visitor greetings" on public.garage_visitor_greetings;
create policy "Admins can read garage visitor greetings"
  on public.garage_visitor_greetings for select to authenticated
  using ((select public.is_garage_admin()));

drop policy if exists "Visitors can submit garage bookings" on public.garage_bookings;
create policy "Visitors can submit garage bookings"
  on public.garage_bookings for insert to anon, authenticated
  with check (
    status = 'new'
    and char_length(btrim(customer_name)) between 1 and 120
    and char_length(btrim(phone)) between 10 and 15
    and char_length(btrim(vehicle)) between 1 and 120
    and char_length(btrim(service)) between 1 and 120
    and preferred_date >= current_date
  );

drop policy if exists "Admins can read garage bookings" on public.garage_bookings;
create policy "Admins can read garage bookings"
  on public.garage_bookings for select to authenticated
  using ((select public.is_garage_admin()));

drop policy if exists "Admins can update garage bookings" on public.garage_bookings;
create policy "Admins can update garage bookings"
  on public.garage_bookings for update to authenticated
  using ((select public.is_garage_admin()))
  with check ((select public.is_garage_admin()));

drop policy if exists "Visitors can submit garage orders" on public.garage_orders;
create policy "Visitors can submit garage orders"
  on public.garage_orders for insert to anon, authenticated
  with check (
    status = 'new'
    and char_length(btrim(customer_name)) between 1 and 120
    and char_length(btrim(phone)) between 10 and 15
    and jsonb_typeof(items) = 'array'
    and total >= 0
  );

drop policy if exists "Admins can read garage orders" on public.garage_orders;
create policy "Admins can read garage orders"
  on public.garage_orders for select to authenticated
  using ((select public.is_garage_admin()));

drop policy if exists "Admins can update garage orders" on public.garage_orders;
create policy "Admins can update garage orders"
  on public.garage_orders for update to authenticated
  using ((select public.is_garage_admin()))
  with check ((select public.is_garage_admin()));

grant select on public.garage_admin_users to authenticated;
grant select on public.garage_visitor_greetings to authenticated;
grant insert on public.garage_visitor_greetings to anon, authenticated;
grant insert on public.garage_bookings to anon, authenticated;
grant insert on public.garage_orders to anon, authenticated;
grant select, update on public.garage_bookings to authenticated;
grant select, update on public.garage_orders to authenticated;
