-- RESTO241 foundational schema + safe public order RPC (run in dedicated Supabase project)
create extension if not exists pgcrypto;
create type public.order_status as enum ('new','preparing','ready','served','completed','cancelled');
create type public.payment_method as enum ('cash','mobile_money');
create type public.payment_status as enum ('pending','paid','failed','refunded');
create table public.restaurants (
 id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique,
 phone text, address text, currency text not null default 'XAF', is_active boolean not null default true, created_at timestamptz default now()
);
create table public.restaurant_staff (
 id uuid primary key references auth.users(id) on delete cascade, restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 role text not null check(role in ('owner','manager','cook','server')), full_name text, created_at timestamptz default now()
);
create table public.dining_tables (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 table_number text not null, is_active boolean default true, unique(restaurant_id,table_number), unique(id,restaurant_id)
);
create table public.categories (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, sort_order int default 0, is_active boolean default true
);
create table public.products (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 category_id uuid references public.categories(id) on delete set null, name text not null, description text, image_url text,
 price_xaf bigint not null check(price_xaf>=0), is_available boolean default true, created_at timestamptz default now()
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete restrict,
 table_id uuid not null, order_number bigint generated always as identity, status public.order_status default 'new',
 payment_method public.payment_method not null default 'cash', payment_status public.payment_status default 'pending',
 total_xaf bigint not null check(total_xaf>=0), customer_note text, created_at timestamptz default now(), updated_at timestamptz default now(),
 foreign key(table_id,restaurant_id) references public.dining_tables(id,restaurant_id)
);
create table public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null, product_name text not null,
 unit_price_xaf bigint not null check(unit_price_xaf>=0), quantity int not null check(quantity>0), note text
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete restrict,
 method public.payment_method not null, status public.payment_status default 'pending', amount_xaf bigint not null check(amount_xaf>=0),
 provider_reference text, confirmed_at timestamptz, created_at timestamptz default now()
);
create index orders_restaurant_created_idx on public.orders(restaurant_id,created_at desc);
create index orders_restaurant_status_idx on public.orders(restaurant_id,status);
create index products_restaurant_idx on public.products(restaurant_id,is_available);
alter table public.restaurants enable row level security;
alter table public.restaurant_staff enable row level security;
alter table public.dining_tables enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
create function public.staff_restaurant_id() returns uuid language sql stable security definer set search_path=public
as $$ select restaurant_id from public.restaurant_staff where id=auth.uid() $$;
create policy "Public read active restaurants" on public.restaurants for select to anon,authenticated using (is_active);
create policy "Staff read own restaurant" on public.restaurants for select to authenticated using (id=public.staff_restaurant_id());
create policy "Staff read own profile" on public.restaurant_staff for select to authenticated using (id=auth.uid());
create policy "Staff read own tables" on public.dining_tables for select to authenticated using (restaurant_id=public.staff_restaurant_id());
create policy "Staff manage tables" on public.dining_tables for all to authenticated using (restaurant_id=public.staff_restaurant_id()) with check (restaurant_id=public.staff_restaurant_id());
create policy "Public read categories of active restaurants" on public.categories for select to anon,authenticated using (is_active and exists(select 1 from public.restaurants r where r.id=restaurant_id and r.is_active));
create policy "Staff manage categories" on public.categories for all to authenticated using (restaurant_id=public.staff_restaurant_id()) with check (restaurant_id=public.staff_restaurant_id());
create policy "Public read available dishes" on public.products for select to anon,authenticated using (is_available and exists(select 1 from public.restaurants r where r.id=restaurant_id and r.is_active));
create policy "Staff manage products" on public.products for all to authenticated using (restaurant_id=public.staff_restaurant_id()) with check (restaurant_id=public.staff_restaurant_id());
create policy "Staff read orders" on public.orders for select to authenticated using (restaurant_id=public.staff_restaurant_id());
create policy "Staff update orders" on public.orders for update to authenticated using (restaurant_id=public.staff_restaurant_id()) with check (restaurant_id=public.staff_restaurant_id());
create policy "Staff read order line items" on public.order_items for select to authenticated using (exists(select 1 from public.orders o where o.id=order_id and o.restaurant_id=public.staff_restaurant_id()));
create policy "Staff read payment records" on public.payments for select to authenticated using (exists(select 1 from public.orders o where o.id=order_id and o.restaurant_id=public.staff_restaurant_id()));
-- Submit orders safely: clients send product IDs and quantities, never prices or totals.
create or replace function public.submit_restaurant_order(p_slug text,p_table text,p_items jsonb,p_note text default null,p_payment_method text default 'cash')
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_restaurant public.restaurants; v_table public.dining_tables; v_order public.orders; v_total bigint:=0; v_item jsonb; v_product public.products; v_qty int;
begin
 if p_payment_method not in ('cash','mobile_money') then raise exception 'Payment method invalid'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>40 then raise exception 'Items invalid'; end if;
 select * into v_restaurant from public.restaurants where slug=p_slug and is_active=true;
 if not found then raise exception 'Restaurant unavailable'; end if;
 select * into v_table from public.dining_tables where restaurant_id=v_restaurant.id and table_number=p_table and is_active=true;
 if not found then raise exception 'Table unavailable'; end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
   v_qty:=(v_item->>'quantity')::int;
   if v_qty<1 or v_qty>25 then raise exception 'Quantity invalid'; end if;
   select * into v_product from public.products where id=(v_item->>'product_id')::uuid and restaurant_id=v_restaurant.id and is_available=true;
   if not found then raise exception 'Product unavailable'; end if;
   v_total:=v_total+v_product.price_xaf*v_qty;
 end loop;
 insert into public.orders(restaurant_id,table_id,payment_method,total_xaf,customer_note) values(v_restaurant.id,v_table.id,p_payment_method::public.payment_method,v_total,left(p_note,500)) returning * into v_order;
 for v_item in select * from jsonb_array_elements(p_items) loop
   v_qty:=(v_item->>'quantity')::int;
   select * into v_product from public.products where id=(v_item->>'product_id')::uuid and restaurant_id=v_restaurant.id and is_available=true;
   insert into public.order_items(order_id,product_id,product_name,unit_price_xaf,quantity) values(v_order.id,v_product.id,v_product.name,v_product.price_xaf,v_qty);
 end loop;
 return jsonb_build_object('order_id',v_order.id,'order_number',v_order.order_number,'total_xaf',v_total,'status',v_order.status);
end $$;
revoke all on function public.submit_restaurant_order(text,text,jsonb,text,text) from public;
grant execute on function public.submit_restaurant_order(text,text,jsonb,text,text) to anon,authenticated;
