-- TRADE CONTROL | Atualização em tempo real das notificações.
-- Inclui somente negociações e validações financeiras na publicação Realtime.
-- RLS continua responsável por restringir os eventos aos perfis autorizados.

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    execute 'create publication supabase_realtime';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'negotiations'
  ) then
    execute 'alter publication supabase_realtime add table public.negotiations';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'financial_validations'
  ) then
    execute 'alter publication supabase_realtime add table public.financial_validations';
  end if;
end;
$$;
