create table if not exists public.garage_shop_settings (
  id text primary key check (id = 'main'),
  is_open boolean not null default false,
  address text not null default '',
  map_url text not null default '',
  updated_at timestamptz not null default now(),
  constraint garage_shop_settings_map_url_valid
    check (map_url = '' or map_url ~ '^https?://')
);

insert into public.garage_shop_settings (id)
values ('main')
on conflict (id) do nothing;

create table if not exists public.garage_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category text not null check (char_length(btrim(category)) between 1 and 80),
  price integer not null check (price >= 0),
  original_price integer check (original_price is null or original_price >= price),
  badge text,
  image_url text not null default '',
  image_alt text not null default '',
  stock_quantity integer not null default 0 check (stock_quantity between 0 and 1000000),
  sort_order integer not null default 100,
  is_listed boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint garage_products_image_url_valid
    check (image_url = '' or image_url like 'assets/%' or image_url ~ '^https://')
);

insert into public.garage_products
  (slug, name, category, price, original_price, badge, image_url, image_alt, stock_quantity, sort_order)
values
  ('premium-automotive-battery', 'Premium Automotive Battery', 'Electrical', 6499, 7299, 'Bestseller', 'assets/WhatsApp Image 2026-12-31 at 4.14.04 PM (1).jpeg', 'Automotive battery', 0, 10),
  ('complete-brake-clutch-kit', 'Complete Brake & Clutch Kit', 'Brakes', 2899, null, 'Popular', 'assets/WhatsApp Image 2026-12-31 at 4.14.04 PM (2).jpeg', 'Brake and clutch parts kit', 0, 20),
  ('engine-drive-components', 'Engine & Drive Components', 'Engine', 1499, null, null, 'assets/WhatsApp Image 2026-12-31 at 4.14.03 PM.jpeg', 'E-rickshaw and motorcycle parts', 0, 30),
  ('suspension-service-kit', 'Suspension Service Kit', 'Suspension', 3299, null, 'New', 'assets/WhatsApp Image 2026-12-31 at 4.14.04 PM.jpeg', 'Automotive workshop parts', 0, 40)
on conflict (slug) do nothing;

alter table public.garage_shop_settings enable row level security;
alter table public.garage_products enable row level security;

drop policy if exists "Anyone can view garage shop settings" on public.garage_shop_settings;
create policy "Anyone can view garage shop settings"
  on public.garage_shop_settings for select to anon, authenticated
  using (true);

drop policy if exists "Garage admins can update shop settings" on public.garage_shop_settings;
create policy "Garage admins can update shop settings"
  on public.garage_shop_settings for update to authenticated
  using ((select public.is_garage_admin()))
  with check ((select public.is_garage_admin()));

drop policy if exists "Anyone can view listed garage products" on public.garage_products;
create policy "Anyone can view listed garage products"
  on public.garage_products for select to anon, authenticated
  using (is_listed or (select public.is_garage_admin()));

drop policy if exists "Garage admins can add products" on public.garage_products;
create policy "Garage admins can add products"
  on public.garage_products for insert to authenticated
  with check ((select public.is_garage_admin()));

drop policy if exists "Garage admins can update products" on public.garage_products;
create policy "Garage admins can update products"
  on public.garage_products for update to authenticated
  using ((select public.is_garage_admin()))
  with check ((select public.is_garage_admin()));

drop policy if exists "Garage admins can remove products" on public.garage_products;
create policy "Garage admins can remove products"
  on public.garage_products for delete to authenticated
  using ((select public.is_garage_admin()));

grant select on public.garage_shop_settings to anon, authenticated;
grant update on public.garage_shop_settings to authenticated;
grant select on public.garage_products to anon, authenticated;
grant insert, update, delete on public.garage_products to authenticated;

notify pgrst, 'reload schema';
