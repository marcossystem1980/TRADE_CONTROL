-- TRADE CONTROL | Verificação somente leitura da Etapa 2 (ADM).

select
  to_regclass('public.trade_export_history') as tabela_historico,
  (select count(*) from public.trade_export_history) as exportacoes_registradas,
  (select count(*) from public.audit_log where entity_table='trade_export_history') as eventos_de_auditoria_das_exportacoes;

select policyname, cmd, roles
from pg_policies
where (schemaname='public' and tablename='trade_export_history')
   or (schemaname='storage' and tablename='objects' and policyname like 'trade_exports_%')
order by schemaname, tablename, policyname;

select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id='trade-exportacoes';

select tgname, tgenabled
from pg_trigger
where tgrelid='public.trade_export_history'::regclass
  and not tgisinternal;
