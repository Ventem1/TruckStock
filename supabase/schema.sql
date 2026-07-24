create table public.inventory_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, category text not null default 'Other', qty integer not null default 0 check (qty >= 0),
  unit text not null default 'ea', min integer not null default 0 check (min >= 0), location text not null default '',
  favorite boolean not null default false, notes text, updated text not null default 'Just now',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, qty integer not null check (qty > 0), unit text not null default 'ea',
  item_id uuid references public.inventory_items(id) on delete cascade, note text,
  created_at timestamptz not null default now()
);
alter table public.inventory_items enable row level security;
alter table public.shopping_list_items enable row level security;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select, insert, update, delete on public.shopping_list_items to authenticated;
create policy "Users manage their own inventory" on public.inventory_items for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users manage their own list" on public.shopping_list_items for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
