-- TRADE CONTROL | Verificação somente leitura do cadastro de Lojas
select
  to_regclass('public.commercial_stores') as tabela,
  (select relrowsecurity from pg_class where oid = to_regclass('public.commercial_stores')) as rls_habilitado,
  (select count(*) from pg_policies where schemaname='public' and tablename='commercial_stores') as quantidade_policies,
  (select count(*) from pg_indexes where schemaname='public' and tablename='commercial_stores' and indexname='commercial_stores_nickname_unique_idx') as indice_apelido_unico,
  (select count(*) from pg_trigger where tgrelid=to_regclass('public.commercial_stores') and not tgisinternal) as triggers_aplicados;

select code, name, is_active
from public.commercial_groups
where code in ('CELLA','FENIX','ZTT')
order by display_order;
