-- TRADE CONTROL | Verificação somente leitura da publicação Realtime das notificações.
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('negotiations', 'financial_validations')
order by tablename;
