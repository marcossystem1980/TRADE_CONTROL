-- TRADE CONTROL V6.3.1 | Vínculo opcional entre negociações FARMARCAS e lojas específicas.
-- Migração aditiva: preserva negociações, lojas, grupos, classificações e validações financeiras existentes.
-- Pré-requisito: 202611240001_trade_commercial_stores.sql e 202611140001_trade_multi_links_renewal.sql.

DO $$
BEGIN
  IF to_regclass('public.commercial_stores') IS NULL THEN
    RAISE EXCEPTION 'A tabela public.commercial_stores não existe. Aplique primeiro a migração 202611240001_trade_commercial_stores.sql.';
  END IF;
  IF to_regclass('public.negotiation_commercial_groups') IS NULL THEN
    RAISE EXCEPTION 'A estrutura de múltiplos grupos não existe. Aplique primeiro a migração 202611140001_trade_multi_links_renewal.sql.';
  END IF;
  IF to_regprocedure('public.trade_save_negotiation(uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'A função original trade_save_negotiation não foi encontrada. Atualize a estrutura V6 antes desta migração.';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.negotiation_commercial_stores (
  negotiation_id uuid NOT NULL REFERENCES public.negotiations(id) ON DELETE RESTRICT,
  commercial_store_id uuid NOT NULL REFERENCES public.commercial_stores(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (negotiation_id, commercial_store_id)
);

CREATE INDEX IF NOT EXISTS negotiation_commercial_stores_store_idx
  ON public.negotiation_commercial_stores (commercial_store_id, negotiation_id);

ALTER TABLE public.negotiation_commercial_stores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.negotiation_commercial_stores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.negotiation_commercial_stores TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='negotiation_commercial_stores'
      AND policyname='negotiation_commercial_stores_read_roles'
  ) THEN
    CREATE POLICY negotiation_commercial_stores_read_roles
      ON public.negotiation_commercial_stores
      FOR SELECT TO authenticated
      USING (public.has_any_role(ARRAY['trade_admin','finance','director']::public.app_role[]));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname='trg_negotiation_commercial_stores_audit'
      AND tgrelid='public.negotiation_commercial_stores'::regclass
  ) THEN
    CREATE TRIGGER trg_negotiation_commercial_stores_audit
      AFTER INSERT OR UPDATE OR DELETE ON public.negotiation_commercial_stores
      FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();
  END IF;
END;
$$;

COMMENT ON TABLE public.negotiation_commercial_stores IS
  'Lojas específicas opcionais vinculadas a negociações TRADE FARMARCAS. A ausência de linhas significa que não foram indicadas lojas específicas.';

-- Nova RPC com parâmetro adicional para lojas. A função anterior permanece intacta.
-- A operação chama a RPC original e grava os vínculos de lojas na mesma transação.
CREATE OR REPLACE FUNCTION public.trade_save_negotiation_with_stores(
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
  p_renewed_from_negotiation_id uuid,
  p_store_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_negotiation_id uuid;
  v_store_ids uuid[] := ARRAY[]::uuid[];
  v_valid_store_count integer := 0;
BEGIN
  IF NOT public.has_any_role(ARRAY['trade_admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Somente o Administrador Trade pode vincular lojas a negociações.' USING ERRCODE='42501';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT picked.store_id ORDER BY picked.store_id), ARRAY[]::uuid[])
    INTO v_store_ids
    FROM unnest(COALESCE(p_store_ids, ARRAY[]::uuid[])) AS picked(store_id)
   WHERE picked.store_id IS NOT NULL;

  IF cardinality(v_store_ids) > 0 THEN
    IF p_modality IS DISTINCT FROM 'farmarcas' THEN
      RAISE EXCEPTION 'Lojas específicas só podem ser vinculadas a negociações TRADE FARMARCAS.' USING ERRCODE='22023';
    END IF;

    SELECT count(*) INTO v_valid_store_count
      FROM public.commercial_stores s
     WHERE s.id = ANY(v_store_ids)
       AND s.commercial_group_id = ANY(COALESCE(p_group_ids, ARRAY[]::uuid[]))
       AND (
         s.is_active
         OR (
           p_negotiation_id IS NOT NULL
           AND EXISTS (
             SELECT 1 FROM public.negotiation_commercial_stores current_link
              WHERE current_link.negotiation_id = p_negotiation_id
                AND current_link.commercial_store_id = s.id
           )
         )
       );

    IF v_valid_store_count <> cardinality(v_store_ids) THEN
      RAISE EXCEPTION 'Uma ou mais lojas estão inativas, não existem ou não pertencem aos grupos selecionados.' USING ERRCODE='23503';
    END IF;
  END IF;

  -- A RPC anterior continua responsável pelas regras comerciais, validação de modalidade,
  -- imutabilidade após conferência, gravação e auditoria dos dados principais.
  v_negotiation_id := public.trade_save_negotiation(
    p_negotiation_id,
    p_supplier_id,
    p_brand_id,
    p_brand_name_snapshot,
    p_group_ids,
    p_classification_ids,
    p_action_type_id,
    p_description,
    p_negotiation_date,
    p_reference_month,
    p_amount,
    p_modality,
    p_period_months,
    p_details,
    p_renewed_from_negotiation_id
  );

  -- Mantém somente os vínculos atuais. Array vazio remove vínculos anteriores,
  -- permitindo editar uma negociação e retirar suas lojas específicas.
  DELETE FROM public.negotiation_commercial_stores link
   WHERE link.negotiation_id = v_negotiation_id
     AND NOT (link.commercial_store_id = ANY(v_store_ids));

  INSERT INTO public.negotiation_commercial_stores (negotiation_id, commercial_store_id)
  SELECT v_negotiation_id, selected.store_id
    FROM unnest(v_store_ids) AS selected(store_id)
  ON CONFLICT (negotiation_id, commercial_store_id) DO NOTHING;

  RETURN v_negotiation_id;
END;
$$;

REVOKE ALL ON FUNCTION public.trade_save_negotiation_with_stores(
  uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid,uuid[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trade_save_negotiation_with_stores(
  uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid,uuid[]
) TO authenticated;

COMMENT ON FUNCTION public.trade_save_negotiation_with_stores(
  uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid,uuid[]
) IS 'Salva uma negociação usando as regras originais e associa opcionalmente lojas específicas somente à modalidade FARMARCAS.';
