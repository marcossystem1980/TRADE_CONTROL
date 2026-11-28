-- TRADE CONTROL | Etapa 2: histórico persistente de exportações do Administrador Trade.
-- Migração aditiva. Não altera negociações, conferências, catálogos ou permissões existentes.

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'A tabela public.profiles não existe. Aplique primeiro as migrações-base do TRADE CONTROL.';
  END IF;
  IF to_regclass('public.audit_log') IS NULL THEN
    RAISE EXCEPTION 'A tabela public.audit_log não existe. Aplique primeiro a migração de segurança/auditoria do TRADE CONTROL.';
  END IF;
  IF to_regprocedure('public.audit_row_change()') IS NULL THEN
    RAISE EXCEPTION 'A função public.audit_row_change() não existe. Aplique primeiro a migração de segurança/auditoria do TRADE CONTROL.';
  END IF;
  IF to_regprocedure('public.has_any_role(public.app_role[])') IS NULL THEN
    RAISE EXCEPTION 'A função public.has_any_role(public.app_role[]) não existe. Aplique primeiro a migração de segurança do TRADE CONTROL.';
  END IF;
END;
$$;

create table if not exists public.trade_export_history (
  id uuid primary key default gen_random_uuid(),
  export_type text not null check (export_type in ('monthly','full_backup')),
  reference_month date,
  file_name text not null,
  object_path text not null unique,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  record_count integer not null default 0 check (record_count >= 0),
  amount_total numeric(14,2) not null default 0 check (amount_total >= 0),
  metadata jsonb not null default '{}'::jsonb,
  generated_by uuid not null references public.profiles(id) on delete restrict,
  generated_at timestamptz not null default now(),
  constraint trade_export_month_first_day check (
    reference_month is null or extract(day from reference_month) = 1
  ),
  constraint trade_export_month_type_check check (
    (export_type = 'monthly' and reference_month is not null)
    or (export_type = 'full_backup' and reference_month is null)
  )
);

create index if not exists trade_export_history_generated_idx
  on public.trade_export_history (generated_at desc, id desc);

alter table public.trade_export_history enable row level security;
revoke all on public.trade_export_history from public, anon, authenticated;
grant select, insert on public.trade_export_history to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='trade_export_history'
      and policyname='trade_export_history_read_admin'
  ) then
    create policy trade_export_history_read_admin
      on public.trade_export_history for select to authenticated
      using (public.has_any_role(array['trade_admin']::public.app_role[]));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='trade_export_history'
      and policyname='trade_export_history_insert_admin'
  ) then
    create policy trade_export_history_insert_admin
      on public.trade_export_history for insert to authenticated
      with check (
        public.has_any_role(array['trade_admin']::public.app_role[])
        and generated_by = (select auth.uid())
      );
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname='trg_trade_export_history_audit'
      and tgrelid='public.trade_export_history'::regclass
  ) then
    create trigger trg_trade_export_history_audit
      after insert on public.trade_export_history
      for each row execute function public.audit_row_change();
  end if;
end;
$$;

comment on table public.trade_export_history is
  'Histórico imutável de arquivos mensais e backups gerados pelo Administrador Trade.';
comment on column public.trade_export_history.object_path is
  'Caminho do arquivo XLSX no bucket privado trade-exportacoes.';

-- Bucket privado dedicado aos arquivos gerados pelo ADM.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trade-exportacoes',
  'trade-exportacoes',
  false,
  104857600,
  array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']::text[]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='trade_exports_read_admin'
  ) then
    create policy trade_exports_read_admin
      on storage.objects for select to authenticated
      using (
        bucket_id = 'trade-exportacoes'
        and public.has_any_role(array['trade_admin']::public.app_role[])
        and (storage.foldername(name))[1] = 'exports'
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='trade_exports_insert_admin'
  ) then
    create policy trade_exports_insert_admin
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'trade-exportacoes'
        and public.has_any_role(array['trade_admin']::public.app_role[])
        and (storage.foldername(name))[1] = 'exports'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='trade_exports_delete_own_admin'
  ) then
    create policy trade_exports_delete_own_admin
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'trade-exportacoes'
        and public.has_any_role(array['trade_admin']::public.app_role[])
        and (storage.foldername(name))[1] = 'exports'
        and (storage.foldername(name))[2] = (select auth.uid())::text
      );
  end if;
end;
$$;
