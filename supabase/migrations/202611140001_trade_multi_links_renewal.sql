-- TRADE CONTROL | V6 revisada: múltiplos vínculos, período, modalidade e renovação
-- Migração ADITIVA. Não apaga nem regrava negociações históricas ou validações financeiras.
-- Modalidade histórica permanece NULL quando não há evidência explícita no JSON legado.
-- Fazer backup e confirmar o projeto Supabase antes de executar.

begin;

-- 1) Campos estruturados; internal_notes é mantido para compatibilidade e histórico.
alter table public.negotiations
  add column if not exists modality text,
  add column if not exists period_months smallint,
  add column if not exists details text,
  add column if not exists renewed_from_negotiation_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'negotiations_modality_check' AND conrelid = 'public.negotiations'::regclass) THEN
    ALTER TABLE public.negotiations
      ADD CONSTRAINT negotiations_modality_check CHECK (modality IS NULL OR modality IN ('proprio','farmarcas'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'negotiations_period_months_check' AND conrelid = 'public.negotiations'::regclass) THEN
    ALTER TABLE public.negotiations
      ADD CONSTRAINT negotiations_period_months_check CHECK (period_months IS NULL OR period_months BETWEEN 1 AND 3);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'negotiations_renewed_from_fk' AND conrelid = 'public.negotiations'::regclass) THEN
    ALTER TABLE public.negotiations
      ADD CONSTRAINT negotiations_renewed_from_fk
      FOREIGN KEY (renewed_from_negotiation_id) REFERENCES public.negotiations(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'negotiations_no_self_renewal' AND conrelid = 'public.negotiations'::regclass) THEN
    ALTER TABLE public.negotiations
      ADD CONSTRAINT negotiations_no_self_renewal
      CHECK (renewed_from_negotiation_id IS NULL OR renewed_from_negotiation_id <> id);
  END IF;
END $$;

create index if not exists negotiations_modality_idx on public.negotiations(modality);
create index if not exists negotiations_period_idx on public.negotiations(negotiation_date, period_months);
create index if not exists negotiations_renewed_from_idx on public.negotiations(renewed_from_negotiation_id);

-- 2) Aproveitar os metadados da V2-V5 e as colunas legadas sem perder texto.
DO $$
DECLARE
  r record;
  v_json jsonb;
  v_modality text;
  v_period smallint;
  v_details text;
  v_prefix text := '[TRADE_CONTROL_FORM_V1]' || E'\n';
BEGIN
  FOR r IN
    SELECT n.id, n.internal_notes, n.modality, n.period_months, n.details
      FROM public.negotiations n
  LOOP
    v_json := NULL;
    v_modality := r.modality;
    v_period := r.period_months;
    v_details := r.details;

    IF r.internal_notes LIKE v_prefix || '%' THEN
      BEGIN
        v_json := substring(r.internal_notes FROM length(v_prefix) + 1)::jsonb;
      EXCEPTION WHEN others THEN
        v_json := NULL;
      END;
    END IF;

    IF v_json IS NOT NULL THEN
      -- Somente modalidade explicitamente gravada no JSON pode ser recuperada.
      -- Não inferir modalidade pelo nome do fornecedor.
      IF v_json ->> 'modality' IN ('proprio','farmarcas') THEN
        v_modality := v_json ->> 'modality';
      END IF;
      IF v_period IS NULL AND coalesce(v_json ->> 'periodMonths','') ~ '^[1-3]$' THEN
        v_period := (v_json ->> 'periodMonths')::smallint;
      END IF;
      IF v_details IS NULL THEN
        v_details := nullif(concat_ws(E'\n\n',
          nullif(btrim(v_json ->> 'details'),''),
          nullif(btrim(v_json ->> 'observations'),'')
        ), '');
      END IF;
    ELSIF v_details IS NULL
          AND nullif(btrim(r.internal_notes),'') IS NOT NULL
          AND r.internal_notes NOT LIKE v_prefix || '%' THEN
      -- Texto legado sem envelope: copiar para o novo campo sem apagar a origem.
      v_details := btrim(r.internal_notes);
    END IF;

    UPDATE public.negotiations
       SET modality = v_modality,
           period_months = v_period,
           details = v_details
     WHERE id = r.id
       AND (modality IS DISTINCT FROM v_modality
         OR period_months IS DISTINCT FROM v_period
         OR details IS DISTINCT FROM v_details);
  END LOOP;
