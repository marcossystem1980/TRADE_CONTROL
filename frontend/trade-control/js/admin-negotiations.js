/* TRADE CONTROL — Integração real das negociações do Administrador Trade.
   Preserva o HTML/CSS e reaproveita os componentes visuais já existentes.
   A competência (reference_month) continua mensal; negotiation_date guarda a data completa. */
(() => {
  'use strict';

  const db = window.tradeSupabase;
  const catalogApi = window.TradeAdminCatalogs;
  const state = { rows: [], loaded: false, loading: false, error: null, sort: null };
  const currentUserId = () => window.tradeCurrentUser?.id;
  const text = value => String(value ?? '').trim();
  const localDateValue = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  let lastProgressMonth = localDateValue().slice(0, 7);
  const monthStart = value => value ? `${value}-01` : '';
  const formatMoney = value => BRL(Number(value || 0));
  const statusMap = {
    pending: 'aguardando',
    confirmed: 'confirmado',
    not_located: 'nao_recebido'
  };

  function catalogState() {
    const result = catalogApi?.getState?.();
    if (!result?.loaded) throw new Error('Os cadastros ainda não foram carregados. Atualize a página.');
    return result;
  }

  async function fetchAll(makeQuery, pageSize = 1000) {
    const all = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await makeQuery().range(from, from + pageSize - 1);
      if (error) throw error;
      const batch = data || [];
      all.push(...batch);
      if (batch.length < pageSize) break;
    }
    return all;
  }

  async function fetchAllForIds(ids, makeQuery, batchSize = 200, pageSize = 1000) {
    const uniqueIds = [...new Set((ids || []).filter(Boolean))];
    const result = [];
    for (let index = 0; index < uniqueIds.length; index += batchSize) {
      const batch = uniqueIds.slice(index, index + batchSize);
      result.push(...await fetchAll(() => makeQuery(batch), pageSize));
    }
    return result;
  }

  function localDateFromTimestamp(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function normalizeRow(row, catalogs, groupLinks = [], classLinks = [], renewalChildren = [], storeLinks = []) {
    const groups = groupLinks
      .map(link => catalogs.groups.find(item => item.id === link.commercial_group_id))
      .filter(Boolean)
      .sort((a, b) => a.display_order - b.display_order);
    const classes = classLinks
      .map(link => catalogs.classifications.find(item => item.id === link.classification_id))
      .filter(Boolean)
      .sort((a, b) => a.display_order - b.display_order);
    const fallbackGroup = catalogs.groups.find(item => item.id === row.commercial_group_id);
    const fallbackClass = catalogs.classifications.find(item => item.id === row.classification_id);
    if (!groups.length && fallbackGroup) groups.push(fallbackGroup);
    if (!classes.length && fallbackClass) classes.push(fallbackClass);
    const periodMonths = row.period_months ?? '';
    const details = row.details ?? '';
    const modality = ['proprio', 'farmarcas'].includes(row.modality) ? row.modality : null;
    const stores = storeLinks
      .map(link => catalogs.stores.find(item => item.id === link.commercial_store_id))
      .filter(Boolean)
      .sort((a, b) => String(a.nickname).localeCompare(String(b.nickname), 'pt-BR'));
    return {
      id: row.id,
      code: row.code,
      fab: row.supplier_name || 'Fornecedor não identificado',
      marca: row.brand_name || '',
      grupos: groups.map(item => ({ id: item.id, name: item.name, code: item.code })),
      classes: classes.map(item => ({ id: item.id, name: item.name })),
      grupoIds: groups.map(item => item.id),
      classificacaoIds: classes.map(item => item.id),
      grupo: groups.map(item => item.name).join(' · '),
      classe: classes.map(item => item.name).join(' · '),
      acao: row.action_type || '',
      mes: String(row.reference_month || '').slice(0, 7),
      negotiation_date: row.negotiation_date || '',
      reference_month: row.reference_month || '',
      valor: Number(row.amount || 0),
      status: statusMap[row.payment_result] || 'aguardando',
      rec: row.payment_result === 'confirmed' ? Number(row.amount || 0) : 0,
      data: localDateFromTimestamp(row.validated_at),
      supplier_id: row.supplier_id,
      brand_id: row.brand_id,
      commercial_group_id: row.commercial_group_id,
      classification_id: row.classification_id,
      action_type_id: row.action_type_id,
      description: row.description || '',
      validated_at: row.validated_at || null,
      validated_by_name: row.validated_by_name || null,
      periodMonths: periodMonths ? String(periodMonths) : '',
      details,
      modalidade: modality,
      lojas: stores,
      lojaIds: stores.map(item => item.id),
      renewed_from_negotiation_id: row.renewed_from_negotiation_id || null,
      renewal_count: renewalChildren.length,
      renewal_ids: renewalChildren.map(item => item.id)
    };
  }

  async function loadNegotiations() {
    state.loading = true;
    state.error = null;
    try {
      const data = await fetchAll(() => db
        .from('v_trade_negotiations')
        .select('id,code,supplier_id,supplier_name,brand_id,brand_name,commercial_group_id,commercial_group,classification_id,classification,action_type_id,action_type,description,negotiation_date,reference_month,amount,payment_result,validated_at,validated_by_name,created_by,created_at,updated_at,modality,period_months,details,renewed_from_negotiation_id')
        .order('reference_month', { ascending: false })
        .order('negotiation_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true }));

      const ids = data.map(row => row.id);
      const [groupLinks, classLinks, renewalRows, storeLinks] = ids.length ? await Promise.all([
        fetchAllForIds(ids, batch => db.from('negotiation_commercial_groups').select('negotiation_id,commercial_group_id').in('negotiation_id', batch).order('negotiation_id').order('commercial_group_id')),
        fetchAllForIds(ids, batch => db.from('negotiation_classifications').select('negotiation_id,classification_id').in('negotiation_id', batch).order('negotiation_id').order('classification_id')),
        fetchAllForIds(ids, batch => db.from('negotiations').select('id,renewed_from_negotiation_id').in('renewed_from_negotiation_id', batch).order('renewed_from_negotiation_id').order('id')),
        fetchAllForIds(ids, batch => db.from('negotiation_commercial_stores').select('negotiation_id,commercial_store_id').in('negotiation_id', batch).order('negotiation_id').order('commercial_store_id'))
      ]) : [[], [], [], []];
      const catalogs = catalogState();
      const groupsByNegotiation = new Map();
      const classesByNegotiation = new Map();
      const renewalsByOrigin = new Map();
      const storesByNegotiation = new Map();
      groupLinks.forEach(link => {
        const list = groupsByNegotiation.get(link.negotiation_id) || [];
        list.push(link);
        groupsByNegotiation.set(link.negotiation_id, list);
      });
      classLinks.forEach(link => {
        const list = classesByNegotiation.get(link.negotiation_id) || [];
        list.push(link);
        classesByNegotiation.set(link.negotiation_id, list);
      });
      renewalRows.forEach(link => {
        const list = renewalsByOrigin.get(link.renewed_from_negotiation_id) || [];
        list.push(link);
        renewalsByOrigin.set(link.renewed_from_negotiation_id, list);
      });
      storeLinks.forEach(link => {
        const list = storesByNegotiation.get(link.negotiation_id) || [];
        list.push(link);
        storesByNegotiation.set(link.negotiation_id, list);
      });

      state.rows = (data || []).map(row => normalizeRow(
        row,
        catalogs,
        groupsByNegotiation.get(row.id) || [],
        classesByNegotiation.get(row.id) || [],
        renewalsByOrigin.get(row.id) || [],
        storesByNegotiation.get(row.id) || []
      ));
      NEG.splice(0, NEG.length, ...state.rows);
      state.loaded = true;
      window.tradeNegotiationsStatus = 'initialized';
      App.go();
      console.info('TRADE CONTROL: negociações e vínculos múltiplos conectados ao Supabase.', {
        total: state.rows.length,
        pending: state.rows.filter(row => row.status === 'aguardando').length,
        confirmed: state.rows.filter(row => row.status === 'confirmado').length,
        notLocated: state.rows.filter(row => row.status === 'nao_recebido').length
      });
      return state.rows;
    } catch (error) {
      state.error = error;
      state.rows = [];
      NEG.splice(0, NEG.length);
      state.loaded = false;
      window.tradeNegotiationsStatus = 'error';
      console.error('TRADE CONTROL: falha ao carregar negociações reais.', error);
      App.go();
      throw error;
    } finally {
      state.loading = false;
    }
  }

  function selectOptions(items, valueKey, labelKey, selected, emptyLabel) {
    const active = items.filter(item => item.is_active || item.id === selected);
    const first = `<option value="">${esc(emptyLabel)}</option>`;
    return first + active.map(item =>
      `<option value="${esc(item[valueKey])}"${item[valueKey] === selected ? ' selected' : ''}>${esc(item[labelKey])}</option>`
    ).join('');
  }

  function multiChoiceField(label, name, items, selectedIds = []) {
    const selected = new Set(selectedIds);
    return `<div class="trade-multi-field"><span>${esc(label)}</span><div class="trade-multi-options">${items.filter(item => item.is_active || selected.has(item.id)).map(item =>
      `<label class="trade-multi-option"><input type="checkbox" name="${name}" value="${esc(item.id)}"${selected.has(item.id) ? ' checked' : ''}><span>${esc(item.name)}</span></label>`
    ).join('')}</div><small>Você pode selecionar mais de uma opção.</small></div>`;
  }

  function specificStorePicker(catalogs, selectedIds = []) {
    const selected = new Set(selectedIds);
    if (!catalogs.storesTableReady) {
      return `<div class="trade-store-field"><div class="trade-store-disabled">Cadastro de lojas indisponível. Aplique a migração de lojas antes de usar esta seleção.</div></div>`;
    }
    const stores = catalogs.stores.filter(item => item.is_active || selected.has(item.id));
    const options = stores.map(item => {
      const groupName = item.commercial_group?.name || catalogs.groups.find(group => group.id === item.commercial_group_id)?.name || 'Grupo não localizado';
      const inactive = !item.is_active;
      return `<label class="trade-store-option${inactive ? ' is-inactive' : ''}" data-store-group-id="${esc(item.commercial_group_id)}">
        <input type="checkbox" name="negStore" value="${esc(item.id)}"${selected.has(item.id) ? ' checked' : ''}>
        <span class="trade-store-option-copy"><b>${esc(item.nickname)}</b><small>${esc(groupName)} · ${esc(item.uf)} · ${esc(item.legal_name)}${inactive ? ' · Cadastro inativo (vínculo existente)' : ''}</small></span>
      </label>`;
    }).join('');
    return `<div class="trade-store-field" id="tradeStoreField">
      <button type="button" class="trade-store-trigger" id="tradeStoreToggle" aria-expanded="false" aria-controls="tradeStorePanel" onclick="A.toggleSpecificStores()">
        <span class="trade-store-trigger-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M8 21v-7h8v7M8 10h.01M16 10h.01"/></svg></span>
        <span class="trade-store-trigger-copy"><b>Lojas específicas</b><small>Opcional · somente quando o acordo contemplar lojas determinadas</small></span>
        <span class="trade-store-count" id="tradeStoreCount" aria-live="polite">Nenhuma selecionada</span>
        <span class="trade-store-chevron" aria-hidden="true">⌄</span>
      </button>
      <div class="trade-store-panel" id="tradeStorePanel" hidden>
        <div class="trade-store-panel-head"><b>Vincular lojas à negociação</b><span>A lista acompanha os grupos selecionados acima.</span></div>
        <div class="trade-store-options" id="tradeStoreOptions">${options || '<div class="trade-store-empty">Nenhuma loja ativa cadastrada. Cadastre as lojas em Cadastros → Lojas.</div>'}</div>
        <small class="trade-store-selection-hint" id="tradeStoreHint">Sem seleção, a negociação permanece sem lojas específicas vinculadas.</small>
      </div>
    </div>`;
  }

  function syncSpecificStorePicker(modal) {
    if (!modal) return;
    const selectedGroups = new Set([...modal.querySelectorAll('input[name="negGroup"]:checked')].map(input => input.value));
    const labels = [...modal.querySelectorAll('[data-store-group-id]')];
    let visible = 0;
    let selected = 0;
    labels.forEach(label => {
      const allowed = selectedGroups.has(label.dataset.storeGroupId);
      const input = label.querySelector('input[name="negStore"]');
      if (!allowed && input?.checked) input.checked = false;
      label.hidden = !allowed;
      if (allowed) visible++;
      if (allowed && input?.checked) selected++;
    });
    const count = modal.querySelector('#tradeStoreCount');
    if (count) count.textContent = selected ? `${selected} ${selected === 1 ? 'loja selecionada' : 'lojas selecionadas'}` : 'Nenhuma selecionada';
    const hint = modal.querySelector('#tradeStoreHint');
    if (hint) {
      hint.textContent = !selectedGroups.size
        ? 'Selecione primeiro um grupo comercial para visualizar as lojas disponíveis.'
        : (!visible ? 'Não há lojas ativas cadastradas para os grupos selecionados.'
          : (selected ? 'Somente as lojas selecionadas ficarão vinculadas a esta negociação.' : 'Sem seleção, nenhuma loja específica ficará vinculada à negociação.'));
    }
  }

  let pendingHistoricalModality = null;

  function openNegotiationForm(row = null, requestedModality = 'proprio', renewalSource = null, modalityWasExplicitlyChosen = false) {
    const catalogs = catalogState();
    const editing = Boolean(row);
    const renewing = Boolean(renewalSource);
    const base = renewalSource || row;
    const baseHasKnownModality = ['proprio', 'farmarcas'].includes(base?.modalidade);
    if (base && !baseHasKnownModality && !modalityWasExplicitlyChosen) {
      openHistoricalModalityPicker(base, renewing);
      return;
    }
    const modality = baseHasKnownModality ? base.modalidade : requestedModality;
    if (!['proprio', 'farmarcas'].includes(modality)) {
      toast('Escolha explicitamente a modalidade antes de continuar.');
      return;
    }
    const farmarcasMatches = catalogs.suppliers.filter(item => isFarmarcasName(item.display_name));
    const farmarcasSupplier = (base?.supplier_id && farmarcasMatches.find(item => item.id === base.supplier_id))
      || farmarcasMatches.find(item => item.is_active)
      || farmarcasMatches[0]
      || null;
    if (modality === 'farmarcas' && (!farmarcasSupplier || !farmarcasSupplier.is_active)) {
      showFarmarcasCatalogRequirement(Boolean(farmarcasSupplier));
      return;
    }
    const today = localDateValue();
    const date = renewing ? today : (base?.negotiation_date || today);
    const periodOptions = '<option value="">Sem período definido</option>' +
      Array.from({ length: 3 }, (_, index) => index + 1).map(months =>
        `<option value="${months}"${String(base?.periodMonths || '') === String(months) ? ' selected' : ''}>${months} ${months === 1 ? 'mês' : 'meses'}</option>`
      ).join('');

    const ownSuppliers = catalogs.suppliers.filter(item => !isFarmarcasName(item.display_name));
    const supplierHtml = selectOptions(ownSuppliers, 'id', 'display_name', base?.supplier_id || '',
      ownSuppliers.some(item => item.is_active) ? 'Selecione o fabricante ou fornecedor' : 'Cadastre um fabricante primeiro');
    const supplierField = modality === 'farmarcas'
      ? field('Fabricante / fornecedor', `<input value="FARMARCAS" readonly aria-label="Fornecedor FARMARCAS"><input id="nf" type="hidden" value="${esc(farmarcasSupplier.id)}">`)
      : field('Fabricante / fornecedor', `<select id="nf" required>${supplierHtml}</select>`);
    const groupIds = base?.grupoIds?.length ? base.grupoIds : (base?.commercial_group_id ? [base.commercial_group_id] : []);
    const classIds = base?.classificacaoIds?.length ? base.classificacaoIds : (base?.classification_id ? [base.classification_id] : []);
    const groupHtml = multiChoiceField('Grupos', 'negGroup', catalogs.groups, groupIds);
    const classificationHtml = multiChoiceField('Classificações', 'negClassification', catalogs.classifications, classIds);
    const existingStoreIds = (base?.lojaIds || []).filter(id => !renewing || catalogs.stores.some(store => store.id === id && store.is_active));
    const storePickerHtml = modality === 'farmarcas' ? specificStorePicker(catalogs, existingStoreIds) : '';
    const actionHtml = selectOptions(catalogs.actions, 'id', 'name', base?.action_type_id || '', 'Selecione o tipo de ação');
    const title = renewing
      ? `Renovar negociação · ${modality === 'farmarcas' ? 'TRADE FARMARCAS' : 'TRADE PRÓPRIO'}`
      : (editing ? 'Editar negociação' : `Nova negociação · ${modality === 'farmarcas' ? 'TRADE FARMARCAS' : 'TRADE PRÓPRIO'}`);
    const hidden = `<input type="hidden" id="negotiationModality" value="${modality}"><input type="hidden" id="renewedFromNegotiationId" value="${renewing ? esc(renewalSource.id) : esc(row?.renewed_from_negotiation_id || '')}">`;
    const valueLabel = renewing ? 'Valor da nova negociação (R$)' : 'Valor negociado (R$)';
    const body = hidden + supplierField +
      field('Marca ou linha', `<input id="nm" maxlength="160" value="${esc(base?.marca || '')}" placeholder="Ex.: Ninho">`) +
      `<div class="trade-multi-row">${groupHtml}${classificationHtml}</div>` +
      storePickerHtml +
      field('Tipo de ação', `<select id="na" required>${actionHtml}</select>`) +
      `<div class="r2">${field('Data da negociação', `<input id="nd" type="date" required value="${esc(date)}">`)}${field('Período da negociação', `<select id="nPeriod">${periodOptions}</select>`)}</div>` +
      field(valueLabel, `<input id="nv" type="number" min="0.01" step="0.01" required value="${base?.valor ?? ''}" placeholder="0,00">`) +
      field('Detalhes da negociação', `<textarea id="nDetails" rows="4" maxlength="5000" placeholder="Descreva o que foi combinado nesta ação...">${esc(base?.details || '')}</textarea>`) +
      (renewing ? '<div class="note">Os dados comerciais foram copiados. A nova negociação terá competência, situação financeira e histórico próprios.</div>' : '') +
      '<p class="form-hint">O período é contado em meses-calendário a partir do mês da data da negociação.</p>';

    const modal = App.modal(
      App.lionTitle(title, renewing ? 'Revise os dados e confirme a nova negociação.' : 'Facilidade em um só lugar.'),
      body,
      `<button class="btn gh" onclick="this.closest('.md').remove()">Cancelar</button><button class="btn gold" id="saveNegotiationButton" onclick="A.saveNegotiation('${editing ? row.id : ''}')">${renewing ? 'Criar renovação' : (editing ? 'Salvar alterações' : 'Salvar negociação')}</button>`,
      'negotiation-form-modal'
    );
    if (modality === 'farmarcas') {
      modal.querySelectorAll('input[name="negGroup"]').forEach(input => input.addEventListener('change', () => syncSpecificStorePicker(modal)));
      modal.querySelectorAll('input[name="negStore"]').forEach(input => input.addEventListener('change', () => syncSpecificStorePicker(modal)));
      syncSpecificStorePicker(modal);
    }
  }

  function statusLabel(status) {
    if (status === 'nao_recebido') return 'Pagamento não localizado';
    return ST[status]?.[0] || status;
  }

  function showFarmarcasCatalogRequirement(existsInactive = false) {
    const title = existsInactive ? 'Cadastro FARMARCAS inativo' : 'Cadastro FARMARCAS necessário';
    const message = existsInactive
      ? 'O cadastro FARMARCAS já existe, mas está inativo. Reative esse cadastro em Cadastros → Fabricantes e fornecedores para utilizá-lo.'
      : 'Para salvar negociações TRADE FARMARCAS sem alterar a estrutura do banco, FARMARCAS precisa existir como um cadastro comum em Cadastros → Fabricantes e fornecedores. Cadastre o nome exatamente como FARMARCAS e depois retorne para Nova negociação.';
    App.modal(title, `<div class="note">${esc(message)}</div>`,
      `<button class="btn gh" onclick="this.closest('.md').remove()">Agora não</button><button class="btn gold" onclick="this.closest('.md').remove();location.hash='#cad/fab'">Abrir Cadastros</button>`,
      'farmarcas-requirement-modal');
  }

  function openHistoricalModalityPicker(row, renewing) {
    pendingHistoricalModality = { rowId: row.id, renewing: Boolean(renewing) };
    const body = `
      <div class="note">Esta negociação foi registrada antes do armazenamento estruturado da modalidade. O banco não possui informação suficiente para classificá-la automaticamente. Confira a origem do acordo e escolha a modalidade correta. Essa escolha só será gravada quando você salvar a negociação.</div>
      <div class="modality-choice-list">
        <button type="button" class="modality-choice" onclick="A.chooseHistoricalModality('proprio')">
          <span class="modality-choice-icon">TP</span><strong>TRADE PRÓPRIO</strong><small>Negociação com fabricante ou fornecedor.</small><span class="modality-choice-action">Selecionar <b>›</b></span>
        </button>
        <button type="button" class="modality-choice farmarcas" onclick="A.chooseHistoricalModality('farmarcas')">
          <span class="modality-choice-icon">F</span><strong>TRADE FARMARCAS</strong><small>Negociação identificada com o parceiro FARMARCAS.</small><span class="modality-choice-action">Selecionar <b>›</b></span>
        </button>
      </div>`;
    App.modal(App.lionTitle('Modalidade histórica não informada', 'Confirme a modalidade antes de editar ou renovar.'), body,
      `<button class="btn gh" onclick="this.closest('.md').remove()">Cancelar</button>`, 'historical-modality-picker-modal');
  }

  function openModalityPicker() {
    const body = `
      <div class="modality-choice-list">
        <button type="button" class="modality-choice" onclick="A.startNewNegotiation('proprio')">
          <span class="modality-choice-icon">TP</span><strong>TRADE PRÓPRIO</strong><small>Negociação com fabricante ou fornecedor.</small><span class="modality-choice-action">Continuar <b>›</b></span>
        </button>
        <button type="button" class="modality-choice farmarcas" onclick="A.startNewNegotiation('farmarcas')">
          <span class="modality-choice-icon">F</span><strong>TRADE FARMARCAS</strong><small>Mesma estrutura de cadastro, identificada pelo parceiro FARMARCAS.</small><span class="modality-choice-action">Continuar <b>›</b></span>
        </button>
      </div>`;
    App.modal(App.lionTitle('Nova negociação', 'Escolha a modalidade para continuar.'), body, `<button class="btn gh" onclick="this.closest('.md').remove()">Cancelar</button>`, 'modality-picker-modal');
  }

  function compactAssociations(items) {
    const names = (items || []).map(item => typeof item === 'string' ? item : item.name).filter(Boolean);
    if (!names.length) return '—';
    return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
  }

  function associationChips(items) {
    return (items || []).length
      ? `<div class="trade-association-chips">${items.map(item => `<span>${esc(item.name)}</span>`).join('')}</div>`
      : '<span class="trade-period-empty">—</span>';
  }

  function periodProgress(row, now = new Date()) {
    return periodProgressByCalendar(row.negotiation_date, row.periodMonths, now);
  }

  function refreshPeriodProgressIfMonthChanged() {
    const currentMonth = localDateValue().slice(0, 7);
    if (currentMonth === lastProgressMonth) return;
    lastProgressMonth = currentMonth;
    const tableBody = document.getElementById('tb');
    if (!state.loaded || !tableBody) return;
    // Rebuild only the table region; an open form/details drawer is not disturbed.
    if (state.sort?.key === 'period' && typeof S.fn === 'function') {
      tableBody.innerHTML = S.fn();
      return;
    }
    document.querySelectorAll('.trade-negotiations-table tbody tr[data-negotiation-id]').forEach(tr => {
      const row = state.rows.find(item => item.id === tr.dataset.negotiationId);
      const cell = tr.querySelector('.trade-col-period');
      if (!row || !cell) return;
      const progress = periodProgress(row);
      cell.innerHTML = progress
        ? `<span class="trade-period-value ${progress.ended ? 'ended' : ''}" title="${row.periodMonths} ${Number(row.periodMonths) === 1 ? 'mês' : 'meses'}">${progress.label}</span>`
        : '<span class="trade-period-empty">—</span>';
    });
  }

  window.addEventListener('focus', refreshPeriodProgressIfMonthChanged);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshPeriodProgressIfMonthChanged();
  });
  window.setInterval(refreshPeriodProgressIfMonthChanged, 60000);

  function storeDetailsControl(row) {
    if (row.modalidade !== 'farmarcas') return '';
    const stores = row.lojas || [];
    const content = stores.length ? stores.map(store => `
      <div class="trade-store-detail-row">
        <span class="trade-store-detail-name"><b>${esc(store.nickname)}</b><small>${esc(store.commercial_group?.name || 'Grupo não localizado')} · ${esc(store.uf)}${store.is_active ? '' : ' · Cadastro inativo'}</small></span>
        <span class="trade-store-detail-legal">${esc(store.legal_name)}</span>
      </div>`).join('') : '<div class="trade-store-empty">Nenhuma loja específica vinculada a esta negociação.</div>';
    return `<details class="trade-store-details"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M8 21v-7h8v7M8 10h.01M16 10h.01"/></svg><span>Lojas</span><b>${stores.length}</b><i> ${stores.length === 1 ? 'vinculada' : 'vinculadas'}</i></summary><div class="trade-store-detail-panel">${content}</div></details>`;
  }

  function renderNegotiationDetails(id) {
    const row = NEG.find(item => item.id === id);
    if (!row) return;
    const modalityText = modalityLabel(row.modalidade);
    const status = row.status === 'nao_recebido'
      ? '<span class="b bad">Pagamento não localizado</span>'
      : badge(row.status);
    const progress = periodProgress(row);
    const periodLabel = row.periodMonths ? `${row.periodMonths} ${Number(row.periodMonths) === 1 ? 'mês' : 'meses'}${progress ? ` · ${progress.label}` : ''}` : 'Sem período definido';
    const detailContent = row.details
      ? `<div class="detail-note-card detail-main-card"><p>${esc(row.details).replace(/\n/g, '<br>')}</p></div>`
      : '<p class="detail-empty-notes">Nenhum detalhe adicional informado.</p>';
    const origin = row.renewed_from_negotiation_id ? NEG.find(item => item.id === row.renewed_from_negotiation_id) : null;
    const renewalInfo = origin
      ? `<div class="detail-renewal-origin"><small>Renovada a partir de</small><b>${esc(origin.fab)}${origin.marca ? ` · ${esc(origin.marca)}` : ''}</b><span>${DT(origin.negotiation_date)}</span></div>`
      : '';
    const renewalCount = row.renewal_count
      ? `<span class="detail-renewal-count">${row.renewal_count} ${row.renewal_count === 1 ? 'renovação' : 'renovações'} registrada(s)</span>`
      : '';
    const body = `
      <div class="detail-hero">
        <div><span class="detail-eyebrow">${modalityText}</span><h2>${esc(row.fab)}</h2><p>${esc(row.marca || 'Marca/linha não informada')} · ${esc(row.acao)}</p></div>
        <div>${status}</div>
      </div>
      <div class="detail-kpis two"><div><small>Valor integral negociado</small><b>${formatMoney(row.valor)}</b></div><div><small>Período da negociação</small><b>${periodLabel}</b></div></div>
      ${storeDetailsControl(row)}
      <div class="detail-section"><h4>Informações comerciais</h4><div class="detail-grid">
        <div class="wide"><small>Grupos</small>${associationChips(row.grupos)}</div>
        <div class="wide"><small>Classificações</small>${associationChips(row.classes)}</div>
        <div><small>Data da negociação</small><b>${DT(row.negotiation_date)}</b></div>
        <div><small>Mês de referência</small><b>${MES(row.mes)}</b></div>
        ${row.validated_at ? `<div><small>Conferido em</small><b>${new Date(row.validated_at).toLocaleString('pt-BR')}</b></div>` : ''}
        ${row.validated_by_name ? `<div><small>Conferido por</small><b>${esc(row.validated_by_name)}</b></div>` : ''}
      </div></div>
      ${renewalInfo}${renewalCount}
      <div class="detail-section detail-description-section"><h4>Detalhes da negociação</h4>${detailContent}</div>
      <div class="note">A situação financeira é consultada nesta tela. A validação do pagamento é responsabilidade exclusiva do Financeiro.</div>
      <div class="detail-actions">${row.status === 'aguardando' ? `<button class="btn gh" onclick="A.closeTop();A.editNeg('${row.id}')">Editar negociação</button>` : '<span class="form-hint">Negociação bloqueada após a conferência financeira. Para um novo acordo, utilize Renovar negociação.</span>'}<button class="btn gold" onclick="A.renewNeg('${row.id}')">↻ Renovar negociação</button></div>`;
    App.modal(App.lionTitle('Detalhes da negociação', 'Informações comerciais e acompanhamento.'), body, `<button class="btn gh" onclick="this.closest('.md').remove()">Fechar</button>`, 'detail-modal');
  }

  function renderNegotiations(tab) {
    const statusTabs = tabSt[tab];
    const columns = [
      {
        key: 'supplier', label: 'Fabricante / marca', width: '21%', sortValue: row => `${row.fab} ${row.marca}`,
        render: row => `<div class="trade-supplier-cell"><b>${esc(row.fab)}</b><small>${esc(row.marca || 'Marca/linha não informada')}</small><span class="trade-modality-tag ${modalityClass(row.modalidade)}">${modalityLabel(row.modalidade)}</span></div>`
      },
      { key: 'group', label: 'Grupo', width: '8%', sortValue: row => row.grupos.map(item => item.name).join(' '), render: row => `<span class="trade-association-summary" title="${esc(row.grupos.map(item => item.name).join(' · '))}">${esc(compactAssociations(row.grupos))}</span>` },
      { key: 'classification', label: 'Classificação', width: '13%', sortValue: row => row.classes.map(item => item.name).join(' '), render: row => `<span class="trade-association-summary" title="${esc(row.classes.map(item => item.name).join(' · '))}">${esc(compactAssociations(row.classes))}</span>` },
      { key: 'action', label: 'Ação comercial', width: '14%', sortValue: row => row.acao, render: row => esc(row.acao) },
      { key: 'period', label: 'Período', width: '8%', sortValue: row => periodProgress(row)?.index ?? 0, render: row => { const progress = periodProgress(row); return progress ? `<span class="trade-period-value ${progress.ended ? 'ended' : ''}" title="${row.periodMonths} ${Number(row.periodMonths) === 1 ? 'mês' : 'meses'}">${progress.label}</span>` : '<span class="trade-period-empty">—</span>'; } },
      { key: 'month', label: 'Mês ref.', width: '9%', sortValue: row => row.reference_month || row.mes, render: row => MES(row.mes) },
      { key: 'amount', label: 'Valor negociado', width: '13%', className: 'n', sortValue: row => Number(row.valor || 0), render: row => BRL(row.valor) },
      {
        key: 'status', label: 'Situação', width: '14%', sortValue: row => ({ aguardando: 1, confirmado: 2, nao_recebido: 3 }[row.status] || 99),
        render: row => {
          const display = { aguardando: ['Aguardando', 'warn', 'Aguardando conferência'], confirmado: ['Confirmado', 'ok', 'Pagamento confirmado'], nao_recebido: ['Não localizado', 'bad', 'Pagamento não localizado'] }[row.status] || [statusLabel(row.status), 'info', statusLabel(row.status)];
          return `<span class="b ${display[1]} trade-status-badge" title="${esc(display[2])}">${display[0]}</span>`;
        }
      }
    ];

    const buildTable = () => {
      const filtered = filterRows(NEG).filter(row =>
        !statusTabs || statusTabs.includes(row.status)
      );
      const currentSort = state.sort;
      const sorted = [...filtered];
      if (currentSort) {
        const column = columns.find(item => item.key === currentSort.key);
        if (column) sorted.sort((left, right) => {
          const a = column.sortValue(left);
          const b = column.sortValue(right);
          let comparison = 0;
          if (typeof a === 'number' && typeof b === 'number') comparison = a - b;
          else comparison = String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { numeric: true, sensitivity: 'base' });
          return currentSort.direction === 'desc' ? -comparison : comparison;
        });
      }
      A.currentNegRows = sorted;
      if (!sorted.length) return `<div class="emp">${state.error ? 'Não foi possível carregar as negociações. Atualize a página e tente novamente.' : (state.loaded ? 'Nenhuma negociação encontrada para os filtros selecionados.' : 'Carregando negociações do banco…')}</div>`;
      const totalAmount = sum(sorted, row => Number(row.valor || 0));
      const footer = `<tfoot><tr class="table-total-row"><td colspan="6"><b>Total exibido · ${sorted.length} negociações</b></td><td class="n"><b>${BRL(totalAmount)}</b></td><td></td></tr></tfoot>`;
      return `<div class="tw"><table class="trade-negotiations-table"><colgroup>${columns.map(column => `<col style="width:${column.width}">`).join('')}</colgroup><thead><tr>${columns.map(column => {
        const active = currentSort?.key === column.key;
        const ariaSort = active ? (currentSort.direction === 'desc' ? 'descending' : 'ascending') : 'none';
        const indicator = active ? (currentSort.direction === 'desc' ? '↓' : '↑') : '↕';
        return `<th class="${column.className || ''}" aria-sort="${ariaSort}"><button type="button" class="trade-sort-button ${active ? 'active' : ''}" onclick="A.sortNeg('${column.key}')" aria-label="Ordenar por ${column.label}, ${active && currentSort.direction === 'desc' ? 'ordem crescente' : 'ordem decrescente'}"><span>${column.label}</span><i>${indicator}</i></button></th>`;
      }).join('')}</tr></thead><tbody>${sorted.map((row, index) => `<tr class="clickable-row" data-negotiation-id="${esc(row.id)}" tabindex="0" onclick="A.detailsFromList(${index})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();A.detailsFromList(${index})}">${columns.map(column => `<td class="${column.className || ''} trade-col-${column.key}" data-label="${esc(column.label)}">${column.render(row)}</td>`).join('')}</tr>`).join('')}</tbody>${footer}</table></div>`;
    };

    S.fn = buildTable;
    A.sortNeg = key => {
      const sameColumn = state.sort?.key === key;
      state.sort = { key, direction: sameColumn && state.sort.direction === 'desc' ? 'asc' : 'desc' };
      const target = document.getElementById('tb');
      if (target) target.innerHTML = S.fn();
    };
    return filterBar(false) + `<div class="c table-card trade-negotiations-card"><div id="tb">${S.fn()}</div></div>`;
  }

  A.nova = openModalityPicker;
  A.toggleSpecificStores = () => {
    const panel = document.getElementById('tradeStorePanel');
    const button = document.getElementById('tradeStoreToggle');
    if (!panel || !button) return;
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
  };
  A.startNewNegotiation = modality => {
    A.closeTop();
    if (!['proprio', 'farmarcas'].includes(modality)) return;
    openNegotiationForm(null, modality);
  };
  A.editNeg = id => {
    const row = NEG.find(item => item.id === id);
    if (!row) {
      toast('Negociação não encontrada. Atualize a lista e tente novamente.');
      return;
    }
    if (row.status !== 'aguardando') {
      toast('Esta negociação já passou pela conferência financeira e está bloqueada para edição. Utilize Renovar negociação para registrar um novo acordo.');
      return;
    }
    openNegotiationForm(row);
  };
  A.renewNeg = id => {
    const row = NEG.find(item => item.id === id);
    if (!row) { toast('Negociação não encontrada. Atualize a lista e tente novamente.'); return; }
    A.closeTop();
    openNegotiationForm(null, row.modalidade, row);
  };
  A.chooseHistoricalModality = modality => {
    const pending = pendingHistoricalModality;
    pendingHistoricalModality = null;
    if (!pending || !['proprio', 'farmarcas'].includes(modality)) return;
    const source = NEG.find(item => item.id === pending.rowId);
    A.closeTop();
    if (!source) {
      toast('Negociação histórica não encontrada. Atualize a lista.');
      return;
    }
    if (pending.renewing) openNegotiationForm(null, modality, source, true);
    else openNegotiationForm(source, modality, null, true);
  };
  A.details = renderNegotiationDetails;
  A.saveNegotiation = async id => {
    const button = document.getElementById('saveNegotiationButton');
    let renewalSourceId = null;
    if (button) { button.disabled = true; button.textContent = 'Salvando…'; }
    try {
      const catalogs = catalogState();
      const supplierId = text(document.getElementById('nf')?.value);
      const brandName = text(document.getElementById('nm')?.value);
      const groupIds = [...document.querySelectorAll('input[name="negGroup"]:checked')].map(input => input.value);
      const classificationIds = [...document.querySelectorAll('input[name="negClassification"]:checked')].map(input => input.value);
      const storeIds = [...document.querySelectorAll('input[name="negStore"]:checked')].map(input => input.value);
      const actionId = text(document.getElementById('na')?.value);
      const negotiationDate = text(document.getElementById('nd')?.value);
      const existingRow = id ? state.rows.find(item => item.id === id) : null;
      renewalSourceId = text(document.getElementById('renewedFromNegotiationId')?.value) || null;
      // Edição mantém a competência antiga; novas negociações e renovações usam a data atual do novo acordo.
      const referenceMonth = existingRow?.mes || negotiationDate.slice(0, 7);
      const periodValue = text(document.getElementById('nPeriod')?.value);
      const periodMonths = periodValue ? Number(periodValue) : null;
      const details = text(document.getElementById('nDetails')?.value);
      const formModality = text(document.getElementById('negotiationModality')?.value);
      const amount = Number(document.getElementById('nv')?.value);
      const actorId = currentUserId();

      if (!actorId) throw new Error('Sessão administrativa não identificada. Entre novamente.');
      if (!supplierId || !groupIds.length || !classificationIds.length || !actionId || !negotiationDate || !Number.isFinite(amount) || amount <= 0) {
        throw new Error('Preencha fabricante, ao menos um grupo, uma classificação, ação, data da negociação e valor.');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(negotiationDate) || !/^\d{4}-\d{2}$/.test(referenceMonth)) {
        throw new Error('Confira a data da negociação.');
      }
      if (periodMonths !== null && (!Number.isInteger(periodMonths) || periodMonths < 1 || periodMonths > 3)) {
        throw new Error('Selecione um período válido entre 1 e 3 meses.');
      }

      const supplier = catalogs.suppliers.find(item => item.id === supplierId && item.is_active);
      const supplierIsFarmarcas = Boolean(supplier && isFarmarcasName(supplier.display_name));
      const modalityMatchesSupplier = formModality === 'farmarcas'
        ? supplierIsFarmarcas
        : (formModality === 'proprio' && Boolean(supplier) && !supplierIsFarmarcas);
      const groups = groupIds.map(groupId => catalogs.groups.find(item => item.id === groupId && item.is_active));
      const classifications = classificationIds.map(classId => catalogs.classifications.find(item => item.id === classId && item.is_active));
      const action = catalogs.actions.find(item => item.id === actionId && item.is_active);
      if (!supplier || groups.some(item => !item) || classifications.some(item => !item) || !action || !['proprio', 'farmarcas'].includes(formModality) || !modalityMatchesSupplier) {
        throw new Error('Um dos cadastros selecionados está inativo, não foi localizado ou não corresponde à modalidade escolhida. Atualize os Cadastros.');
      }
      if (storeIds.length && formModality !== 'farmarcas') {
        throw new Error('Lojas específicas só podem ser vinculadas a negociações TRADE FARMARCAS.');
      }
      const existingStoreIds = new Set(existingRow?.lojaIds || []);
      const selectedStores = storeIds.map(storeId => catalogs.stores.find(item => item.id === storeId));
      if (selectedStores.some(store => !store || !groupIds.includes(store.commercial_group_id) || (!store.is_active && !existingStoreIds.has(store.id)))) {
        throw new Error('Confira as lojas selecionadas: elas precisam pertencer aos grupos da negociação e estar ativas.');
      }

      const matchingBrand = brandName
        ? catalogs.brands.find(item => item.is_active && item.name.toLocaleLowerCase('pt-BR') === brandName.toLocaleLowerCase('pt-BR') && (!item.supplier_id || item.supplier_id === supplierId))
        : null;
      const description = brandName ? `${action.name} — ${brandName}` : action.name;
      const { error } = await db.rpc('trade_save_negotiation_with_stores', {
        p_negotiation_id: id || null,
        p_supplier_id: supplierId,
        p_brand_id: matchingBrand?.id || null,
        p_brand_name_snapshot: brandName || null,
        p_group_ids: groupIds,
        p_classification_ids: classificationIds,
        p_action_type_id: actionId,
        p_description: description,
        p_negotiation_date: negotiationDate,
        p_reference_month: monthStart(referenceMonth),
        p_amount: Number(amount.toFixed(2)),
        p_modality: formModality,
        p_period_months: periodMonths,
        p_details: details || null,
        p_renewed_from_negotiation_id: renewalSourceId,
        p_store_ids: storeIds
      });
      if (error) throw error;

      A.closeTop();
      try {
        await loadNegotiations();
        toast(renewalSourceId
          ? 'Renovação criada. A negociação anterior e sua validação financeira foram preservadas.'
          : (id ? 'Negociação atualizada no Supabase.' : 'Negociação cadastrada no Supabase. A validação financeira foi criada automaticamente como aguardando.'));
      } catch (refreshError) {
        console.error('Negociação salva, mas a atualização da lista falhou:', refreshError);
        toast('Negociação salva no Supabase. Não foi possível atualizar a lista agora; atualize a página.');
      }
      App.go();
    } catch (error) {
      console.error('TRADE CONTROL · salvar negociação:', error);
      if (error?.code === '23505') toast('Já existe uma negociação com esse identificador. Atualize a lista.');
      else if (error?.code === '23503') toast('Um cadastro vinculado não foi localizado. Confira fabricante, grupos, classificações e ação.');
      else if (error?.code === '42501' || error?.code === 'PGRST301') toast('Acesso não autorizado. Confira o perfil Trade e as políticas do banco.');
      else if (error?.code === 'PGRST202' || /trade_save_negotiation_with_stores/i.test(error?.message || '')) toast('A estrutura de lojas por negociação ainda não foi aplicada ao Supabase. Aplique a migração V6.3.1 antes de salvar.');
      else toast(error?.message || 'Não foi possível salvar a negociação.');
      if (button) { button.disabled = false; button.textContent = renewalSourceId ? 'Criar renovação' : (id ? 'Salvar alterações' : 'Salvar negociação'); }
    }
  };

  async function init() {
    if (App.c?.roleKey !== 'admin') return;
    if (!db || !currentUserId()) throw new Error('A sessão administrativa não está disponível. Entre novamente.');
    if (!catalogApi?.getState?.()?.loaded) throw new Error('Os cadastros ainda não terminaram de carregar.');

    if (ST?.nao_recebido?.[0]) ST.nao_recebido[0] = 'Pagamento não localizado';
    if (App.c?.pages?.neg) App.c.pages.neg.render = renderNegotiations;

    window.tradeNegotiationsStatus = 'loading';
    try {
      await loadNegotiations();
    } catch (error) {
      // A falha de leitura do módulo não deve invalidar uma autenticação que já foi
      // aprovada pelo page-boot. Mantém a tela aberta e apresenta o erro no módulo.
      toast(error?.message || 'Não foi possível carregar as negociações do banco.');
    }
    App.watchNotificationChanges(loadNegotiations);
    App.go();
  }

  async function initReadOnly() {
    if (App.c?.roleKey !== 'diretoria') return;
    if (!db || !currentUserId()) throw new Error('A sessão da Diretoria não está disponível. Entre novamente.');
    if (!catalogApi?.getState?.()?.loaded) throw new Error('Os catálogos de consulta não foram carregados.');
    window.tradeNegotiationsStatus = 'loading';
    try {
      await loadNegotiations();
      // Atualiza a consulta quando Trade ou Financeiro alterarem negociações/validações.
      App.watchNotificationChanges(loadNegotiations);
      return true;
    } catch (error) {
      console.error('TRADE CONTROL: falha ao carregar os dados reais da Diretoria.', error);
      return false;
    }
  }

  if (App.c?.roleKey === 'diretoria') {
    // A Diretoria pode consultar detalhes, mas não recebe ações de gravação no frontend.
    ['nova','toggleSpecificStores','startNewNegotiation','editNeg','renewNeg','chooseHistoricalModality','saveNegotiation'].forEach(key => delete A[key]);
  }

  window.TradeAdminNegotiations = {
    init,
    initReadOnly,
    reload: loadNegotiations,
    getState: () => ({ ...state, rows: [...state.rows] })
  };
})();
