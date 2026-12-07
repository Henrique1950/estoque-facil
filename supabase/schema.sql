-- Execute no SQL Editor de um projeto Supabase novo. Não insere exemplos.
begin;

create table if not exists public.products (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null check (char_length(btrim(category)) between 1 and 60),
  price_cents integer not null check (price_cents between 0 and 99999999),
  quantity integer not null check (quantity between 0 and 1000000),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table if not exists public.stock_movements (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null,
  type text not null check (type in ('entrada', 'saida')),
  quantity integer not null check (quantity between 1 and 1000000),
  balance_after integer not null check (balance_after between 0 and 1000000),
  created_at timestamptz not null default now(),
  foreign key (product_id, owner_id) references public.products(id, owner_id)
);

create index if not exists products_owner_idx on public.products(owner_id);
create index if not exists movements_owner_date_idx on public.stock_movements(owner_id, created_at desc);

alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
drop policy if exists products_read_own on public.products;
create policy products_read_own on public.products for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists movements_read_own on public.stock_movements;
create policy movements_read_own on public.stock_movements for select to authenticated
  using (owner_id = (select auth.uid()));

-- O cliente pode consultar somente seus registros. Toda escrita usa as funções.
revoke all on public.products, public.stock_movements from public, anon, authenticated;
grant select on public.products, public.stock_movements to authenticated;

create or replace function public.create_product(
  p_id uuid, p_name text, p_category text, p_price_cents integer, p_quantity integer
) returns public.products
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_product public.products;
begin
  if v_user is null then raise exception 'Sessão necessária.'; end if;
  if p_id is null or p_name is null or p_category is null
     or char_length(btrim(p_name)) not between 1 and 100
     or char_length(btrim(p_category)) not between 1 and 60
     or p_price_cents is null or p_price_cents not between 0 and 99999999
     or p_quantity is null or p_quantity not between 0 and 1000000 then
    raise exception 'Dados inválidos para cadastro.';
  end if;
  -- Serializa solicitações do mesmo usuário, inclusive repetições simultâneas.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  select * into v_product from public.products where id = p_id;
  if found then
    if v_product.owner_id <> v_user then raise exception 'Identificador já utilizado.'; end if;
    return v_product;
  end if;
  insert into public.products(id, owner_id, name, category, price_cents, quantity)
    values(p_id, v_user, btrim(p_name), btrim(p_category), p_price_cents, p_quantity)
    returning * into v_product;
  return v_product;
end;
$$;

create or replace function public.register_movement(
  p_id uuid, p_product_id uuid, p_type text, p_quantity integer
) returns public.stock_movements
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_product public.products;
  v_movement public.stock_movements;
  v_balance integer;
begin
  if v_user is null then raise exception 'Sessão necessária.'; end if;
  if p_id is null or p_product_id is null or p_type is null
     or p_type not in ('entrada', 'saida')
     or p_quantity is null or p_quantity not between 1 and 1000000 then
    raise exception 'Dados inválidos para movimentação.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));
  select * into v_movement from public.stock_movements where id = p_id;
  if found then
    if v_movement.owner_id <> v_user or v_movement.product_id <> p_product_id
       or v_movement.type <> p_type or v_movement.quantity <> p_quantity then
      raise exception 'Identificador já utilizado.';
    end if;
    return v_movement;
  end if;
  select * into v_product from public.products
    where id = p_product_id and owner_id = v_user for update;
  if not found then raise exception 'Produto não encontrado.'; end if;
  v_balance := v_product.quantity + case when p_type = 'entrada' then p_quantity else -p_quantity end;
  if v_balance < 0 then
    raise exception 'Estoque insuficiente. Disponível: % unidade(s).', v_product.quantity;
  end if;
  if v_balance > 1000000 then raise exception 'O saldo não pode ultrapassar 1.000.000 de unidades.'; end if;
  update public.products set quantity = v_balance where id = p_product_id and owner_id = v_user;
  insert into public.stock_movements(id, owner_id, product_id, type, quantity, balance_after)
    values(p_id, v_user, p_product_id, p_type, p_quantity, v_balance)
    returning * into v_movement;
  return v_movement;
end;
$$;

revoke all on function public.create_product(uuid,text,text,integer,integer) from public, anon;
revoke all on function public.register_movement(uuid,uuid,text,integer) from public, anon;
grant execute on function public.create_product(uuid,text,text,integer,integer) to authenticated;
grant execute on function public.register_movement(uuid,uuid,text,integer) to authenticated;

commit;
