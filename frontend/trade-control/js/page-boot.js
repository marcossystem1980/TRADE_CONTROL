/* Protege as páginas privadas e só carrega os módulos após validar Auth + profiles.role. */
(async () => {
  'use strict';
  const supabase = window.tradeSupabase;
  const page = document.body.dataset.tradePage;
  const settings = {
    admin: { role: 'trade_admin', label: 'Administrador Trade', script: 'admin.js', route: 'admin.html' },
    financeiro: { role: 'finance', label: 'Financeiro', script: 'financeiro.js', route: 'financeiro.html' },
    diretoria: { role: 'director', label: 'Diretoria', script: 'diretoria.js', route: 'diretoria.html' }
  };
  const current = settings[page];
  const root = document.body;

  function showBlocked(title, message, allowLogin = true) {
    window.TradePanelEntry?.finish();
    root.innerHTML = `
      <main class="access-state">
        <section class="access-state-card">
          <div class="access-state-mark">TC</div>
          <p class="access-state-kicker">TRADE CONTROL · SEGURANÇA</p>
          <h1>${title}</h1>
          <p>${message}</p>
          ${allowLogin ? '<a class="access-state-button" href="login.html">Voltar ao login</a>' : ''}
        </section>
      </main>`;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Não foi possível carregar ${src}`));
      document.body.appendChild(script);
    });
  }

  if (!current) {
    showBlocked('Página não reconhecida', 'Não foi possível identificar o ambiente solicitado.');
    return;
  }
  if (!supabase) {
    showBlocked('Conexão indisponível', 'A biblioteca do Supabase não foi carregada. Atualize a página e tente novamente.');
    return;
  }

  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData?.session) {
      window.location.replace(`login.html?reason=session_required&next=${encodeURIComponent(current.route)}`);
      return;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      await supabase.auth.signOut();
      window.location.replace('login.html?reason=session_expired');
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, username, role, is_active, avatar_path')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    if (!profile || profile.is_active !== true || !['trade_admin', 'finance', 'director'].includes(profile.role)) {
      await supabase.auth.signOut();
      window.location.replace('login.html?reason=access_pending');
      return;
    }

    if (profile.role !== current.role) {
      const destination = settings[Object.keys(settings).find(key => settings[key].role === profile.role)];
      if (destination) {
        window.location.replace(destination.route);
        return;
      }
      await supabase.auth.signOut();
      window.location.replace('login.html?reason=access_pending');
      return;
    }

    window.tradeCurrentUser = userData.user;
    window.tradeCurrentProfile = profile;
    if (current.role === 'director') {
      // Impede qualquer apresentação de dados demonstrativos enquanto a consulta real carrega.
      window.tradeDirectorDataMode = 'supabase';
      window.tradeNegotiationsStatus = 'loading';
    }

    await loadScript('js/core.js');
    await loadScript(`js/${current.script}`);

    // Os módulos administrativos de catálogo e negociação usam dados reais do Supabase.
    if (current.role === 'trade_admin') {
      await loadScript('js/admin-catalogs.js');
      await window.TradeAdminCatalogs.init();
      await loadScript('js/admin-negotiations.js');
      await window.TradeAdminNegotiations.init();
      // Histórico geral e exportações reais do ADM são carregados somente no perfil Trade Admin.
      await loadScript('js/admin-operations.js');
      await window.TradeAdminOperations.init();
    }

    // Diretoria: reutiliza leitura/normalização do ADM com catálogos mínimos e interface somente leitura.
    if (current.role === 'director') {
      try {
        await loadScript('js/admin-catalogs.js');
        await window.TradeAdminCatalogs.initReadOnly();
        await loadScript('js/admin-negotiations.js');
        await window.TradeAdminNegotiations.initReadOnly();
      } catch (dataError) {
        window.tradeNegotiationsStatus = 'error';
        console.error('TRADE CONTROL: a Diretoria não conseguiu carregar os dados reais.', dataError);
        App.go();
      }
    }

    const fullName = profile.full_name || userData.user.email || 'Usuário';
    const profileName = document.querySelector('#topName');
    if (profileName) profileName.textContent = fullName;
    const roleLabel = document.querySelector('.role');
    if (roleLabel) roleLabel.textContent = current.label;

    const sideFoot = document.querySelector('.side-foot');
    if (sideFoot) {
      const session = document.createElement('div');
      session.className = 'auth-session-control';
      session.innerHTML = `<span title="${String(userData.user.email || '').replace(/[&<>"']/g, '')}">${current.label}</span><button type="button" id="tradeSignOut">Sair da conta</button>`;
      sideFoot.appendChild(session);
      document.querySelector('#tradeSignOut')?.addEventListener('click', async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        button.textContent = 'Saindo…';
        const { error } = await supabase.auth.signOut();
        if (error) {
          button.disabled = false;
          button.textContent = 'Sair da conta';
          console.error('Erro ao sair:', error);
          return;
        }
        window.location.replace('login.html');
      });
    }
    window.TradePanelEntry?.finish();
  } catch (error) {
    console.error('Falha ao validar o acesso:', error);
    showBlocked('Não foi possível validar seu acesso', 'O sistema não conseguiu consultar seu perfil no banco. Verifique sua conexão e tente novamente.');
  }
})();
