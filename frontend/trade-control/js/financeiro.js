/* TRADE CONTROL — Financeiro conectado ao Supabase.
   Mantém o HTML/CSS e os componentes visuais existentes.
   Regra de negócio: validação integral, sem valor parcial e sem data de pagamento. */
(() => {
  'use strict';

  const db = window.tradeSupabase;
  const state = {
    rows: [], events: [], attachments: [], pix: [],
    loaded: false, loading: false, error: null,
    currentRows: [], currentEvents: []
  };
  const currentUserId = () => window.tradeCurrentUser?.id;
  const text = value => String(value ?? '').trim();
  const pixDisplayName = row => {
    const names = [...new Set((row?.pix_names || []).map(text).filter(Boolean))];
    return names.length ? names.join(' · ') : 'Identificação PIX não cadastrada';
  };
  const compactLinkedNames = values => {
    const names = (values || []).filter(Boolean);
    if (!names.length) return '—';
    return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
  };
  const periodProgressLabel = row => periodProgressByCalendar(row.negotiation_date, row.period_months)?.label || '';
  const paymentStatus = {
    pending: 'aguardando',
    confirmed: 'confirmado',
    not_located: 'nao_recebido'
  };
  const paymentLabel = {
    pending: 'Aguardando validação',
    confirmed: 'Pagamento confirmado',
    not_located: 'Pagamento não localizado'
  };

  // Ajusta somente os rótulos de situação usados pelos componentes existentes.
  ST.aguardando = ['Aguardando validação', 'warn'];
  ST.confirmado = ['Pagamento confirmado', 'ok'];
  ST.nao_recebido = ['Pagamento não localizado', 'bad'];
  delete ST.divergencia;
  delete ST.historico;
  F.status = [];

  const escapeFileName = name => String(name || 'comprovante')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '') || 'comprovante';

  function normalizeRow(row, stores = []) {
    const status = paymentStatus[row.payment_result] || 'aguardando';
    const groupLabel = row.commercial_group === 'FENIX' ? 'FÊNIX' : (row.commercial_group || '');
    return {
      id: row.id,
      code: row.code,
      fab: row.supplier_name || 'Fornecedor não identificado',
      modalidade: ['proprio','farmarcas'].includes(row.modality) ? row.modality : null,
      marca: row.brand_name || '',
      grupos: Array.isArray(row.commercial_groups) && row.commercial_groups.length ? row.commercial_groups.map(value => value === 'FENIX' ? 'FÊNIX' : value) : [groupLabel].filter(Boolean),
      classes: Array.isArray(row.classifications) && row.classifications.length ? row.classifications : [row.classification].filter(Boolean),
      grupo: Array.isArray(row.commercial_groups) && row.commercial_groups.length ? row.commercial_groups.map(value => value === 'FENIX' ? 'FÊNIX' : value).join(' · ') : groupLabel,
      classe: Array.isArray(row.classifications) && row.classifications.length ? row.classifications.join(' · ') : (row.classification || ''),
      period_months: row.period_months || null,
      details: row.details || '',
      lojas: stores,
      renewed_from_negotiation_id: row.renewed_from_negotiation_id || null,
      acao: row.action_type || '',
      mes: String(row.reference_month || '').slice(0, 7),
      reference_month: row.reference_month || '',
      negotiation_date: row.negotiation_date || '',
      valor: Number(row.amount || 0),
      status,
      payment_result: row.payment_result,
      finance_notes: row.finance_notes || '',
      validated_at: row.validated_at || null,
      validated_by: row.validated_by || null,
      validated_by_name: row.validated_by_name || null,
      supplier_id: row.supplier_id,
      description: row.description || '',
      pix_names: state.pix.filter(item => item.supplier_id === row.supplier_id).map(item => item.pix_display_name)
    };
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

  async function loadCatalogFilters() {
    const [groupsResult, classesResult, pixResult] = await Promise.all([
      db.from('commercial_groups').select('code,name').order('display_order'),
      db.from('classifications').select('name').order('display_order'),
      db.from('supplier_pix_identifications').select('supplier_id,pix_display_name').eq('is_active', true).order('pix_display_name')
    ]);
    if (groupsResult.error) throw groupsResult.error;
    if (classesResult.error) throw classesResult.error;
    if (pixResult.error) throw pixResult.error;
    CAD.grupos = (groupsResult.data || []).map(item => item.name);
    CAD.classes = (classesResult.data || []).map(item => item.name);
    state.pix = pixResult.data || [];
  }

  async function loadFinanceAvatar() {
    const avatarPath = window.tradeCurrentProfile?.avatar_path;
    if (!avatarPath) return;
    const { data, error } = await db.storage.from('trade-perfis').createSignedUrl(avatarPath, 3600);
    if (error) {
      console.warn('Não foi possível carregar a foto de perfil do Financeiro:', error);
      return;
    }
    PERFIS.financeiro.photo = data.signedUrl;
    App.refreshHeader();
  }

  async function loadFinanceData() {
    state.loading = true;
    state.error = null;
    window.tradeFinanceStatus = 'loading';
    try {
      await loadCatalogFilters();
      const rows = await fetchAll(() => db.from('v_trade_negotiations')
        .select('id,code,supplier_id,supplier_name,brand_name,commercial_group,classification,commercial_groups,classifications,modality,period_months,details,renewed_from_negotiation_id,action_type,description,negotiation_date,reference_month,amount,payment_result,finance_notes,validated_by,validated_at,validated_by_name')
        .order('reference_month', { ascending: false })
        .order('negotiation_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true }));

      const ids = rows.map(row => row.id);
      const [events, attachments, storeLinks] = ids.length ? await Promise.all([
        fetchAllForIds(ids, batch => db.from('finance_validation_events')
          .select('id,negotiation_id,previous_result,new_result,notes,actor_id,occurred_at')
          .in('negotiation_id', batch)
          .order('occurred_at', { ascending: false })
          .order('id', { ascending: true })),
        fetchAllForIds(ids, batch => db.from('validation_attachments')
          .select('id,negotiation_id,bucket_id,object_path,original_filename,content_type,file_size_bytes,uploaded_by,uploaded_at')
          .in('negotiation_id', batch)
          .order('uploaded_at', { ascending: false })
          .order('id', { ascending: true })),
        fetchAllForIds(ids, batch => db.from('negotiation_commercial_stores')
          .select('negotiation_id,commercial_store_id')
          .in('negotiation_id', batch)
          .order('negotiation_id').order('commercial_store_id'))
      ]) : [[], [], []];

      const storeIds = [...new Set(storeLinks.map(link => link.commercial_store_id).filter(Boolean))];
      const storeRows = storeIds.length ? await fetchAllForIds(storeIds, batch => db.from('commercial_stores')
        .select('id,nickname,commercial_group_id,uf,legal_name,is_active,commercial_group:commercial_groups(id,code,name)')
        .in('id', batch).order('nickname')) : [];
      const storesById = new Map(storeRows.map(store => [store.id, store]));
      const storesByNegotiation = new Map();
      storeLinks.forEach(link => {
        const store = storesById.get(link.commercial_store_id);
        if (!store) return;
        const list = storesByNegotiation.get(link.negotiation_id) || [];
        list.push(store);
        storesByNegotiation.set(link.negotiation_id, list);
      });

      const actorIds = [...new Set(events.map(event => event.actor_id).filter(Boolean))];
      const profiles = actorIds.length
        ? await fetchAllForIds(actorIds, batch => db.from('profiles').select('id,full_name').in('id', batch).order('id'))
        : [];
      const names = new Map(profiles.map(profile => [profile.id, profile.full_name]));

      state.rows = rows.map(row => normalizeRow(row, storesByNegotiation.get(row.id) || []));
      state.events = events.map(event => ({
        ...event,
        actor_name: names.get(event.actor_id) || 'Usuário do Financeiro',
        previous_label: paymentLabel[event.previous_result] || event.previous_result,
        new_label: paymentLabel[event.new_result] || event.new_result
      }));
      state.attachments = attachments;
      state.loaded = true;
      NEG.splice(0, NEG.length, ...state.rows);
      LOG.splice(0, LOG.length, ...state.events.map(event => ({
        w: new Date(event.occurred_at).toLocaleString('pt-BR'),
        u: event.actor_name,
        t: `${event.previous_label} → ${event.new_label} · ${state.rows.find(row => row.id === event.negotiation_id)?.fab || 'Negociação'}`
      })));
      window.tradeFinanceStatus = 'initialized';
      console.info('TRADE CONTROL: Financeiro conectado ao Supabase.', {
        total: state.rows.length,
        pending: state.rows.filter(row => row.payment_result === 'pending').length,
        confirmed: state.rows.filter(row => row.payment_result === 'confirmed').length,
        notLocated: state.rows.filter(row => row.payment_result === 'not_located').length,
        events: state.events.length,
        attachments: state.attachments.length
      });
      App.go();
      return state.rows;
    } catch (error) {
      state.error = error;
      state.loaded = false;
      state.rows = [];
      state.events = [];
      state.attachments = [];
      NEG.splice(0, NEG.length);
      LOG.splice(0, LOG.length);
      window.tradeFinanceStatus = 'error';
      console.error('TRADE CONTROL: erro ao carregar Financeiro do Supabase.', error);
      App.go();
      return [];
    } finally {
      state.loading = false;
    }
  }

  function matchesFinanceQuickSearch(row) {
    const query = normalizeFilterValue(S.q);
    const searchable = normalizeFilterValue([row.marca, ...(row.pix_names || [])].join(' '));
    return !query || searchable.includes(query);
  }

  function filteredRows(tab) {
    const allowed = tab === 'confirmadas' ? ['confirmed']
      : tab === 'nao_localizados' ? ['not_located'] : ['pending'];
    return filterRows(state.rows).filter(row =>
      allowed.includes(row.payment_result) && matchesFinanceQuickSearch(row)
    );
  }

  function statusPill(result) {
    const key = paymentStatus[result] || 'aguardando';
    return badge(key);
  }

  function attachmentRows(negotiationId) {
    return state.attachments.filter(item => item.negotiation_id === negotiationId);
  }

  function storeDetailsControl(stores, modality) {
    if (modality !== 'farmarcas') return '';
    const items = stores || [];
    const content = items.length ? items.map(store => `
      <div class="trade-store-detail-row">
        <span class="trade-store-detail-name"><b>${esc(store.nickname)}</b><small>${esc(store.commercial_group?.name || 'Grupo não localizado')} · ${esc(store.uf)}${store.is_active ? '' : ' · Cadastro inativo'}</small></span>
        <span class="trade-store-detail-legal">${esc(store.legal_name)}</span>
      </div>`).join('') : '<div class="trade-store-empty">Nenhuma loja específica vinculada a esta negociação.</div>';
    return `<details class="trade-store-details"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M8 21v-7h8v7M8 10h.01M16 10h.01"/></svg><span>Lojas</span><b>${items.length}</b><i>${items.length === 1 ? 'vinculada' : 'vinculadas'}</i></summary><div class="trade-store-detail-panel">${content}</div></details>`;
  }

  function detailBody(row) {
    const files = attachmentRows(row.id);
    return `
      <div class="detail-hero">
        <div><span class="detail-eyebrow">IDENTIFICAÇÃO PIX · ${modalityLabel(row.modalidade)}</span><h2 class="finance-pix-name">${esc(pixDisplayName(row))}</h2><p>Fornecedor / fabricante: ${esc(row.fab)} · ${esc(row.marca || 'Marca/linha não informada')} · ${esc(row.acao)}</p></div>
        <div>${statusPill(row.payment_result)}</div>
      </div>
      <div class="detail-kpis two"><div><small>Valor integral negociado</small><b>${BRL(row.valor)}</b></div><div><small>Data da negociação</small><b>${DT(row.negotiation_date)}</b></div></div>
      ${storeDetailsControl(row.lojas, row.modalidade)}
      <div class="detail-section"><h4>Informações da negociação</h4><div class="detail-grid">
        <div><small>Fornecedor / fabricante</small><b>${esc(row.fab)}</b></div>
        <div><small>Grupos</small><b>${esc(row.grupos.join(' · ') || '—')}</b></div>
        <div><small>Classificações</small><b>${esc(row.classes.join(' · ') || '—')}</b></div>
        ${row.period_months ? `<div><small>Período da negociação</small><b>${row.period_months} ${row.period_months === 1 ? 'mês' : 'meses'} · ${periodProgressLabel(row)}</b></div>` : ''}
        ${row.details ? `<div class="wide"><small>Detalhes da negociação</small><b>${esc(row.details)}</b></div>` : ''}
        <div><small>Mês de referência</small><b>${MES(row.mes)}</b></div>
        <div class="wide"><small>Identificações PIX cadastradas para este fornecedor</small><b>${row.pix_names.length ? row.pix_names.map(esc).join(' · ') : 'Nenhuma identificação PIX cadastrada'}</b></div>
        ${row.validated_at ? `<div><small>Conferido em (data/hora da validação)</small><b>${new Date(row.validated_at).toLocaleString('pt-BR')}</b></div>` : ''}
        ${row.validated_by_name ? `<div><small>Conferido por</small><b>${esc(row.validated_by_name)}</b></div>` : ''}
      </div></div>
      ${row.finance_notes ? `<div class="note"><b>Observações da conferência:</b><br>${esc(row.finance_notes)}</div>` : ''}
      <div class="detail-section"><h4>Comprovantes anexados</h4><div id="financeAttachmentLinks">${files.length ? files.map(file => `<div class="detail-inline"><span>${esc(file.original_filename)}</span><span>${(file.file_size_bytes / 1024 / 1024).toFixed(2)} MB</span><span>Preparando acesso seguro…</span></div>`).join('') : '<div class="note">Nenhum comprovante anexado.</div>'}</div></div>
      <div class="note">A data/hora acima registra a conferência no sistema. Não representa a data do pagamento. O valor é sempre validado integralmente.</div>`;
  }

  A.currentFinRows = [];
  A.financeDetailsFromList = index => {
    const row = A.currentFinRows[index];
    if (row) A.financeDetails(row.id);
  };
  A.financeDetails = async id => {
    const row = state.rows.find(item => item.id === id);
    if (!row) return;
    const modal = App.modal(App.lionTitle('Detalhes da negociação','Informações comerciais e conferência financeira.'), detailBody(row),
      '<button class="btn gh" onclick="this.closest(\'.md\').remove()">Fechar</button>', 'detail-modal');
    const container = modal.querySelector('#financeAttachmentLinks');
    if (!container) return;
    const files = attachmentRows(id);
    if (!files.length) return;
    const links = await Promise.all(files.map(async file => {
      const { data, error } = await db.storage.from('trade-comprovantes').createSignedUrl(file.object_path, 300);
      return error ? `<div class="detail-inline"><b>${esc(file.original_filename)}</b><span>Não foi possível abrir o arquivo.</span></div>`
        : `<div class="detail-inline"><b>${esc(file.original_filename)}</b><a href="${esc(data.signedUrl)}" target="_blank" rel="noopener">Abrir comprovante</a></div>`;
    }));
    if (container.isConnected) container.innerHTML = links.join('');
  };

  A.conf = id => {
    const row = state.rows.find(item => item.id === id);
    if (!row) return;
    const revising = row.payment_result !== 'pending';
    const body = `
      <div class="detail-hero compact"><div><span class="detail-eyebrow">CONFERÊNCIA FINANCEIRA · IDENTIFICAÇÃO PIX</span><h2 class="finance-pix-name">${esc(pixDisplayName(row))}</h2><p>Fornecedor / fabricante: ${esc(row.fab)} · ${esc(row.marca || 'Marca/linha não informada')} · ${esc(row.acao)}</p></div>${statusPill(row.payment_result)}</div>
      <div class="detail-kpis two"><div><small>Valor integral negociado</small><b>${BRL(row.valor)}</b></div><div><small>Competência</small><b>${MES(row.mes)}</b></div></div>
      ${field(revising ? 'Novo resultado da conferência' : 'Resultado da conferência', `<select id="financeResult" required><option value="confirmed"${row.payment_result === 'confirmed' ? ' selected' : ''}>Pagamento confirmado</option><option value="not_located"${row.payment_result === 'not_located' ? ' selected' : ''}>Pagamento não localizado</option></select>`)}
      ${field('Observações (opcional)', '<textarea id="financeNotes" rows="3" maxlength="2000" placeholder="Registre uma informação útil para auditoria, se necessário."></textarea>')}
      ${field('Comprovante (opcional)', '<input id="financeProof" type="file" accept="application/pdf,image/jpeg,image/png">')}
      <p class="form-hint">Não informe valor recebido nem data do pagamento. A conferência considera o valor integral da negociação. A data e o responsável pela validação serão registrados automaticamente pelo sistema.</p>
      ${revising ? '<div class="note">Esta alteração ficará registrada no histórico de conferências, incluindo o resultado anterior.</div>' : ''}`;
    const modal = App.modal(App.lionTitle(revising ? 'Revisar conferência' : 'Conferir pagamento','Validação integral da negociação.'), body,
      `<button class="btn gh" onclick="this.closest('.md').remove()">Cancelar</button><button class="btn gold" id="financeSaveResult" onclick="A.saveConference('${id}')">${revising ? 'Registrar revisão' : 'Registrar resultado'}</button>`);
    modal.dataset.negotiationId = id;
  };

  A.saveConference = async id => {
    const button = document.getElementById('financeSaveResult');
    const result = text(document.getElementById('financeResult')?.value);
    const notes = text(document.getElementById('financeNotes')?.value);
    const file = document.getElementById('financeProof')?.files?.[0] || null;
    const actorId = currentUserId();
    if (!actorId) { toast('Não foi possível identificar a sessão do Financeiro. Entre novamente.'); return; }
    if (!['confirmed', 'not_located'].includes(result)) { toast('Selecione um resultado válido.'); return; }
    if (notes.length > 2000) { toast('As observações devem ter no máximo 2.000 caracteres.'); return; }
    if (file) {
      const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
      if (!allowed.includes(file.type)) { toast('O comprovante deve estar em PDF, JPG ou PNG.'); return; }
      if (file.size <= 0 || file.size > 15 * 1024 * 1024) { toast('O comprovante deve ter até 15 MB.'); return; }
    }
    if (button) { button.disabled = true; button.textContent = 'Registrando…'; }
    let attachmentSaved = false;
    try {
      // O upload é opcional. Os arquivos ficam privados e vinculados à negociação.
      if (file) {
        const safeName = escapeFileName(file.name);
        const unique = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const objectPath = `negociacoes/${id}/${unique}-${safeName}`;
        const { error: uploadError } = await db.storage.from('trade-comprovantes').upload(objectPath, file, {
          cacheControl: '3600', upsert: false, contentType: file.type
        });
        if (uploadError) throw new Error(`Falha ao enviar comprovante: ${uploadError.message}`);
        const { error: metadataError } = await db.from('validation_attachments').insert({
          negotiation_id: id,
          bucket_id: 'trade-comprovantes',
          object_path: objectPath,
          original_filename: file.name,
          content_type: file.type,
          file_size_bytes: file.size,
          uploaded_by: actorId
        });
        if (metadataError) throw new Error(`O arquivo foi enviado, mas não foi possível registrar seus dados: ${metadataError.message}. Avise o Administrador Trade para conferência do arquivo.`);
        attachmentSaved = true;
      }

      const { error } = await db.rpc('finance_set_payment_result', {
        p_negotiation_id: id,
        p_result: result,
        p_notes: notes || null
      });
      if (error) throw error;

      document.querySelector('.md:last-of-type')?.remove();
      toast(result === 'confirmed' ? 'Pagamento integral confirmado.' : 'Pagamento marcado como não localizado.');
      await loadFinanceData();
    } catch (error) {
      console.error('TRADE CONTROL: falha ao registrar validação financeira.', error);
      toast(error.message || 'Não foi possível registrar a conferência.');
      if (button) { button.disabled = false; button.textContent = 'Tentar novamente'; }
      if (attachmentSaved) {
        console.warn('O comprovante foi vinculado à negociação, mas o resultado financeiro ainda não foi confirmado. Tente novamente sem reenviar o arquivo.');
      }
    }
  };

  A.historyDetails = index => {
    const event = state.currentEvents[index];
    if (!event) return;
    App.modal(App.lionTitle('Detalhes da conferência','Histórico e rastreabilidade financeira.'), `
      <div class="detail-hero"><div><span class="detail-eyebrow">REGISTRO FINANCEIRO</span><h2>${esc(event.new_label)}</h2><p>${esc(event.negotiation_label || 'Negociação')}${event.supplier_label ? ` · Fornecedor: ${esc(event.supplier_label)}` : ''}</p></div></div>
      <div class="detail-grid"><div><small>Responsável</small><b>${esc(event.actor_name)}</b></div><div><small>Data e horário da validação</small><b>${new Date(event.occurred_at).toLocaleString('pt-BR')}</b></div><div><small>Resultado anterior</small><b>${esc(event.previous_label)}</b></div><div><small>Novo resultado</small><b>${esc(event.new_label)}</b></div><div class="wide"><small>Observações</small><b>${esc(event.notes || 'Nenhuma observação registrada.')}</b></div></div>
      <div class="note">Registro somente para consulta. A trilha de auditoria é preservada pelo banco de dados.</div>`);
  };

  function renderConference(tab) {
    const rowsForMetrics = () => filteredRows(tab);
    const metricsHtml = () => {
      const filtered = rowsForMetrics();
      const pending = filtered.filter(row => row.payment_result === 'pending');
      const confirmed = filtered.filter(row => row.payment_result === 'confirmed');
      return `<div class="k">${kp('Negociações no filtro', filtered.length, 'registros encontrados', 'hero')}${kp('Valor total negociado', BRL(sum(filtered, row => row.valor)), 'considerando os filtros selecionados')}${kp('Valor confirmado', BRL(sum(confirmed, row => row.valor)), `${confirmed.length} negociações confirmadas`)}${kp('Valor aguardando', BRL(sum(pending, row => row.valor)), `${pending.length} aguardando validação`)}</div>`;
    };
    S.onQueryChange = () => {
      const target = $('#financeMetrics');
      if (target) target.innerHTML = metricsHtml();
    };
    S.fn = () => {
      A.currentFinRows = filteredRows(tab);
      const footer = `<tr class="table-total-row"><td colspan="5"><b>Total exibido · ${A.currentFinRows.length} negociações</b></td><td class="n"><b>${BRL(sum(A.currentFinRows, row => row.valor))}</b></td><td colspan="2"></td></tr>`;
      const table = tbl([
        ['Identificação PIX / fornecedor', row => `<b class="finance-pix-name">${esc(pixDisplayName(row))}</b><small>Fornecedor: ${esc(row.fab)}</small>`],
        ['Marca / linha', row => esc(row.marca || '—')],
        ['Grupos', row => `<span class="trade-association-summary" title="${esc(row.grupos.join(' · '))}">${esc(compactLinkedNames(row.grupos))}</span>`],
        ['Mês ref.', row => MES(row.mes)],
        ['Data da negociação', row => DT(row.negotiation_date)],
        ['Valor integral', row => BRL(row.valor), 'n'],
        ['Situação', row => statusPill(row.payment_result)],
        ['', row => `<button class="btn gold sm" onclick="event.stopPropagation();A.conf('${row.id}')">${row.payment_result === 'pending' ? 'Conferir' : 'Revisar'}</button>`]
      ], A.currentFinRows, state.error ? 'Não foi possível carregar os dados financeiros. Atualize a página e tente novamente.' : (state.loaded ? 'Nenhuma negociação encontrada para os filtros selecionados.' : 'Carregando negociações do banco…'), 'A.financeDetailsFromList', footer);
      return table;
    };
    const result = filterBar(false) + `<div id="financeMetrics">${metricsHtml()}</div><div class="c table-card">${search('Buscar por identificação PIX ou marca')}<div id="tb">${S.fn()}</div></div>`;
    return result;
  }

  function renderHistory() {
    state.currentEvents = state.events.map(event => {
      const linkedRow = state.rows.find(row => row.id === event.negotiation_id);
      return {
        ...event,
        negotiation_label: linkedRow ? pixDisplayName(linkedRow) : 'Negociação histórica',
        supplier_label: linkedRow?.fab || '',
        brand_label: linkedRow?.marca || ''
      };
    });
    return card('Histórico de conferências', 'Cada mudança de resultado registra responsável, horário e situação anterior.',
      tbl([
        ['Data e horário', event => new Date(event.occurred_at).toLocaleString('pt-BR')],
        ['Responsável', event => `<b>${esc(event.actor_name)}</b>`],
        ['Identificação PIX', event => `<b>${esc(event.negotiation_label)}</b>${event.supplier_label ? `<small>Fornecedor: ${esc(event.supplier_label)}${event.brand_label ? ` · ${esc(event.brand_label)}` : ''}</small>` : ''}`],
        ['Resultado', event => esc(`${event.previous_label} → ${event.new_label}`)]
      ], state.currentEvents, state.loaded ? 'Nenhuma conferência registrada até o momento.' : 'Carregando histórico…', 'A.historyDetails'));
  }

  A.renderFinSettings = () => {
    const profile = window.tradeCurrentProfile || {};
    const name = profile.full_name || window.tradeCurrentUser?.email || 'Usuário Financeiro';
    return `<div class="settings-layout"><section class="c settings-card"><div class="section-head"><div><h3>Meu perfil</h3><p>Personalize como seu nome aparece no Trade Control</p></div></div><form id="profileForm" onsubmit="event.preventDefault();A.saveFinanceProfile(this)"><div class="profile-editor"><div class="avatar avatar-large" id="profilePreview">${esc(name.slice(0,1).toUpperCase())}</div><label class="upload-control">Adicionar / trocar foto<input type="file" name="profilePhoto" accept="image/jpeg,image/png,image/webp" onchange="A.previewFinPhoto(this)"></label></div><div class="settings-fields"><label>Nome de exibição<input name="displayName" value="${esc(profile.full_name || '')}" required maxlength="120"></label></div><button class="btn gold" type="submit">Salvar perfil</button></form></section><div class="c settings-card subtle-card"><b>Permissões da área Financeiro</b><p>Você pode consultar negociações, validar pagamentos pelo valor integral e anexar comprovantes. O controle de cadastros e permissões fica reservado ao Administrador Trade.</p></div></div>`;
  };
  A.previewFinPhoto = input => {
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast('Escolha JPG, PNG ou WebP de até 5 MB.'); input.value = ''; return;
    }
    const reader = new FileReader();
    reader.onload = () => { const preview = $('#profilePreview'); if (preview) preview.innerHTML = `<img src="${reader.result}" alt="Prévia da foto">`; };
    reader.readAsDataURL(file);
  };
  A.saveFinanceProfile = async form => {
    const id = currentUserId();
    const fullName = text(form.querySelector('[name="displayName"]')?.value);
    const file = form.querySelector('[name="profilePhoto"]')?.files?.[0] || null;
    if (!id || !fullName) { toast('Informe um nome de exibição válido.'); return; }
    try {
      const changes = { full_name: fullName };
      if (file) {
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `${id}/perfil-${Date.now()}.${ext}`;
        const { error: uploadError } = await db.storage.from('trade-perfis').upload(path, file, { upsert: false, contentType: file.type });
        if (uploadError) throw uploadError;
        changes.avatar_path = path;
      }
      const { data, error } = await db.from('profiles').update(changes).eq('id', id).select('id,full_name,username,role,is_active,avatar_path').single();
      if (error) throw error;
      window.tradeCurrentProfile = data;
      PERFIS.financeiro.name = data.full_name;
      if (data.avatar_path) {
        const { data: signed, error: signedError } = await db.storage.from('trade-perfis').createSignedUrl(data.avatar_path, 3600);
        if (!signedError) PERFIS.financeiro.photo = signed.signedUrl;
      }
      App.refreshHeader(); App.go(); toast('Perfil atualizado.');
    } catch (error) {
      console.error('Erro ao atualizar perfil Financeiro:', error);
      toast(error.message || 'Não foi possível atualizar o perfil.');
    }
  };

  // O núcleo já inicia Financeiro sem dados demonstrativos; os registros abaixo
  // serão preenchidos exclusivamente pelas consultas ao Supabase.
  PERFIS.financeiro.name = window.tradeCurrentProfile?.full_name || window.tradeCurrentUser?.email || 'Financeiro';

  App.init({
    title: 'Trade Control · Financeiro',
    role: 'Financeiro · Conferência',
    roleKey: 'financeiro',
    user: 'Financeiro',
    nav: [
      { id: 'conf', label: 'Conferência', icon: 'conf' },
      { id: 'hist', label: 'Histórico', icon: 'hist' }
    ],
    pages: {
      conf: {
        title: 'Conferência de pagamentos',
        sub: 'Confirme os pagamentos integrais e consulte as situações pendentes',
        tabs: [['aguardando', 'Aguardando'], ['confirmadas', 'Confirmadas'], ['nao_localizados', 'Não localizados']],
        render: renderConference
      },
      hist: {
        title: 'Histórico de conferências',
        sub: 'Consulte as validações e revisões registradas',
        render: renderHistory
      },
      settings: {
        title: 'Configurações',
        sub: 'Informações do seu perfil',
        render: () => A.renderFinSettings()
      }
    }
  });

  // App.init acrescenta Configurações automaticamente ao perfil Financeiro.
  window.TradeFinance = {
    getState: () => ({
      rows: state.rows,
      events: state.events,
      attachments: state.attachments,
      loaded: state.loaded,
      loading: state.loading,
      error: state.error
    }),
    reload: loadFinanceData
  };
  window.tradeFinanceStatus = 'loading';
  loadFinanceAvatar();
  loadFinanceData().finally(() => App.watchNotificationChanges(loadFinanceData));
})();