END $$;

-- 3) Relações muitos-para-muitos. As FKs antigas permanecem como vínculo primário/compatível.
create table if not exists public.negotiation_commercial_groups (
  negotiation_id uuid not null references public.negotiations(id) on delete restrict,
  commercial_group_id uuid not null references public.commercial_groups(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (negotiation_id, commercial_group_id)
);
create index if not exists negotiation_commercial_groups_group_idx
  on public.negotiation_commercial_groups(commercial_group_id, negotiation_id);

create table if not exists public.negotiation_classifications (
  negotiation_id uuid not null references public.negotiations(id) on delete restrict,
  classification_id uuid not null references public.classifications(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (negotiation_id, classification_id)
);
create index if not exists negotiation_classifications_class_idx
  on public.negotiation_classifications(classification_id, negotiation_id);

insert into public.negotiation_commercial_groups (negotiation_id, commercial_group_id)
select id, commercial_group_id from public.negotiations
on conflict do nothing;

insert into public.negotiation_classifications (negotiation_id, classification_id)
select id, classification_id from public.negotiations
on conflict do nothing;

alter table public.negotiation_commercial_groups enable row level security;
alter table public.negotiation_classifications enable row level security;
REVOKE ALL ON TABLE public.negotiation_commercial_groups, public.negotiation_classifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.negotiation_commercial_groups, public.negotiation_classifications TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='negotiation_commercial_groups' AND policyname='negotiation_groups_read_roles') THEN
    CREATE POLICY negotiation_groups_read_roles ON public.negotiation_commercial_groups
      FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['trade_admin','finance','director']::public.app_role[]));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='negotiation_classifications' AND policyname='negotiation_classifications_read_roles') THEN
    CREATE POLICY negotiation_classifications_read_roles ON public.negotiation_classifications
      FOR SELECT TO authenticated USING (public.has_any_role(ARRAY['trade_admin','finance','director']::public.app_role[]));
  END IF;
END $$;

-- 4) Auditoria dos vínculos múltiplos.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_negotiation_groups_audit' AND tgrelid='public.negotiation_commercial_groups'::regclass) THEN
    CREATE TRIGGER trg_negotiation_groups_audit AFTER INSERT OR UPDATE OR DELETE
      ON public.negotiation_commercial_groups FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_negotiation_classifications_audit' AND tgrelid='public.negotiation_classifications'::regclass) THEN
    CREATE TRIGGER trg_negotiation_classifications_audit AFTER INSERT OR UPDATE OR DELETE
      ON public.negotiation_classifications FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();
  END IF;
END $$;

