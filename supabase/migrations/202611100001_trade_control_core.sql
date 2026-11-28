-- TRADE CONTROL | Estrutura principal do banco
-- Aplicar em projeto Supabase novo/dedicado após revisão do projeto de destino.

create type public.app_role as enum ('pending', 'trade_admin', 'finance', 'director');
create type public.payment_result as enum ('pending', 'confirmed', 'not_located');
create type public.legacy_record_kind as enum ('received', 'to_receive', 'event_record', 'section_total', 'other');
create type public.legacy_review_status as enum ('pending_review', 'approved', 'rejected');
create type public.pix_occurrence_status as enum ('open', 'identified', 'dismissed');

create sequence public.negotiation_code_seq;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Novo usuário',
  username text,
  role public.app_role not null default 'pending',
  is_active boolean not null default false,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_not_blank check (username is null or length(btrim(username)) > 0)
);
create unique index profiles_username_lower_uq on public.profiles (lower(username)) where username is not null;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  legal_name text,
  tax_id text,
  partner_type text not null default 'both' check (partner_type in ('manufacturer','supplier','both')),
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint suppliers_display_name_not_blank check (length(btrim(display_name)) > 0)
);
create unique index suppliers_display_name_lower_uq on public.suppliers (lower(btrim(display_name)));
create unique index suppliers_tax_id_uq on public.suppliers (regexp_replace(tax_id, '\D', '', 'g')) where tax_id is not null and btrim(tax_id) <> '';

create table public.supplier_pix_identifications (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  pix_display_name text not null,
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pix_display_name_not_blank check (length(btrim(pix_display_name)) > 0)
);
create unique index supplier_pix_display_name_lower_uq on public.supplier_pix_identifications (lower(btrim(pix_display_name)));
create index supplier_pix_supplier_idx on public.supplier_pix_identifications (supplier_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id) on delete restrict,
  name text not null,
  notes text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brands_name_not_blank check (length(btrim(name)) > 0)
);
create unique index brands_supplier_name_lower_uq on public.brands (supplier_id, lower(btrim(name))) where supplier_id is not null;
create unique index brands_unlinked_name_lower_uq on public.brands (lower(btrim(name))) where supplier_id is null;

create table public.commercial_groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  is_active boolean not null default true,
  display_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commercial_groups_code_check check (code in ('ZTT','CELLA','FENIX'))
);

create table public.classifications (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  display_order smallint not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.action_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint action_types_name_not_blank check (length(btrim(name)) > 0)
);

create table public.negotiations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  brand_id uuid references public.brands(id) on delete set null,
  brand_name_snapshot text,
  commercial_group_id uuid not null references public.commercial_groups(id) on delete restrict,
  classification_id uuid not null references public.classifications(id) on delete restrict,
  action_type_id uuid not null references public.action_types(id) on delete restrict,
  description text not null,
  negotiation_date date not null,
  reference_month date not null,
  amount numeric(14,2) not null check (amount > 0),
  internal_notes text,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint negotiations_reference_month_first_day check (extract(day from reference_month) = 1),
  constraint negotiations_description_not_blank check (length(btrim(description)) > 0)
);
create index negotiations_reference_month_idx on public.negotiations (reference_month);
create index negotiations_negotiation_date_idx on public.negotiations (negotiation_date);
create index negotiations_supplier_idx on public.negotiations (supplier_id);
create index negotiations_group_idx on public.negotiations (commercial_group_id);
create index negotiations_classification_idx on public.negotiations (classification_id);
create index negotiations_action_type_idx on public.negotiations (action_type_id);
create index negotiations_created_at_idx on public.negotiations (created_at desc);

create table public.financial_validations (
  negotiation_id uuid primary key references public.negotiations(id) on delete restrict,
  result public.payment_result not null default 'pending',
  notes text,
  validated_by uuid references public.profiles(id) on delete restrict,
  validated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint financial_validation_audit_check check (
    (result = 'pending' and validated_by is null and validated_at is null)
    or
    (result in ('confirmed','not_located') and validated_by is not null and validated_at is not null)
  )
);
create index financial_validations_result_idx on public.financial_validations (result);
create index financial_validations_validated_at_idx on public.financial_validations (validated_at desc);

create table public.finance_validation_events (
  id uuid primary key default gen_random_uuid(),
  negotiation_id uuid not null references public.negotiations(id) on delete restrict,
  previous_result public.payment_result not null,
  new_result public.payment_result not null,
  notes text,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  occurred_at timestamptz not null default now()
);
create index finance_validation_events_negotiation_idx on public.finance_validation_events (negotiation_id, occurred_at desc);

create table public.validation_attachments (
  id uuid primary key default gen_random_uuid(),
  negotiation_id uuid not null references public.negotiations(id) on delete restrict,
  bucket_id text not null default 'trade-comprovantes',
  object_path text not null unique,
  original_filename text not null,
  content_type text not null check (content_type in ('application/pdf','image/jpeg','image/png')),
  file_size_bytes bigint not null check (file_size_bytes > 0),
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  uploaded_at timestamptz not null default now(),
  constraint validation_attachments_bucket_check check (bucket_id = 'trade-comprovantes')
);
create index validation_attachments_negotiation_idx on public.validation_attachments (negotiation_id);

