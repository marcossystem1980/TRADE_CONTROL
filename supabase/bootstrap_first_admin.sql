-- Executar somente depois de criar/convidar a conta do primeiro administrador em Supabase Auth.
-- Substitua o UUID pelo ID real do usuário em Authentication > Users.
-- Não compartilhe chaves service_role e não coloque credenciais neste arquivo.

insert into public.profiles (id, full_name, role, is_active)
select id, coalesce(nullif(raw_user_meta_data ->> 'full_name',''), 'Administrador Trade'), 'trade_admin', true
from auth.users
where id = '43b9bc99-8bd5-4bff-b490-2f877f559d81'::uuid
on conflict (id) do update
set role = 'trade_admin',
    is_active = true,
    updated_at = now();

-- Confira que o perfil foi criado/atualizado.
-- select id, full_name, role, is_active from public.profiles where id = 'UUID-DO-USUARIO';