-- 5) RPC transacional. Negociação e todos os seus vínculos são salvos juntos.
create or replace function public.trade_save_negotiation(
  p_negotiation_id uuid,
  p_supplier_id uuid,
  p_brand_id uuid,
  p_brand_name_snapshot text,
  p_group_ids uuid[],
  p_classification_ids uuid[],
  p_action_type_id uuid,
  p_description text,
  p_negotiation_date date,
  p_reference_month date,
  p_amount numeric,
  p_modality text,
  p_period_months smallint,
  p_details text,
  p_renewed_from_negotiation_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
DECLARE
  v_id uuid;
  v_group_ids uuid[];
  v_class_ids uuid[];
  v_existing_groups uuid[];
  v_existing_classes uuid[];
  v_first_group uuid;
  v_first_class uuid;
  v_supplier_name text;
  v_validation_result public.payment_result;
BEGIN
  IF NOT public.has_any_role(ARRAY['trade_admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Somente o Administrador Trade pode cadastrar ou editar negociações.' USING ERRCODE='42501';
  END IF;

  IF p_supplier_id IS NULL OR p_action_type_id IS NULL OR p_negotiation_date IS NULL
     OR p_reference_month IS NULL OR extract(day from p_reference_month) <> 1
     OR p_amount IS NULL OR p_amount <= 0
     OR p_modality IS NULL OR p_modality NOT IN ('proprio','farmarcas')
     OR (p_period_months IS NOT NULL AND p_period_months NOT BETWEEN 1 AND 3)
     OR length(btrim(coalesce(p_description,''))) = 0 THEN
    RAISE EXCEPTION 'Confira fornecedor, ação, datas, valor, modalidade e período.' USING ERRCODE='22023';
  END IF;

  SELECT array_agg(x.id ORDER BY x.display_order, x.name)
    INTO v_group_ids
    FROM (SELECT DISTINCT unnest(coalesce(p_group_ids, ARRAY[]::uuid[])) AS id) picked
    JOIN public.commercial_groups x ON x.id = picked.id AND x.is_active;

  SELECT array_agg(x.id ORDER BY x.display_order, x.name)
    INTO v_class_ids
    FROM (SELECT DISTINCT unnest(coalesce(p_classification_ids, ARRAY[]::uuid[])) AS id) picked
    JOIN public.classifications x ON x.id = picked.id AND x.is_active;

  IF coalesce(cardinality(v_group_ids),0) = 0 OR cardinality(v_group_ids) <> cardinality(p_group_ids) THEN
    RAISE EXCEPTION 'Selecione ao menos um grupo ativo e confira os vínculos.' USING ERRCODE='22023';
  END IF;
  IF coalesce(cardinality(v_class_ids),0) = 0 OR cardinality(v_class_ids) <> cardinality(p_classification_ids) THEN
    RAISE EXCEPTION 'Selecione ao menos uma classificação ativa e confira os vínculos.' USING ERRCODE='22023';
  END IF;

  SELECT display_name INTO v_supplier_name FROM public.suppliers WHERE id=p_supplier_id AND is_active;
  IF v_supplier_name IS NULL THEN
    RAISE EXCEPTION 'Fabricante/fornecedor não encontrado ou inativo.' USING ERRCODE='23503';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.action_types WHERE id=p_action_type_id AND is_active) THEN
    RAISE EXCEPTION 'Tipo de ação não encontrado ou inativo.' USING ERRCODE='23503';
  END IF;
  IF p_brand_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.brands b
     WHERE b.id = p_brand_id
       AND b.is_active
       AND (b.supplier_id IS NULL OR b.supplier_id = p_supplier_id)
  ) THEN
    RAISE EXCEPTION 'A marca selecionada não está ativa ou não pertence ao fabricante/fornecedor.' USING ERRCODE='23503';
  END IF;
  IF length(coalesce(p_details,'')) > 5000 THEN
    RAISE EXCEPTION 'Os detalhes da negociação excedem o limite permitido.' USING ERRCODE='22023';
  END IF;
  IF (p_modality='farmarcas') <> (
    position('FARMARCAS' in regexp_replace(upper(v_supplier_name),'[^A-Z0-9]','','g')) > 0
    OR position('FARMACAS' in regexp_replace(upper(v_supplier_name),'[^A-Z0-9]','','g')) > 0
  ) THEN
    RAISE EXCEPTION 'A modalidade selecionada não corresponde ao fabricante/fornecedor.' USING ERRCODE='22023';
  END IF;

  v_first_group := v_group_ids[1];
  v_first_class := v_class_ids[1];

  IF p_renewed_from_negotiation_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.negotiations WHERE id=p_renewed_from_negotiation_id) THEN
      RAISE EXCEPTION 'A negociação de origem da renovação não foi encontrada.' USING ERRCODE='23503';
    END IF;
    IF p_renewed_from_negotiation_id = p_negotiation_id THEN
      RAISE EXCEPTION 'Uma negociação não pode renovar a si mesma.' USING ERRCODE='22023';
    END IF;
  END IF;

  IF p_negotiation_id IS NULL THEN
    INSERT INTO public.negotiations (
      supplier_id, brand_id, brand_name_snapshot, commercial_group_id, classification_id,
      action_type_id, description, negotiation_date, reference_month, amount, modality,
      period_months, details, renewed_from_negotiation_id, created_by, updated_by
    ) VALUES (
      p_supplier_id, p_brand_id, nullif(btrim(p_brand_name_snapshot),''), v_first_group, v_first_class,
      p_action_type_id, btrim(p_description), p_negotiation_date, p_reference_month, p_amount,
      p_modality, p_period_months, nullif(btrim(p_details),''), p_renewed_from_negotiation_id,
      auth.uid(), auth.uid()
    ) RETURNING id INTO v_id;
  ELSE
    v_id := p_negotiation_id;

    -- A negociação fica imutável após qualquer conferência financeira.
    -- Isso impede que uma confirmação/comprovante antigo permaneça associado
    -- a um acordo cujo valor, parceiro ou condições foram alterados.
    SELECT fv.result
      INTO v_validation_result
      FROM public.financial_validations fv
     WHERE fv.negotiation_id = v_id
     FOR UPDATE;

    IF NOT FOUND OR v_validation_result <> 'pending' THEN
      RAISE EXCEPTION 'Esta negociação já passou pela conferência financeira e não pode ser editada. Use Renovar negociação para registrar um novo acordo.'
        USING ERRCODE = '55000';
    END IF;

    SELECT array_agg(cg.id ORDER BY cg.display_order, cg.name)
      INTO v_existing_groups FROM public.negotiation_commercial_groups ncg
      JOIN public.commercial_groups cg ON cg.id=ncg.commercial_group_id WHERE ncg.negotiation_id=v_id;
    SELECT array_agg(cl.id ORDER BY cl.display_order, cl.name)
      INTO v_existing_classes FROM public.negotiation_classifications ncl
      JOIN public.classifications cl ON cl.id=ncl.classification_id WHERE ncl.negotiation_id=v_id;

    UPDATE public.negotiations SET
      supplier_id=p_supplier_id,
      brand_id=p_brand_id,
      brand_name_snapshot=nullif(btrim(p_brand_name_snapshot),''),
      commercial_group_id=v_first_group,
      classification_id=v_first_class,
      action_type_id=p_action_type_id,
      description=btrim(p_description),
      negotiation_date=p_negotiation_date,
      reference_month=p_reference_month,
      amount=p_amount,
      modality=p_modality,
      period_months=p_period_months,
      details=nullif(btrim(p_details),''),
      renewed_from_negotiation_id=coalesce(renewed_from_negotiation_id,p_renewed_from_negotiation_id),
      updated_by=auth.uid()
    WHERE id=v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Negociação não encontrada para edição.' USING ERRCODE='P0002';
    END IF;
  END IF;

  -- Só regrava as associações quando houve alteração, preservando a auditoria limpa.
  IF p_negotiation_id IS NULL OR coalesce(v_existing_groups,ARRAY[]::uuid[]) IS DISTINCT FROM v_group_ids THEN
    -- Aplica somente a diferença: não apaga/reinsere vínculos que continuam iguais.
    DELETE FROM public.negotiation_commercial_groups
     WHERE negotiation_id=v_id AND NOT (commercial_group_id = ANY(v_group_ids));
    INSERT INTO public.negotiation_commercial_groups(negotiation_id,commercial_group_id)
    SELECT v_id, unnest(v_group_ids)
    ON CONFLICT (negotiation_id, commercial_group_id) DO NOTHING;
  END IF;
  IF p_negotiation_id IS NULL OR coalesce(v_existing_classes,ARRAY[]::uuid[]) IS DISTINCT FROM v_class_ids THEN
    DELETE FROM public.negotiation_classifications
     WHERE negotiation_id=v_id AND NOT (classification_id = ANY(v_class_ids));
    INSERT INTO public.negotiation_classifications(negotiation_id,classification_id)
    SELECT v_id, unnest(v_class_ids)
    ON CONFLICT (negotiation_id, classification_id) DO NOTHING;
  END IF;

  RETURN v_id;
