-- TRADE CONTROL | Views para consultas do frontend e políticas de arquivos.

create or replace view public.v_trade_negotiations
with (security_invoker = true)
as
select
  n.id,
  n.code,
  n.supplier_id,
  s.display_name as supplier_name,
  n.brand_id,
  coalesce(b.name, n.brand_name_snapshot) as brand_name,
  n.commercial_group_id,
  g.code as commercial_group,
  n.classification_id,
  c.name as classification,
  n.action_type_id,
  a.name as action_type,
  n.description,
  n.negotiation_date,
  n.reference_month,
  n.amount,
  fv.result as payment_result,
  fv.notes as finance_notes,
  fv.validated_by,
  fv.validated_at,
  p.full_name as validated_by_name,
  n.created_by,
  n.created_at,
  n.updated_at
from public.negotiations n
join public.suppliers s on s.id = n.supplier_id
join public.commercial_groups g on g.id = n.commercial_group_id
join public.classifications c on c.id = n.classification_id
join public.action_types a on a.id = n.action_type_id
left join public.brands b on b.id = n.brand_id
join public.financial_validations fv on fv.negotiation_id = n.id
left join public.profiles p on p.id = fv.validated_by;

grant select on public.v_trade_negotiations to authenticated;

create or replace view public.v_trade_monthly_summary
with (security_invoker = true)
as
select
  n.reference_month,
  count(*)::bigint as negotiation_count,
  coalesce(sum(n.amount),0)::numeric(14,2) as negotiated_total,
  coalesce(sum(n.amount) filter (where fv.result = 'confirmed'),0)::numeric(14,2) as confirmed_total,
  coalesce(sum(n.amount) filter (where fv.result = 'pending'),0)::numeric(14,2) as awaiting_validation_total,
  coalesce(sum(n.amount) filter (where fv.result = 'not_located'),0)::numeric(14,2) as not_located_total
from public.negotiations n
join public.financial_validations fv on fv.negotiation_id = n.id
group by n.reference_month;

grant select on public.v_trade_monthly_summary to authenticated;

create or replace view public.v_trade_action_summary
with (security_invoker = true)
as
select
  n.reference_month,
  a.id as action_type_id,
  a.name as action_type,
  count(*)::bigint as negotiation_count,
  coalesce(sum(n.amount),0)::numeric(14,2) as negotiated_total,
  coalesce(sum(n.amount) filter (where fv.result = 'confirmed'),0)::numeric(14,2) as confirmed_total,
  coalesce(sum(n.amount) filter (where fv.result = 'pending'),0)::numeric(14,2) as awaiting_validation_total,
  coalesce(sum(n.amount) filter (where fv.result = 'not_located'),0)::numeric(14,2) as not_located_total
from public.negotiations n
join public.action_types a on a.id = n.action_type_id
join public.financial_validations fv on fv.negotiation_id = n.id
group by n.reference_month, a.id, a.name;

grant select on public.v_trade_action_summary to authenticated;

create or replace view public.v_trade_classification_summary
with (security_invoker = true)
as
select
  n.reference_month,
  c.id as classification_id,
  c.name as classification,
  count(*)::bigint as negotiation_count,
  coalesce(sum(n.amount),0)::numeric(14,2) as negotiated_total,
  coalesce(sum(n.amount) filter (where fv.result = 'confirmed'),0)::numeric(14,2) as confirmed_total,
  coalesce(sum(n.amount) filter (where fv.result = 'pending'),0)::numeric(14,2) as awaiting_validation_total,
  coalesce(sum(n.amount) filter (where fv.result = 'not_located'),0)::numeric(14,2) as not_located_total
from public.negotiations n
join public.classifications c on c.id = n.classification_id
join public.financial_validations fv on fv.negotiation_id = n.id
group by n.reference_month, c.id, c.name;

grant select on public.v_trade_classification_summary to authenticated;

-- Criar os buckets privados no Dashboard do Supabase antes de habilitar os uploads:
-- trade-comprovantes (privado; PDF/JPEG/PNG; limite recomendado 15 MB)
-- trade-perfis (privado; JPEG/PNG/WebP; limite recomendado 5 MB)
-- trade-arquivo-historico (privado; acesso somente Trade Admin; limite adequado ao XLSX)

create policy trade_proofs_read_roles on storage.objects
for select to authenticated
using (
  bucket_id = 'trade-comprovantes'
  and public.has_any_role(array['trade_admin','finance','director']::public.app_role[])
);

create policy trade_proofs_insert_finance on storage.objects
for insert to authenticated
with check (
  bucket_id = 'trade-comprovantes'
  and public.has_any_role(array['finance']::public.app_role[])
  and (storage.foldername(name))[1] = 'negociacoes'
  and exists (
    select 1 from public.financial_validations fv
    where fv.negotiation_id::text = (storage.foldername(name))[2]
  )
);

create policy trade_proofs_delete_admin on storage.objects
for delete to authenticated
using (
  bucket_id = 'trade-comprovantes'
  and public.has_any_role(array['trade_admin']::public.app_role[])
);

create policy trade_profile_photos_read_roles on storage.objects
for select to authenticated
using (
  bucket_id = 'trade-perfis'
  and public.has_any_role(array['trade_admin','finance','director']::public.app_role[])
);

create policy trade_profile_photos_insert_self on storage.objects
for insert to authenticated
with check (
  bucket_id = 'trade-perfis'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_any_role(array['trade_admin','finance','director']::public.app_role[])
);

create policy trade_profile_photos_update_self on storage.objects
for update to authenticated
using (
  bucket_id = 'trade-perfis'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_any_role(array['trade_admin','finance','director']::public.app_role[])
)
with check (
  bucket_id = 'trade-perfis'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_any_role(array['trade_admin','finance','director']::public.app_role[])
);

create policy trade_profile_photos_delete_self on storage.objects
for delete to authenticated
using (
  bucket_id = 'trade-perfis'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.has_any_role(array['trade_admin','finance','director']::public.app_role[])
);
