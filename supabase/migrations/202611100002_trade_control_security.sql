-- TRADE CONTROL | Perfis, permissões e RLS

create or replace function public.has_any_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role = any (p_roles)
  );
$$;
revoke all on function public.has_any_role(public.app_role[]) from public;
grant execute on function public.has_any_role(public.app_role[]) to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, is_active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name',''), nullif(split_part(coalesce(new.email,''),'@',1),''), 'Novo usuário'),
    'pending',
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created_trade_control
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.admin_set_profile_access(
  p_user_id uuid,
  p_role public.app_role,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_any_role(array['trade_admin']::public.app_role[]) then
    raise exception 'Acesso permitido somente ao administrador Trade.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() and (p_role <> 'trade_admin' or p_is_active = false) then
    raise exception 'O administrador não pode remover ou bloquear o próprio acesso.' using errcode = '22023';
  end if;
  if p_role = 'pending' and p_is_active = true then
    raise exception 'Um perfil pendente não pode ser ativado.' using errcode = '22023';
  end if;
  update public.profiles
     set role = p_role,
         is_active = p_is_active,
         updated_at = now()
   where id = p_user_id;
  if not found then
    raise exception 'Perfil não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.admin_set_profile_access(uuid, public.app_role, boolean) from public;
grant execute on function public.admin_set_profile_access(uuid, public.app_role, boolean) to authenticated;

create or replace function public.finance_set_payment_result(
  p_negotiation_id uuid,
  p_result public.payment_result,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_previous public.payment_result;
begin
  if not public.has_any_role(array['finance']::public.app_role[]) then
    raise exception 'A conferência financeira é permitida somente ao perfil Financeiro.' using errcode = '42501';
  end if;
  if p_result not in ('confirmed','not_located') then
    raise exception 'O resultado deve ser confirmado ou não localizado.' using errcode = '22023';
  end if;

  select result into v_previous
    from public.financial_validations
   where negotiation_id = p_negotiation_id
   for update;
  if not found then
    raise exception 'Validação da negociação não encontrada.' using errcode = 'P0002';
  end if;

  update public.financial_validations
     set result = p_result,
         notes = nullif(btrim(p_notes),''),
         validated_by = auth.uid(),
         validated_at = now(),
         updated_at = now()
   where negotiation_id = p_negotiation_id;

  insert into public.finance_validation_events (
    negotiation_id, previous_result, new_result, notes, actor_id
  ) values (
    p_negotiation_id, v_previous, p_result, nullif(btrim(p_notes),''), auth.uid()
  );
end;
$$;
revoke all on function public.finance_set_payment_result(uuid, public.payment_result, text) from public;
grant execute on function public.finance_set_payment_result(uuid, public.payment_result, text) to authenticated;

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_old jsonb; v_new jsonb; v_pk text;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_pk := coalesce(v_new ->> 'id', v_new ->> 'negotiation_id', 'unknown');
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_pk := coalesce(v_new ->> 'id', v_new ->> 'negotiation_id', 'unknown');
  else
    v_old := to_jsonb(old);
    v_pk := coalesce(v_old ->> 'id', v_old ->> 'negotiation_id', 'unknown');
  end if;

  insert into public.audit_log (entity_table, entity_pk, operation, old_data, new_data, actor_id)
  values (tg_table_name, v_pk, tg_op, v_old, v_new, auth.uid());

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- RLS em todas as tabelas expostas pelo schema public.
alter table public.profiles enable row level security;
alter table public.suppliers enable row level security;
alter table public.supplier_pix_identifications enable row level security;
alter table public.brands enable row level security;
alter table public.commercial_groups enable row level security;
alter table public.classifications enable row level security;
alter table public.action_types enable row level security;
alter table public.negotiations enable row level security;
alter table public.financial_validations enable row level security;
alter table public.finance_validation_events enable row level security;
alter table public.validation_attachments enable row level security;
alter table public.unidentified_pix_occurrences enable row level security;
alter table public.audit_log enable row level security;
alter table public.legacy_import_batches enable row level security;
alter table public.legacy_import_rows enable row level security;
alter table public.legacy_record_interpretations enable row level security;

-- Perfis: cada pessoa consulta/edita apenas os campos do próprio perfil. Trade Admin consulta todos.
grant select on public.profiles to authenticated;
grant update (full_name, username, avatar_path) on public.profiles to authenticated;
create policy profiles_read_active_directory on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
create policy profiles_update_self on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Cadastros mestre.
grant select, insert, update, delete on public.suppliers, public.supplier_pix_identifications, public.brands,
  public.commercial_groups, public.classifications, public.action_types to authenticated;

do $$
declare t text;
begin
  foreach t in array array['suppliers','supplier_pix_identifications','brands','commercial_groups','classifications','action_types'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.has_any_role(array[''trade_admin'',''finance'',''director'']::public.app_role[]))', t || '_read_active_roles', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_any_role(array[''trade_admin'']::public.app_role[]))', t || '_insert_trade_admin', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_any_role(array[''trade_admin'']::public.app_role[])) with check (public.has_any_role(array[''trade_admin'']::public.app_role[]))', t || '_update_trade_admin', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_any_role(array[''trade_admin'']::public.app_role[]))', t || '_delete_trade_admin', t);
  end loop;
end;
$$;

