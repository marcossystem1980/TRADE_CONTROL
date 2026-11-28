-- TRADE CONTROL V6.3.1 | Verificação somente leitura dos vínculos de lojas.

-- 1) Verificar existência da tabela e quantidade de vínculos.
SELECT
  to_regclass('public.negotiation_commercial_stores') AS tabela_vinculos,
  (SELECT count(*) FROM public.negotiation_commercial_stores) AS total_vinculos;

-- 2) Nenhum vínculo deve apontar para negociação ou loja inexistente.
SELECT link.negotiation_id, link.commercial_store_id
FROM public.negotiation_commercial_stores link
LEFT JOIN public.negotiations n ON n.id = link.negotiation_id
LEFT JOIN public.commercial_stores s ON s.id = link.commercial_store_id
WHERE n.id IS NULL OR s.id IS NULL;

-- 3) Lojas só podem estar associadas a negociações FARMARCAS.
SELECT n.id, n.code, n.modality, s.nickname
FROM public.negotiation_commercial_stores link
JOIN public.negotiations n ON n.id = link.negotiation_id
JOIN public.commercial_stores s ON s.id = link.commercial_store_id
WHERE n.modality IS DISTINCT FROM 'farmarcas';

-- 4) O grupo da loja precisa constar entre os grupos vinculados à negociação.
SELECT n.id, n.code, s.nickname, cg.name AS grupo_da_loja
FROM public.negotiation_commercial_stores link
JOIN public.negotiations n ON n.id = link.negotiation_id
JOIN public.commercial_stores s ON s.id = link.commercial_store_id
JOIN public.commercial_groups cg ON cg.id = s.commercial_group_id
WHERE NOT EXISTS (
  SELECT 1 FROM public.negotiation_commercial_groups ng
  WHERE ng.negotiation_id = n.id
    AND ng.commercial_group_id = s.commercial_group_id
);

-- 5) Conferir as permissões de leitura e a função de gravação.
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname='public' AND tablename='negotiation_commercial_stores';

SELECT to_regprocedure(
  'public.trade_save_negotiation_with_stores(uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid,uuid[])'
) AS rpc_com_lojas;
