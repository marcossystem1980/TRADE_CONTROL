/* TRADE CONTROL — finalização da redefinição de senha. */
(() => {
  'use strict';
  const supabase = window.tradeSupabase;
  const form = document.querySelector('#newPasswordForm');
  const feedback = document.querySelector('#passwordFeedback');
  const button = document.querySelector('#savePassword');
  const password = document.querySelector('#newPassword');
  const confirm = document.querySelector('#confirmPassword');

  function message(text, type = 'error') {
    feedback.textContent = text;
    feedback.className = `auth-feedback is-${type}`;
    feedback.hidden = !text;
  }

  async function checkRecoverySession() {
    if (!supabase) return message('Não foi possível carregar a conexão segura. Atualize a página.', 'error');
    const { data, error } = await supabase.auth.getSession();
    if (error || !data?.session) {
      message('O link de redefinição é inválido ou expirou. Volte ao login e solicite um novo link.', 'warning');
      form.querySelectorAll('input,button[type="submit"]').forEach((el) => el.disabled = true);
      return;
    }
    form.hidden = false;
  }

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    message('');
    if (password.value.length < 8) return message('A senha precisa ter pelo menos 8 caracteres.');
    if (password.value !== confirm.value) return message('A confirmação da senha não confere.');

    button.disabled = true;
    button.textContent = 'Salvando…';
    try {
      const { error } = await supabase.auth.updateUser({ password: password.value });
      if (error) throw error;
      message('Senha atualizada com sucesso. Você será direcionado ao login.', 'success');
      await supabase.auth.signOut();
      window.setTimeout(() => window.location.replace('login.html?reason=password_updated'), 1200);
    } catch (error) {
      console.error('Erro ao atualizar a senha:', error);
      message(error?.message || 'Não foi possível atualizar sua senha. Solicite um novo link.');
      button.disabled = false;
      button.textContent = 'Salvar nova senha';
    }
  });

  checkRecoverySession();
})();
