-- Consultas de validação pós-implantação. Executar no SQL Editor do Supabase.

-- 1) Tabelas principais existentes.
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'profiles','suppliers','supplier_pix_identifications','brands','commercial_groups',
    'classifications','action_types','negotiations','financial_validations',
    'finance_validation_events','validation_attachments','unidentified_pix_occurrences',
    'legacy_import_batches','legacy_import_rows','legacy_record_interpretations','audit_log'
  )
order by table_name;

-- 2) Cadastros oficiais (esperado: 3 grupos, 13 classificações e 8 ações).
select 'grupos' as cadastro, count(*) as quantidade from public.commercial_groups
union all select 'classificações', count(*) from public.classifications
union all select 'tipos de ação', count(*) from public.action_types;

-- 3) Confirme que as tabelas de domínio têm RLS habilitado.
select c.relname as tabela, c.relrowsecurity as rls_habilitado
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'profiles','suppliers','supplier_pix_identifications','brands','commercial_groups',
    'classifications','action_types','negotiations','financial_validations',
    'finance_validation_events','validation_attachments','unidentified_pix_occurrences',
    'legacy_import_batches','legacy_import_rows','legacy_record_interpretations','audit_log'
  )
order by c.relname;

-- 4) Depois do CSV: esperado 1.406 linhas no lote abaixo.
select count(*) as linhas_importadas
from public.legacy_import_rows
where batch_id = 'd2f18b6a-1f45-4f7c-9055-202611100001';

-- 5) Conferência por aba; os nomes aparecem exatamente como na planilha.
select source_sheet, count(*) as linhas
from public.legacy_import_rows
where batch_id = 'd2f18b6a-1f45-4f7c-9055-202611100001'
group by source_sheet
order by source_sheet;

-- 6) Após criar negociações de teste, cada uma deve ter exatamente uma validação inicial pendente.
select n.code, count(v.negotiation_id) as validacoes, min(v.result::text) as situacao
from public.negotiations n
left join public.financial_validations v on v.negotiation_id = n.id
group by n.id, n.code
having count(v.negotiation_id) <> 1 or min(v.result::text) <> 'pending';

-- 7) Resumo atual por competência.
select * from public.v_trade_monthly_summary order by reference_month desc;
