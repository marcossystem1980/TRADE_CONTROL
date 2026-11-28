-- ============================================
-- TRADE CONTROL
-- STORAGE - ARQUIVO HISTÓRICO
-- Acesso exclusivo ao Administrador Trade
-- ============================================

-- Permissão para consultar arquivos históricos
drop policy if exists trade_historical_archive_read_admin
on storage.objects;

create policy trade_historical_archive_read_admin
on storage.objects
for select
to authenticated
using (
    bucket_id = 'trade-arquivo-historico'
    and public.has_any_role(
        array['trade_admin']::public.app_role[]
    )
    and (storage.foldername(name))[1] = 'lotes'
);

-- Permissão para enviar novos arquivos históricos
drop policy if exists trade_historical_archive_insert_admin
on storage.objects;

create policy trade_historical_archive_insert_admin
on storage.objects
for insert
to authenticated
with check (
    bucket_id = 'trade-arquivo-historico'
    and public.has_any_role(
        array['trade_admin']::public.app_role[]
    )
    and (storage.foldername(name))[1] = 'lotes'
);

-- Não criar permissões de UPDATE ou DELETE.
-- Os arquivos históricos serão preservados.