END;
$$;
revoke all on function public.trade_save_negotiation(uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid) from public, anon, authenticated;
grant execute on function public.trade_save_negotiation(uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid) to authenticated;

-- A escrita passa exclusivamente pela RPC transacional: impede que um cliente
-- grave a negociação sem criar/atualizar os vínculos muitos-para-muitos.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.negotiations FROM anon, authenticated;
GRANT SELECT ON TABLE public.negotiations TO authenticated;

-- Funções acionadas somente por triggers não precisam ser chamadas diretamente
-- pelo navegador via RPC. As triggers já existentes continuam instaladas.
REVOKE ALL ON FUNCTION public.assign_negotiation_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_row_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_initial_financial_validation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

-- 6) View mantém as colunas antigas e acrescenta metadados/listas completos.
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
  n.updated_at,
  n.modality,
  n.period_months,
  n.details,
  n.renewed_from_negotiation_id,
  coalesce(glist.names, ARRAY[g.name]) as commercial_groups,
  coalesce(clist.names, ARRAY[c.name]) as classifications
from public.negotiations n
join public.suppliers s on s.id = n.supplier_id
join public.commercial_groups g on g.id = n.commercial_group_id
join public.classifications c on c.id = n.classification_id
join public.action_types a on a.id = n.action_type_id
left join public.brands b on b.id = n.brand_id
join public.financial_validations fv on fv.negotiation_id = n.id
left join public.profiles p on p.id = fv.validated_by
left join lateral (
  select array_agg(cg.name order by cg.display_order, cg.name) as names
  from public.negotiation_commercial_groups ncg
  join public.commercial_groups cg on cg.id=ncg.commercial_group_id
  where ncg.negotiation_id=n.id
) glist on true
left join lateral (
  select array_agg(cl.name order by cl.display_order, cl.name) as names
  from public.negotiation_classifications ncl
  join public.classifications cl on cl.id=ncl.classification_id
  where ncl.negotiation_id=n.id
) clist on true;

