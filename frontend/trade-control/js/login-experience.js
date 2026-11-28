/* TRADE CONTROL — experiência visual de entrada.
   A autenticação e a autorização continuam exclusivamente no Supabase/auth.js. */
(() => {
  'use strict';
  const ENTRY_FLAG = 'tradeControl.entryTransition.v1';
  const byId = id => document.getElementById(id);
  const overlay = byId('loginTransition');
  const status = byId('transitionStatus');
  const role = byId('transitionRole');
  const progress = byId('transitionProgress');
  const progressBar = byId('transitionProgressBar');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = false;

  function updateStep(step, message, value) {
    if (status) status.textContent = message;
    if (progressBar) progressBar.style.width = `${value}%`;
    progress?.setAttribute('aria-valuenow', String(value));
    document.querySelectorAll('.transition-step').forEach(item => {
      const current = Number(item.dataset.step);
      item.classList.toggle('is-current', current === step);
      item.classList.toggle('is-complete', current < step);
    });
  }

  function saveEntry(profile) {
    try {
      sessionStorage.setItem(ENTRY_FLAG, JSON.stringify({
        role: profile?.role || '',
        createdAt: Date.now()
      }));
    } catch (error) {
      // A entrada normal continua funcionando mesmo sem sessionStorage.
    }
  }

  function play(profile) {
    if (!overlay || running) return Promise.resolve();
    running = true;
    const roleLabels = {
      trade_admin: 'AMBIENTE ADMINISTRATIVO',
      finance: 'AMBIENTE FINANCEIRO',
      director: 'AMBIENTE DA DIRETORIA'
    };
    if (role) role.textContent = roleLabels[profile?.role] || 'AMBIENTE CORPORATIVO';
    overlay.classList.add('is-visible');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('login-is-transitioning');
    updateStep(1, 'Acesso autenticado com sucesso', 25);

    return new Promise(resolve => {
      const finish = () => {
        updateStep(3, 'Abrindo seu painel de trabalho', 100);
        saveEntry(profile);
        resolve();
      };
      if (reducedMotion) {
        updateStep(2, 'Permissões confirmadas', 68);
        window.setTimeout(finish, 70);
        return;
      }
      window.setTimeout(() => updateStep(2, 'Permissões confirmadas para seu perfil', 68), 370);
      window.setTimeout(finish, 930);
    });
  }

  window.TradeLoginExperience = Object.freeze({ play });
})();
