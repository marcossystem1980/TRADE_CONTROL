-- TRADE CONTROL V6 | consultas somente leitura para validar a migração.
-- Execute depois de 202611140001_trade_multi_links_renewal.sql.

-- 1) Toda negociação deve ter ao menos um grupo e uma classificação associados.
select
  (select count(*) from public.negotiations) as total_negociacoes,
  (select count(*) from public.negotiations n where not exists (
    select 1 from public.negotiation_commercial_groups x where x.negotiation_id=n.id
  )) as sem_grupo_associado,
  (select count(*) from public.negotiations n where not exists (
    select 1 from public.negotiation_classifications x where x.negotiation_id=n.id
  )) as sem_classificacao_associada;

-- 2) Conferir se o grupo e a classificação primários antigos aparecem nas novas relações.
select
  (select count(*) from public.negotiations n where not exists (
    select 1 from public.negotiation_commercial_groups x
    where x.negotiation_id=n.id and x.commercial_group_id=n.commercial_group_id
  )) as grupos_primarios_nao_migrados,
  (select count(*) from public.negotiations n where not exists (
    select 1 from public.negotiation_classifications x
    where x.negotiation_id=n.id and x.classification_id=n.classification_id
  )) as classificacoes_primarias_nao_migradas;

-- Quantidade total de vínculos depois da migração.
select
  (select count(*) from public.negotiations) as total_negociacoes,
  (select count(*) from public.negotiation_commercial_groups) as total_vinculos_grupo,
  (select count(*) from public.negotiation_classifications) as total_vinculos_classificacao;

-- 3) A view deve continuar apresentando uma linha por negociação.
select
  (select count(*) from public.negotiations) as linhas_negotiations,
  (select count(*) from public.v_trade_negotiations) as linhas_view_negociacoes,
  (select count(distinct id) from public.v_trade_negotiations) as ids_unicos_na_view;

-- 4) O valor total geral da tabela-base e da view deve coincidir.
select
  (select coalesce(sum(amount),0) from public.negotiations) as total_base,
  (select coalesce(sum(amount),0) from public.v_trade_negotiations) as total_view;

-- 5) Toda negociação deve continuar com exatamente uma validação financeira.
select n.id, n.code, count(fv.negotiation_id) as quantidade_validacoes
from public.negotiations n
left join public.financial_validations fv on fv.negotiation_id=n.id
group by n.id,n.code
having count(fv.negotiation_id) <> 1;

-- 6) Conferir vínculos múltiplos por negociação (somente as que têm mais de um).
select
  n.id,
  n.code,
  s.display_name as parceiro,
  (select count(*) from public.negotiation_commercial_groups g where g.negotiation_id=n.id) as quantidade_grupos,
  (select count(*) from public.negotiation_classifications c where c.negotiation_id=n.id) as quantidade_classificacoes,
  n.amount
from public.negotiations n
join public.suppliers s on s.id=n.supplier_id
where
  (select count(*) from public.negotiation_commercial_groups g where g.negotiation_id=n.id) > 1
  or
  (select count(*) from public.negotiation_classifications c where c.negotiation_id=n.id) > 1
order by n.created_at desc;

-- 7) Conferir as relações de renovação.
select
  child.id as nova_negociacao_id,
  child.code as novo_codigo,
  parent.id as origem_id,
  parent.code as codigo_origem,
  child.amount as novo_valor,
  parent.amount as valor_origem,
  child.negotiation_date as nova_data
from public.negotiations child
join public.negotiations parent on parent.id=child.renewed_from_negotiation_id
order by child.created_at desc;

-- 8) Conferir se a modalidade FARMARCAS corresponde ao cadastro de parceiro.
select n.id, n.code, n.modality, s.display_name
from public.negotiations n
join public.suppliers s on s.id=n.supplier_id
where (n.modality='farmarcas') <> (
  position('FARMARCAS' in regexp_replace(upper(s.display_name),'[^A-Z0-9]','','g')) > 0
  or position('FARMACAS' in regexp_replace(upper(s.display_name),'[^A-Z0-9]','','g')) > 0
);


-- 9) Modalidade histórica: NULL é permitido e deve permanecer NULL quando
-- não havia modalidade explícita nos metadados antigos.
select
  count(*) as total_negociacoes,
  count(*) filter (where modality = 'proprio') as modalidade_proprio,
  count(*) filter (where modality = 'farmarcas') as modalidade_farmarcas,
  count(*) filter (where modality is null) as modalidade_nao_informada,
  count(*) filter (where modality not in ('proprio','farmarcas') and modality is not null) as modalidade_invalida
from public.negotiations;

-- 10) A gravação comercial deve ocorrer pela RPC transacional, não por DML direto.
select
  has_table_privilege('authenticated','public.negotiations','SELECT') as auth_pode_consultar_negociacoes,
  has_table_privilege('authenticated','public.negotiations','INSERT') as auth_pode_inserir_diretamente,
  has_table_privilege('authenticated','public.negotiations','UPDATE') as auth_pode_editar_diretamente,
  has_table_privilege('authenticated','public.negotiations','DELETE') as auth_pode_excluir_diretamente,
  has_function_privilege(
    'authenticated',
    'public.trade_save_negotiation(uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid)',
    'EXECUTE'
  ) as auth_pode_executar_rpc;

-- 11) Somente negociações ainda pendentes permanecem editáveis pela RPC.
-- Conferir definição da função e regra no arquivo de migração; não executar
-- uma edição de teste contra dados reais para validar este bloqueio.
select pg_get_functiondef(
  'public.trade_save_negotiation(uuid,uuid,uuid,text,uuid[],uuid[],uuid,text,date,date,numeric,text,smallint,text,uuid)'::regprocedure
) as definicao_rpc_trade_save_negotiation;
