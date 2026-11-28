import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
};

type ManagedRole = 'finance' | 'director';

function json(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

function normalizeEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

async function findAuthUserByEmail(admin: ReturnType<typeof createClient>, email: string) {
  // O Auth Admin API não disponibiliza busca direta por e-mail; percorremos páginas
  // pequenas e encerramos assim que encontramos o endereço exato.
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 500 });
    if (error) throw error;
    const found = data.users.find((item) => normalizeEmail(item.email) === email);
    if (found) return found;
    if (data.users.length < 500) break;
  }
  return null;
}

async function loadAccess(admin: ReturnType<typeof createClient>, role: ManagedRole) {
  const { data: profiles, error } = await admin
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('role', role);
  if (error) throw error;
  if ((profiles ?? []).length > 1) {
    throw new Error(`Há mais de uma conta com o perfil ${role === 'finance' ? 'Financeiro' : 'Diretoria'}. A tela atual gerencia uma conta por área; revise os perfis antes de continuar.`);
  }
  if (!profiles?.length) return null;

  const profile = profiles[0];
  const { data, error: authError } = await admin.auth.admin.getUserById(profile.id);
  if (authError) throw authError;
  return {
    userId: profile.id,
    email: data.user.email ?? '',
    fullName: profile.full_name ?? '',
    active: profile.is_active === true,
  };
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json(405, { error: 'Método não permitido.' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: 'As variáveis de ambiente do Supabase não estão configuradas na função.' });
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json(401, { error: 'Sessão autenticada obrigatória.' });

  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: callerData, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !callerData.user) return json(401, { error: 'Sessão inválida ou expirada. Entre novamente.' });

    const { data: callerProfile, error: profileError } = await admin
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', callerData.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (callerProfile?.role !== 'trade_admin' || callerProfile?.is_active !== true) {
      return json(403, { error: 'Somente um Administrador Trade ativo pode gerenciar acessos.' });
    }

    const body = await request.json().catch(() => ({}));
    if (body.action === 'list') {
      const [finance, director] = await Promise.all([
        loadAccess(admin, 'finance'),
        loadAccess(admin, 'director'),
      ]);
      return json(200, { accesses: { finance, director } });
    }

    if (body.action !== 'save') return json(400, { error: 'Ação não reconhecida.' });

    const role = body.role as ManagedRole;
    if (role !== 'finance' && role !== 'director') return json(400, { error: 'Perfil de acesso inválido.' });
    const email = normalizeEmail(body.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'Informe um endereço de e-mail válido.' });
    if (typeof body.active !== 'boolean') return json(400, { error: 'Informe se o acesso ficará ativo ou bloqueado.' });

    const password = typeof body.password === 'string' ? body.password : '';
    if (password && password.length < 8) return json(400, { error: 'A senha deve ter pelo menos 8 caracteres.' });

    let targetUser: any = null;
    let targetProfile: any = null;
    let created = false;

    if (typeof body.userId === 'string' && body.userId) {
      if (body.userId === callerData.user.id) return json(400, { error: 'O Administrador Trade não pode alterar a própria conta por este painel.' });
      const { data: profile, error } = await admin
        .from('profiles')
        .select('id, full_name, role, is_active')
        .eq('id', body.userId)
        .maybeSingle();
      if (error) throw error;
      if (!profile) return json(404, { error: 'A conta selecionada não foi encontrada. Atualize a tela e tente novamente.' });
      if (profile.role !== role && profile.role !== 'pending') {
        return json(409, { error: 'A conta selecionada pertence a outro perfil e não pode ser alterada nesta área.' });
      }
      targetProfile = profile;
      const { data, error: authError } = await admin.auth.admin.getUserById(profile.id);
      if (authError) throw authError;
      targetUser = data.user;
    } else {
      targetUser = await findAuthUserByEmail(admin, email);
      if (targetUser) {
        if (targetUser.id === callerData.user.id) return json(400, { error: 'O Administrador Trade não pode atribuir Financeiro ou Diretoria à própria conta.' });
        const { data: profile, error } = await admin
          .from('profiles')
          .select('id, full_name, role, is_active')
          .eq('id', targetUser.id)
          .maybeSingle();
        if (error) throw error;
        if (profile && profile.role !== role && profile.role !== 'pending') {
          return json(409, { error: 'Este e-mail já pertence a uma conta com outro perfil.' });
        }
        targetProfile = profile;
      }
    }

    if (!targetUser) {
      if (!password) return json(400, { error: 'Para criar uma nova conta, informe uma senha com pelo menos 8 caracteres.' });
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: email.split('@')[0] },
      });
      if (error) throw error;
      targetUser = data.user;
      created = true;
      const { data: profile, error: profileCreateError } = await admin
        .from('profiles')
        .select('id, full_name, role, is_active')
        .eq('id', targetUser.id)
        .maybeSingle();
      if (profileCreateError) throw profileCreateError;
      targetProfile = profile;
    } else {
      const authChanges: { email?: string; email_confirm?: boolean; password?: string } = {};
      if (normalizeEmail(targetUser.email) !== email) {
        authChanges.email = email;
        // A troca de e-mail é uma ação administrativa explícita e confirmada pelo ADM.
        authChanges.email_confirm = true;
      }
      if (password) authChanges.password = password;
      if (Object.keys(authChanges).length) {
        const { data, error } = await admin.auth.admin.updateUserById(targetUser.id, authChanges);
        if (error) throw error;
        targetUser = data.user;
      }
    }

    if (!targetProfile) {
      // Mantém a conta pendente até a função SQL já existente autorizar o perfil.
      // O trigger de Auth normalmente cria esta linha; o upsert é uma proteção adicional.
      const { error } = await admin.from('profiles').upsert({
        id: targetUser.id,
        full_name: targetUser.user_metadata?.full_name || email.split('@')[0],
        role: 'pending',
        is_active: false,
      }, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
    }

    // Reutiliza a RPC já protegida no banco; ela própria exige trade_admin ativo.
    const { error: accessError } = await callerClient.rpc('admin_set_profile_access', {
      p_user_id: targetUser.id,
      p_role: role,
      p_is_active: body.active,
    });
    if (accessError) throw accessError;

    const { data: finalProfile, error: finalProfileError } = await admin
      .from('profiles')
      .select('id, full_name, role, is_active')
      .eq('id', targetUser.id)
      .single();
    if (finalProfileError) throw finalProfileError;

    return json(200, {
      userId: targetUser.id,
      email: targetUser.email ?? email,
      fullName: finalProfile.full_name ?? '',
      active: finalProfile.is_active === true,
      role,
      created,
    });
  } catch (error) {
    console.error('trade-admin-access:', error);
    return json(400, { error: error instanceof Error ? error.message : 'Não foi possível concluir o gerenciamento do acesso.' });
  }
});