-- Ocorrências de PIX sem identificação ficam isoladas e não alteram negociações.
create table public.unidentified_pix_occurrences (
  id uuid primary key default gen_random_uuid(),
  pix_display_name_raw text not null,
  amount numeric(14,2) check (amount is null or amount > 0),
  movement_date date,
  reference_month date,
  bank_reference text,
  notes text,
  status public.pix_occurrence_status not null default 'open',
  identified_supplier_id uuid references public.suppliers(id) on delete restrict,
  identified_by uuid references public.profiles(id) on delete set null,
  identified_at timestamptz,
  created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint unidentified_pix_name_not_blank check (length(btrim(pix_display_name_raw)) > 0),
  constraint unidentified_pix_reference_month_first_day check (reference_month is null or extract(day from reference_month) = 1),
  constraint unidentified_pix_identification_check check (
    (status = 'identified' and identified_supplier_id is not null and identified_by is not null and identified_at is not null)
    or status in ('open','dismissed')
  )
);
create index unidentified_pix_status_idx on public.unidentified_pix_occurrences (status, created_at desc);

-- Auditoria genérica de alterações administrativas.
create table public.audit_log (
  id bigint generated always as identity primary key,
  entity_table text not null,
  entity_pk text not null,
  operation text not null check (operation in ('INSERT','UPDATE','DELETE')),
  old_data jsonb,
  new_data jsonb,
  actor_id uuid references public.profiles(id) on delete set null,
  occurred_at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log (entity_table, entity_pk, occurred_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, occurred_at desc);

-- Preservação do arquivo original por lote e por linha. A camada bruta nunca é reinterpretada automaticamente.
create table public.legacy_import_batches (
  id uuid primary key default gen_random_uuid(),
  source_file_name text not null,
  source_sha256 text not null,
  status text not null default 'prepared' check (status in ('prepared','imported','reviewing','reviewed','cancelled')),
  sheet_count integer not null default 0,
  source_row_count integer not null default 0,
  imported_by uuid references public.profiles(id) on delete set null,
  imported_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  constraint legacy_import_sha256_check check (source_sha256 ~ '^[0-9a-f]{64}$')
);

create table public.legacy_import_rows (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.legacy_import_batches(id) on delete restrict,
  source_sheet text not null,
  source_row integer not null check (source_row > 0),
  raw_cells jsonb not null,
  raw_formulas jsonb not null default '[]'::jsonb,
  has_data boolean not null default true,
  imported_at timestamptz not null default now(),
  unique (batch_id, source_sheet, source_row)
);
create index legacy_import_rows_batch_idx on public.legacy_import_rows (batch_id, source_sheet, source_row);

-- Camada opcional de interpretação revisada por pessoa. Nenhuma linha recebe uma classificação automática no primeiro carregamento.
create table public.legacy_record_interpretations (
  id uuid primary key default gen_random_uuid(),
  source_row_id uuid not null unique references public.legacy_import_rows(id) on delete restrict,
  record_kind public.legacy_record_kind not null default 'other',
  supplier_id uuid references public.suppliers(id) on delete restrict,
  supplier_name_raw text,
  negotiated_description_raw text,
  period_raw text,
  amount_raw numeric(14,2),
  amount_nature text check (amount_nature is null or amount_nature in ('received','to_receive','event_value','unknown')),
  date_raw text,
  parsed_date date,
  payment_method_raw text,
  status_raw text,
  group_label_raw text,
  classification_label_raw text,
  action_label_raw text,
  review_status public.legacy_review_status not null default 'pending_review',
  review_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint legacy_interpretation_review_check check (
    (review_status = 'pending_review' and reviewed_by is null and reviewed_at is null)
    or (review_status in ('approved','rejected') and reviewed_by is not null and reviewed_at is not null)
  )
);
create index legacy_interpretations_supplier_idx on public.legacy_record_interpretations (supplier_id);
create index legacy_interpretations_kind_idx on public.legacy_record_interpretations (record_kind, review_status);

-- Geração de código legível; o UUID continua sendo a chave técnica.
create or replace function public.assign_negotiation_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := 'NEG-' || to_char((clock_timestamp() at time zone 'America/Belem')::date, 'YYYY') || '-' || lpad(nextval('public.negotiation_code_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;
create trigger trg_negotiations_code before insert on public.negotiations
for each row execute function public.assign_negotiation_code();

create or replace function public.create_initial_financial_validation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.financial_validations (negotiation_id, result)
  values (new.id, 'pending');
  return new;
end;
$$;
create trigger trg_negotiations_initial_validation after insert on public.negotiations
for each row execute function public.create_initial_financial_validation();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Trigger auxiliar aplicado às tabelas com updated_at.
do $$
declare t text;
begin
  foreach t in array array['profiles','suppliers','supplier_pix_identifications','brands','commercial_groups','classifications','action_types','negotiations','financial_validations','unidentified_pix_occurrences','legacy_record_interpretations'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', 'trg_' || t || '_updated_at', t);
  end loop;
end;
$$;