-- Negociações: Trade administra; Financeiro e Diretoria consultam.
grant select, insert, update on public.negotiations to authenticated;
create policy negotiations_read_roles on public.negotiations for select to authenticated
using (public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
create policy negotiations_insert_trade on public.negotiations for insert to authenticated
with check (public.has_any_role(array['trade_admin']::public.app_role[]) and created_by = (select auth.uid()));
create policy negotiations_update_trade on public.negotiations for update to authenticated
using (public.has_any_role(array['trade_admin']::public.app_role[]))
with check (public.has_any_role(array['trade_admin']::public.app_role[]));
-- Negociações não são apagadas fisicamente; a validação financeira vinculada e a auditoria preservam o histórico.

-- Situação financeira: leitura direta; alteração exclusivamente pela função controlada.
grant select on public.financial_validations, public.finance_validation_events to authenticated;
create policy financial_validations_read_roles on public.financial_validations for select to authenticated
using (public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
create policy finance_validation_events_read_roles on public.finance_validation_events for select to authenticated
using (public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
revoke insert, update, delete on public.financial_validations, public.finance_validation_events from anon, authenticated;

-- Comprovantes: Financeiro inclui; os três perfis autorizados consultam.
grant select, insert, delete on public.validation_attachments to authenticated;
create policy validation_attachments_read_roles on public.validation_attachments for select to authenticated
using (public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
create policy validation_attachments_insert_finance on public.validation_attachments for insert to authenticated
with check (
  public.has_any_role(array['finance']::public.app_role[])
  and uploaded_by = (select auth.uid())
  and split_part(object_path, '/', 1) = 'negociacoes'
  and split_part(object_path, '/', 2) = negotiation_id::text
);
create policy validation_attachments_delete_trade on public.validation_attachments for delete to authenticated
using (public.has_any_role(array['trade_admin']::public.app_role[]));

-- PIX sem identificação: ocorrência independente de qualquer negociação.
grant select, insert, update, delete on public.unidentified_pix_occurrences to authenticated;
create policy unidentified_pix_read_roles on public.unidentified_pix_occurrences for select to authenticated
using (public.has_any_role(array['trade_admin','finance','director']::public.app_role[]));
create policy unidentified_pix_insert_roles on public.unidentified_pix_occurrences for insert to authenticated
with check (public.has_any_role(array['trade_admin','finance']::public.app_role[]) and created_by = (select auth.uid()));
create policy unidentified_pix_update_roles on public.unidentified_pix_occurrences for update to authenticated
using (public.has_any_role(array['trade_admin','finance']::public.app_role[]))
with check (public.has_any_role(array['trade_admin','finance']::public.app_role[]));
create policy unidentified_pix_delete_trade on public.unidentified_pix_occurrences for delete to authenticated
using (public.has_any_role(array['trade_admin']::public.app_role[]));

-- Histórico bruto: leitura para Trade e Diretoria; importação não é feita pelo navegador comum.
grant select, insert, update on public.legacy_import_batches to authenticated;
grant select, insert on public.legacy_import_rows to authenticated;
create policy legacy_batches_read_roles on public.legacy_import_batches for select to authenticated
using (public.has_any_role(array['trade_admin','director']::public.app_role[]));
create policy legacy_batches_insert_trade on public.legacy_import_batches for insert to authenticated
with check (public.has_any_role(array['trade_admin']::public.app_role[]));
create policy legacy_batches_update_trade on public.legacy_import_batches for update to authenticated
using (public.has_any_role(array['trade_admin']::public.app_role[]))
with check (public.has_any_role(array['trade_admin']::public.app_role[]));
create policy legacy_rows_read_roles on public.legacy_import_rows for select to authenticated
using (public.has_any_role(array['trade_admin','director']::public.app_role[]));
create policy legacy_rows_insert_trade on public.legacy_import_rows for insert to authenticated
with check (public.has_any_role(array['trade_admin']::public.app_role[]));

-- Interpretação histórica: somente Trade pode revisar e relacionar com cadastros normalizados.
grant select, insert, update on public.legacy_record_interpretations to authenticated;
create policy legacy_interpretations_read_roles on public.legacy_record_interpretations for select to authenticated
using (public.has_any_role(array['trade_admin','director']::public.app_role[]));
create policy legacy_interpretations_insert_trade on public.legacy_record_interpretations for insert to authenticated
with check (public.has_any_role(array['trade_admin']::public.app_role[]));
create policy legacy_interpretations_update_trade on public.legacy_record_interpretations for update to authenticated
using (public.has_any_role(array['trade_admin']::public.app_role[]))
with check (public.has_any_role(array['trade_admin']::public.app_role[]));

-- Logs gerais: consulta reservada ao Trade Admin e Diretoria.
grant select on public.audit_log to authenticated;
create policy audit_log_read_admin_director on public.audit_log for select to authenticated
using (public.has_any_role(array['trade_admin','director']::public.app_role[]));

-- Auditoria nas operações comerciais e nos cadastros.
do $$
declare t text;
begin
  foreach t in array array['suppliers','supplier_pix_identifications','brands','commercial_groups','classifications','action_types','negotiations','unidentified_pix_occurrences','legacy_record_interpretations'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row_change()', 'trg_' || t || '_audit', t);
  end loop;
end;
$$;

-- Nada do schema public deve ficar acessível ao papel anônimo.
revoke all on public.profiles, public.suppliers, public.supplier_pix_identifications, public.brands,
  public.commercial_groups, public.classifications, public.action_types, public.negotiations,
  public.financial_validations, public.finance_validation_events, public.validation_attachments,
  public.unidentified_pix_occurrences, public.audit_log, public.legacy_import_batches,
  public.legacy_import_rows, public.legacy_record_interpretations from anon;
