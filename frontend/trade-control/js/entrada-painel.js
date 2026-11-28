/* A camada usa pseudo-elementos do documento para permanecer durante a montagem do shell em core.js. */
(() => {
  'use strict';
  const KEY = 'tradeControl.entryTransition.v1';
  const labels = {
    trade_admin: 'AMBIENTE ADMINISTRATIVO',
    finance: 'AMBIENTE FINANCEIRO',
    director: 'AMBIENTE DA DIRETORIA'
  };
  let entry = null;
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) {
      entry = JSON.parse(raw);
      sessionStorage.removeItem(KEY);
    }
  } catch (error) { entry = null; }

  if (!entry || !labels[entry.role]) return;
  const root = document.documentElement;
  root.dataset.tradeEntryLabel = labels[entry.role];
  root.classList.add('trade-entry-pending');

  let completed = false;
  function finish() {
    if (completed) return;
    completed = true;
    root.classList.add('trade-entry-opening');
    window.setTimeout(() => {
      root.classList.remove('trade-entry-pending', 'trade-entry-opening');
      delete root.dataset.tradeEntryLabel;
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 30 : 450);
  }

  const safetyTimer = window.setTimeout(finish, 6500);
  window.TradePanelEntry = Object.freeze({
    finish() {
      window.clearTimeout(safetyTimer);
      finish();
    }
  });
})();
