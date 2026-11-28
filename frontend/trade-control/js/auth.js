/* TRADE CONTROL — autenticação, recuperação de senha e roteamento por perfil. */
(() => {
  'use strict';

  const supabase = window.tradeSupabase;
  const $ = (selector) => document.querySelector(selector);
  const form = $('#loginForm');
  const emailInput = $('#email');
  const passwordInput = $('#password');
  const submitButton = $('#loginSubmit');
  const feedback = $('#authFeedback');
  const showPasswordButton = $('#togglePassword');
  const forgotButton = $('#forgotPassword');
  const recoveryButton = $('#recoverySubmit');
  const recoveryPanel = $('#recoveryPanel');

  const ROLE_ROUTE = {
    trade_admin: 'admin.html',
    finance: 'financeiro.html',
    director: 'diretoria.html'
  };
  const ROLE_LABEL = {
    trade_admin: 'Administrador Trade',
    finance: 'Financeiro',
    director: 'Diretoria'
  };

  function setFeedback(message, type = 'error') {
    if (!feedback) return;
    feedback.textContent = message;
    feedback.className = `auth-feedback is-${type}`;
    feedback.hidden = !message;
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    button.disabled = busy;
    button.classList.toggle('is-loading', busy);
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    if (busy) {
      const labelNode = button.querySelector('.login-submit-label');
      if (labelNode) labelNode.textContent = label === 'Enviar link' ? 'Enviando link…' : 'Validando acesso…';
      else button.textContent = label === 'Enviar link' ? 'Enviando…' : 'Aguarde…';
    } else {
      button.innerHTML = button.dataset.originalHtml;
    }
  }

  async function navigateAuthorized(profile, route) {
    if (window.TradeLoginExperience?.play) {
      try {
        await window.TradeLoginExperience.play(profile);
      } catch (error) {
        console.warn('A transição visual não pôde ser concluída; seguindo para o ambiente autorizado.', error);
      }
    }
    window.location.replace(route);
  }

  function safeNextRoute(profile) {
    return ROLE_ROUTE[profile?.role] || null;
  }

  async function readOwnProfile(userId) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, username, role, is_active, avatar_path')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async function routeIfAuthenticated() {
    if (!supabase) return;
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session) return;

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      await supabase.auth.signOut();
      return;
    }

    try {
      const profile = await readOwnProfile(userData.user.id);
      if (!profile || profile.is_active !== true || !safeNextRoute(profile)) {
        await supabase.auth.signOut();
        setFeedback('Sua conta foi identificada, mas ainda não possui um perfil ativo. Solicite a liberação ao Administrador Trade.', 'warning');
        return;
      }
      await navigateAuthorized(profile, safeNextRoute(profile));
    } catch (error) {
      console.error('Falha ao consultar perfil:', error);
      setFeedback('Não foi possível confirmar suas permissões. Tente novamente; se o problema persistir, avise o administrador.', 'error');
    }
  }

  function friendlyAuthError(error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
    if (message.includes('email not confirmed')) return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.';
    if (message.includes('too many requests')) return 'Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.';
    if (message.includes('failed to fetch') || message.includes('network')) return 'Não foi possível alcançar o Supabase. Confira sua conexão com a internet.';
    return error?.message || 'Não foi possível entrar. Confira os dados e tente novamente.';
  }

  if (!supabase) {
    setFeedback('A conexão com o Supabase não foi inicializada. Atualize a página e confira a biblioteca de conexão.', 'error');
    return;
  }

  const reasonMessages = {
    session_required: ['Entre com seu e-mail e senha para acessar o ambiente.', 'warning'],
    session_expired: ['Sua sessão expirou. Entre novamente.', 'warning'],
    access_pending: ['Sua conta ainda não possui um perfil ativo. Solicite a liberação ao Administrador Trade.', 'warning'],
    password_updated: ['Senha atualizada. Entre usando sua nova senha.', 'success']
  };
  const reason = new URLSearchParams(window.location.search).get('reason');
  if (reasonMessages[reason]) setFeedback(...reasonMessages[reason]);

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    setFeedback('');
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    if (!email || !password) {
      setFeedback('Informe seu e-mail e sua senha.');
      return;
    }

    setBusy(submitButton, true, 'Entrar');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!data?.user) throw new Error('A autenticação não retornou um usuário válido.');

      const profile = await readOwnProfile(data.user.id);
      const route = safeNextRoute(profile);
      if (!profile || profile.is_active !== true || !route) {
        await supabase.auth.signOut();
        setFeedback('Seu usuário existe, mas ainda não possui acesso ativo. Solicite ao Administrador Trade a liberação do perfil.', 'warning');
        return;
      }
      setFeedback(`Acesso autorizado: ${ROLE_LABEL[profile.role]}. Preparando seu ambiente…`, 'success');
      await navigateAuthorized(profile, route);
    } catch (error) {
      console.error('Erro no login:', error);
      setFeedback(friendlyAuthError(error));
    } finally {
      setBusy(submitButton, false, 'Entrar');
    }
  });

  showPasswordButton?.addEventListener('click', () => {
    const reveal = passwordInput.type === 'password';
    passwordInput.type = reveal ? 'text' : 'password';
    showPasswordButton.textContent = reveal ? 'Ocultar' : 'Mostrar';
    showPasswordButton.setAttribute('aria-pressed', String(reveal));
    passwordInput.focus();
  });

  forgotButton?.addEventListener('click', () => {
    recoveryPanel.hidden = !recoveryPanel.hidden;
    if (!recoveryPanel.hidden) {
      $('#recoveryEmail').value = emailInput.value.trim();
      $('#recoveryEmail').focus();
    }
  });

  $('#forgotPasswordBack')?.addEventListener('click', () => {
    recoveryPanel.hidden = true;
    forgotButton?.focus();
  });

  recoveryButton?.addEventListener('click', async () => {
    const email = $('#recoveryEmail')?.value.trim().toLowerCase();
    if (!email) {
      setFeedback('Informe o e-mail cadastrado para receber o link de redefinição.');
      return;
    }
    setBusy(recoveryButton, true, 'Enviar link');
    try {
      const redirectTo = new URL('nova-senha.html', window.location.href).href;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      setFeedback('Se o endereço estiver cadastrado, enviaremos um link para redefinir a senha. Confira também o spam.', 'success');
      recoveryPanel.hidden = true;
    } catch (error) {
      console.error('Erro ao solicitar redefinição:', error);
      setFeedback(friendlyAuthError(error));
    } finally {
      setBusy(recoveryButton, false, 'Enviar link');
    }
  });

  routeIfAuthenticated();
})();