REVOKE ALL ON TABLE public.v_trade_negotiations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_trade_negotiations TO authenticated;

-- Sumários por categoria: cada negociação aparece uma vez em cada categoria associada.
-- Totais de categorias podem se sobrepor; o total geral continua vindo de negotiations.
create or replace view public.v_trade_classification_summary
with (security_invoker = true)
as
select
  n.reference_month,
  c.id as classification_id,
  c.name as classification,
  count(distinct n.id)::bigint as negotiation_count,
  coalesce(sum(n.amount),0)::numeric(14,2) as negotiated_total,
  coalesce(sum(n.amount) filter (where fv.result = 'confirmed'),0)::numeric(14,2) as confirmed_total,
  coalesce(sum(n.amount) filter (where fv.result = 'pending'),0)::numeric(14,2) as awaiting_validation_total,
  coalesce(sum(n.amount) filter (where fv.result = 'not_located'),0)::numeric(14,2) as not_located_total
from public.negotiations n
join public.negotiation_classifications ncl on ncl.negotiation_id=n.id
join public.classifications c on c.id=ncl.classification_id
join public.financial_validations fv on fv.negotiation_id=n.id
group by n.reference_month,c.id,c.name;

REVOKE ALL ON TABLE public.v_trade_classification_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_trade_classification_summary TO authenticated;

create or replace view public.v_trade_group_summary
with (security_invoker = true)
as
select
  n.reference_month,
  g.id as commercial_group_id,
  g.code as commercial_group,
  g.name as group_name,
  count(distinct n.id)::bigint as negotiation_count,
  coalesce(sum(n.amount),0)::numeric(14,2) as negotiated_total,
  coalesce(sum(n.amount) filter (where fv.result = 'confirmed'),0)::numeric(14,2) as confirmed_total,
  coalesce(sum(n.amount) filter (where fv.result = 'pending'),0)::numeric(14,2) as awaiting_validation_total,
  coalesce(sum(n.amount) filter (where fv.result = 'not_located'),0)::numeric(14,2) as not_located_total
from public.negotiations n
join public.negotiation_commercial_groups ncg on ncg.negotiation_id=n.id
join public.commercial_groups g on g.id=ncg.commercial_group_id
join public.financial_validations fv on fv.negotiation_id=n.id
group by n.reference_month,g.id,g.code,g.name;

REVOKE ALL ON TABLE public.v_trade_group_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_trade_group_summary TO authenticated;

commit;
