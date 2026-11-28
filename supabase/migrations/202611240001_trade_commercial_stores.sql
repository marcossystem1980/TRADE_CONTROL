-- TRADE CONTROL | Cadastro de lojas por grupo comercial
-- Migração aditiva: não altera negociações, grupos existentes ou dados anteriores.

create table if not exists public.commercial_stores (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  commercial_group_id uuid not null references public.commercial_groups(id) on delete restrict,
  uf char(2) not null,
  legal_name text not null,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commercial_stores_nickname_not_blank check (length(btrim(nickname)) > 0),
  constraint commercial_stores_legal_name_not_blank check (length(btrim(legal_name)) > 0),
  constraint commercial_stores_uf_check check (uf in (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
    'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
  ))
);

-- O apelido é único em todo o cadastro, sem diferenciar maiúsculas/minúsculas
-- nem permitir duplicação por espaços extras. Registros inativos também preservam o nome.
create unique index if not exists commercial_stores_nickname_unique_idx
  on public.commercial_stores (lower(regexp_replace(btrim(nickname), '\s+', ' ', 'g')));
create index if not exists commercial_stores_group_idx
  on public.commercial_stores (commercial_group_id, is_active, nickname);

alter table public.commercial_stores enable row level security;
revoke all on public.commercial_stores from public, anon;
grant select, insert, update on public.commercial_stores to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='commercial_stores' and policyname='commercial_stores_read_roles'
  ) then
    create policy commercial_stores_read_roles on public.commercial_stores
      for select to authenticated
      using (public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='commercial_stores' and policyname='commercial_stores_insert_trade'
  ) then
    create policy commercial_stores_insert_trade on public.commercial_stores
      for insert to authenticated
      with check (public.has_any_role(array['trade_admin']::public.app_role[]) and created_by = (select auth.uid()));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='commercial_stores' and policyname='commercial_stores_update_trade'
  ) then
    create policy commercial_stores_update_trade on public.commercial_stores
      for update to authenticated
      using (public.has_any_role(array['trade_admin']::public.app_role[]))
      with check (public.has_any_role(array['trade_admin']::public.app_role[]));
  end if;
end;
$$;

-- Atualização automática de updated_at e trilha de auditoria, como nos demais cadastros.
do $$
begin
  if not exists (select 1 from pg_trigger where tgname='trg_commercial_stores_updated_at') then
    create trigger trg_commercial_stores_updated_at
      before update on public.commercial_stores
      for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname='trg_commercial_stores_audit') then
    create trigger trg_commercial_stores_audit
      after insert or update or delete on public.commercial_stores
      for each row execute function public.audit_row_change();
  end if;
end;
$$;

comment on table public.commercial_stores is
  'Lojas cadastradas pelo Trade Admin e vinculadas a um dos grupos comerciais oficiais.';
comment on column public.commercial_stores.nickname is
  'Apelido exclusivo da loja, sem repetição entre grupos.';
