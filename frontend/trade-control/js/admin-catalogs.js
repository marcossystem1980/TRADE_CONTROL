/* TRADE CONTROL — Integração real dos cadastros do Administrador Trade.
   Requer Auth validado por page-boot.js e cliente window.tradeSupabase.
   Não executa exclusão física: cadastros são desativados para preservar vínculos. */
(() => {
  'use strict';

  const db = window.tradeSupabase;
  const state = {
    suppliers: [],
    pix: [],
    brands: [],
    groups: [],
    stores: [],
    storesTableReady: false,
    classifications: [],
    actions: [],
    loaded: false,
    error: null
  };

  const $id = (id) => document.getElementById(id);
  const roleUserId = () => window.tradeCurrentUser?.id;
  const txt = (value) => String(value ?? '').trim();
  const safe = (value) => esc(value ?? '');
  const activeText = (active) => active ? '<span class="b ok">Ativo</span>' : '<span class="b info">Inativo</span>';
  const partnerText = (type) => ({ manufacturer: 'Fabricante', supplier: 'Fornecedor', both: 'Fabricante e fornecedor' }[type] || type || '—');
  const tableByType = {
    fab: 'suppliers',
    pix: 'supplier_pix_identifications',
    marcas: 'brands',
    lojas: 'commercial_stores',
    acoes: 'action_types'
  };

  function notifyError(error, operation) {
    console.error(`TRADE CONTROL · ${operation}:`, error);
    if (error?.code === '23505') {
      toast('Já existe um cadastro com esse nome ou identificação.');
      return;
    }
    if (error?.code === '23503') {
      toast('Não foi possível concluir: existe um vínculo com outro cadastro.');
      return;
    }
    if (error?.code === '42501' || error?.code === 'PGRST301') {
      toast('Acesso não autorizado. Confira seu perfil e as políticas do banco.');
      return;
    }
    toast(error?.message || `Não foi possível ${operation.toLowerCase()}.`);
  }

  async function loadReadOnlyCatalogs() {
    const [groupsResult, classesResult, storesResult] = await Promise.all([
      db.from('commercial_groups').select('id,code,name,is_active,display_order').order('display_order'),
      db.from('classifications').select('id,code,name,is_active,display_order').order('display_order'),
      db.from('commercial_stores')
        .select('id,nickname,commercial_group_id,uf,legal_name,is_active,commercial_group:commercial_groups(id,code,name)')
        .order('nickname')
    ]);
    const failed = [groupsResult, classesResult, storesResult].find(result => result.error);
    if (failed) throw failed.error;

    // A Diretoria recebe somente os catálogos necessários para rotular os vínculos.
    // Não carrega identificações PIX nem catálogos de manutenção sem uso no painel.
    state.suppliers = [];
    state.pix = [];
    state.brands = [];
    state.actions = [];
    state.groups = groupsResult.data || [];
    state.classifications = classesResult.data || [];
    state.stores = storesResult.data || [];
    state.storesTableReady = true;
    state.loaded = true;
    state.error = null;
    syncFilterCatalogs();
    return state;
  }

  async function loadCatalogs() {
    const requests = await Promise.all([
      db.from('suppliers').select('id,display_name,legal_name,tax_id,partner_type,notes,is_active,created_at,updated_at').order('display_name'),
      db.from('supplier_pix_identifications').select('id,supplier_id,pix_display_name,notes,is_active,created_at,updated_at,supplier:suppliers(id,display_name)').order('pix_display_name'),
      db.from('brands').select('id,supplier_id,name,notes,is_active,created_at,updated_at,supplier:suppliers(id,display_name)').order('name'),
      db.from('commercial_groups').select('id,code,name,is_active,display_order').order('display_order'),
      db.from('classifications').select('id,code,name,is_active,display_order').order('display_order'),
      db.from('action_types').select('id,name,description,is_active,created_at,updated_at').order('name')
    ]);

    const labels = ['fabricantes e fornecedores', 'identificações PIX', 'marcas e linhas', 'grupos comerciais', 'classificações', 'tipos de ações'];
    const errors = requests.map((result, index) => result.error ? { label: labels[index], error: result.error } : null).filter(Boolean);
    if (errors.length) {
      console.error('Falha ao carregar catálogos:', errors);
      throw new Error(`Falha ao carregar ${errors.map(item => item.label).join(', ')}. Confira as permissões RLS.`);
    }

    const storesResult = await db.from('commercial_stores')
      .select('id,nickname,commercial_group_id,uf,legal_name,is_active,created_at,updated_at,commercial_group:commercial_groups(id,code,name)')
      .order('nickname');
    const storesTableMissing = storesResult.error && ['42P01', 'PGRST205'].includes(storesResult.error.code);
    if (storesResult.error && !storesTableMissing) {
      console.error('Falha ao carregar Lojas:', storesResult.error);
      throw new Error('Falha ao carregar Lojas. Confira a migração e as permissões RLS.');
    }

    [state.suppliers, state.pix, state.brands, state.groups, state.classifications, state.actions] = requests.map(result => result.data || []);
    state.stores = storesResult.data || [];
    state.storesTableReady = !storesTableMissing;
    if (storesTableMissing) console.warn('TRADE CONTROL: a tabela commercial_stores ainda não foi criada. Os demais cadastros continuam disponíveis; aplique a migração V6.2.2 para habilitar Lojas.');
    state.loaded = true;
    state.error = null;
    syncFilterCatalogs();
    return state;
  }

  function syncFilterCatalogs() {
    // Alimenta apenas os filtros compartilhados. Os formulários usam diretamente
    // os registros tipados de state, sem listas legadas paralelas.
    CAD.grupos = state.groups.map(item => item.name);
    CAD.classes = state.classifications.map(item => item.name);
  }

  function rowsFor(type) {
    if (type === 'fab') return state.suppliers.map(item => ({
      ...item,
      name: item.display_name,
      meta: `${partnerText(item.partner_type)}${item.tax_id ? ' · CNPJ/CPF cadastrado' : ''}`,
      relation: state.pix.filter(pix => pix.supplier_id === item.id).length + ' identificação(ões) PIX'
    }));
    if (type === 'pix') return state.pix.map(item => ({
      ...item,
      name: item.pix_display_name,
      meta: `Fabricante: ${item.supplier?.display_name || 'Vínculo não localizado'}`,
      relation: item.supplier?.display_name || '—'
    }));
    if (type === 'marcas') return state.brands.map(item => ({
      ...item,
      name: item.name,
      meta: item.supplier?.display_name ? `Fabricante: ${item.supplier.display_name}` : 'Marca sem fabricante vinculado',
      relation: item.supplier?.display_name || 'Sem vínculo'
    }));
    if (type === 'grupos') return state.groups.map(item => ({ ...item, name: item.name, meta: `Código oficial: ${item.code}`, relation: 'Catálogo oficial' }));
    if (type === 'lojas') return state.stores.map(item => ({ ...item, name: item.nickname, meta: `${item.commercial_group?.name || 'Grupo não localizado'} · UF ${item.uf}`, relation: item.legal_name || 'Razão social não informada' }));
    if (type === 'classes') return state.classifications.map(item => ({ ...item, name: item.name, meta: `Código: ${item.code}`, relation: 'Catálogo oficial' }));
    return state.actions.map(item => ({ ...item, name: item.name, meta: item.description || 'Sem descrição', relation: 'Tipo de ação' }));
  }

  function renderTable(type, list) {
    const current = list || [];
    const heading = type === 'fab' ? 'Fabricante / fornecedor' : type === 'pix' ? 'Identificação PIX' : type === 'marcas' ? 'Marca / linha' : type === 'lojas' ? 'Apelido da loja' : 'Nome';
    A.currentCad = { type, items: current };
    return tbl([
      [heading, row => `<b>${safe(row.name)}</b><small>${safe(row.meta)}</small>`],
      ['Vínculo', row => safe(row.relation || '—')],
      ['Situação', row => activeText(row.is_active)],
      ['Ações', row => `<span class="table-action-hint">Ver detalhes <span>›</span></span>`]
    ], current, 'Nenhum cadastro encontrado.', 'A.cadDetailsFromList');
  }

  function searchRows(type) {
    const all = rowsFor(type);
    A.currentCad = { type, items: all };
    S.fn = () => {
      const query = txt(S.q).toLocaleLowerCase('pt-BR');
      const filtered = all.filter(item => !query || [item.name, item.meta, item.relation, item.tax_id, item.legal_name]
        .some(value => String(value ?? '').toLocaleLowerCase('pt-BR').includes(query)));
      return renderTable(type, filtered);
    };
    return `<div class="c table-card">${search('Buscar por nome, vínculo ou identificação')}<div id="tb">${S.fn()}</div></div>`;
  }

  A.getCad = (type) => rowsFor(type);
  A.cadRows = (type) => type === 'lojas' && !state.storesTableReady
    ? '<div class="c integration-notice"><strong>Cadastro de Lojas ainda não habilitado.</strong> Aplique primeiro a migração <code>202611240001_trade_commercial_stores.sql</code> no Supabase. Os demais cadastros permanecem disponíveis.</div>'
    : searchRows(type);
  A.cadDetailsFromList = (index) => {
    const item = A.currentCad?.items[index];
    if (item) A.cadDetails(A.currentCad.type, item);
  };

  A.cadDetails = (type, item) => {
    const fixed = type === 'grupos' || type === 'classes';
    const entityLabel = ({ fab: 'FABRICANTE / FORNECEDOR', pix: 'IDENTIFICAÇÃO PIX', marcas: 'MARCA / LINHA', grupos: 'GRUPO COMERCIAL', lojas: 'LOJA', classes: 'CLASSIFICAÇÃO', acoes: 'TIPO DE AÇÃO' })[type] || 'CADASTRO';
    let details = '';
    if (type === 'fab') {
      details = `<div class="detail-grid"><div><small>Nome jurídico</small><b>${safe(item.legal_name || 'Não informado')}</b></div><div><small>CNPJ / CPF</small><b>${safe(item.tax_id || 'Não informado')}</b></div><div><small>Tipo</small><b>${safe(partnerText(item.partner_type))}</b></div><div class="wide"><small>Identificações PIX vinculadas</small><div class="chip-wrap">${state.pix.filter(p => p.supplier_id === item.id).map(p => `<span class="chip">${safe(p.pix_display_name)}</span>`).join('') || 'Nenhuma identificação cadastrada'}</div></div><div class="wide"><small>Observações</small><b>${safe(item.notes || '—')}</b></div></div>`;
    } else if (type === 'pix') {
      details = `<div class="detail-grid"><div><small>Fabricante / fornecedor</small><b>${safe(item.supplier?.display_name || '—')}</b></div><div class="wide"><small>Observações</small><b>${safe(item.notes || '—')}</b></div></div>`;
    } else if (type === 'marcas') {
      details = `<div class="detail-grid"><div><small>Fabricante vinculado</small><b>${safe(item.supplier?.display_name || 'Não vinculado')}</b></div><div class="wide"><small>Observações</small><b>${safe(item.notes || '—')}</b></div></div>`;
    } else if (type === 'grupos' || type === 'classes') {
      details = `<div class="detail-grid"><div><small>Código interno</small><b>${safe(item.code)}</b></div><div><small>Ordem de apresentação</small><b>${safe(item.display_order)}</b></div></div>`;
    } else if (type === 'lojas') {
      details = `<div class="detail-grid"><div><small>Grupo da loja</small><b>${safe(item.commercial_group?.name || '—')}</b></div><div><small>UF</small><b>${safe(item.uf)}</b></div><div class="wide"><small>Razão social</small><b>${safe(item.legal_name)}</b></div></div>`;
    } else {
      details = `<div class="detail-grid"><div class="wide"><small>Descrição</small><b>${safe(item.description || '—')}</b></div></div>`;
    }
    const actions = fixed
      ? '<div class="note">Este é um cadastro oficial do TRADE CONTROL. Grupos e classificações são mantidos conforme o padrão aprovado e não podem ser alterados nesta tela.</div>'
      : `<div class="detail-actions"><button class="btn gold" onclick="A.closeTop();A.editCad('${type}','${item.id}')">Editar cadastro</button>${item.is_active ? `<button class="btn danger" onclick="A.closeTop();A.removeCad('${type}','${item.id}')">Desativar cadastro</button>` : '<span class="form-hint">Cadastro inativo. Ele permanece no histórico.</span>'}</div>`;
    App.modal(App.lionTitle('Detalhes do cadastro', 'Informações e vínculos do cadastro.'), `<div class="detail-hero compact"><div><span class="detail-eyebrow">${entityLabel}</span><h2>${safe(item.name)}</h2><p>${safe(item.meta)}</p></div><div>${activeText(item.is_active)}</div></div>${details}${actions}`, '<button class="btn gh" onclick="this.closest(\'.md\').remove()">Fechar</button>', 'detail-modal');
  };

  function supplierOptions(selected = '') {
    const eligible = state.suppliers.filter(item => item.is_active || item.id === selected);
    return `<option value="">${eligible.length ? 'Selecione o fabricante' : 'Cadastre um fabricante primeiro'}</option>` + eligible.map(item => `<option value="${safe(item.id)}" ${item.id === selected ? 'selected' : ''}>${safe(item.display_name)}${item.is_active ? '' : ' (inativo)'}</option>`).join('');
  }

  const brazilStates = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
  function storeGroupOptions(selected = '') {
    const groups = state.groups.filter(item => item.is_active || item.id === selected);
    return `<option value="">Selecione o grupo</option>` + groups.map(item => `<option value="${safe(item.id)}" ${item.id === selected ? 'selected' : ''}>${safe(item.name)}</option>`).join('');
  }
  function ufOptions(selected = '') {
    return `<option value="">Selecione a UF</option>` + brazilStates.map(uf => `<option value="${uf}" ${uf === selected ? 'selected' : ''}>${uf}</option>`).join('');
  }

  function formBody(type, item = null) {
    if (type === 'fab') return [
      field('Nome de exibição *', `<input id="catalogName" maxlength="160" required value="${safe(item?.display_name)}" placeholder="Nome do fabricante ou fornecedor">`),
      field('Razão social', `<input id="catalogLegalName" maxlength="180" value="${safe(item?.legal_name)}" placeholder="Razão social (opcional)">`),
      field('CNPJ / CPF', `<input id="catalogTaxId" maxlength="24" value="${safe(item?.tax_id)}" placeholder="Documento fiscal (opcional)">`),
      field('Tipo de parceiro', `<select id="catalogPartnerType"><option value="both" ${!item || item.partner_type === 'both' ? 'selected' : ''}>Fabricante e fornecedor</option><option value="manufacturer" ${item?.partner_type === 'manufacturer' ? 'selected' : ''}>Fabricante</option><option value="supplier" ${item?.partner_type === 'supplier' ? 'selected' : ''}>Fornecedor</option></select>`),
      field('Observações', `<textarea id="catalogNotes" rows="3" maxlength="1000" placeholder="Informações adicionais">${safe(item?.notes)}</textarea>`)
    ].join('');

    if (type === 'pix') return [
      field('Fabricante / fornecedor *', `<select id="catalogSupplier" required>${supplierOptions(item?.supplier_id || '')}</select>`),
      field('Nome que aparece no PIX *', `<input id="catalogName" maxlength="180" required value="${safe(item?.pix_display_name)}" placeholder="Identificação exibida no extrato">`),
      field('Observações', `<textarea id="catalogNotes" rows="3" maxlength="1000">${safe(item?.notes)}</textarea>`)
    ].join('');

    if (type === 'marcas') return [
      field('Nome da marca / linha *', `<input id="catalogName" maxlength="160" required value="${safe(item?.name)}" placeholder="Nome da marca">`),
      field('Fabricante vinculado', `<select id="catalogSupplier"><option value="">Sem vínculo (opcional)</option>${state.suppliers.filter(s => s.is_active || s.id === item?.supplier_id).map(s => `<option value="${safe(s.id)}" ${s.id === item?.supplier_id ? 'selected' : ''}>${safe(s.display_name)}${s.is_active ? '' : ' (inativo)'}</option>`).join('')}</select>`),
      field('Observações', `<textarea id="catalogNotes" rows="3" maxlength="1000">${safe(item?.notes)}</textarea>`)
    ].join('');

    if (type === 'lojas') return [
      field('Apelido da loja *', `<input id="storeNickname" maxlength="120" required value="${safe(item?.nickname)}" placeholder="Nome curto e exclusivo da loja">`),
      field('Grupo da loja *', `<select id="storeGroup" required>${storeGroupOptions(item?.commercial_group_id || '')}</select>`),
      field('UF *', `<select id="storeUf" required>${ufOptions(item?.uf || '')}</select>`),
      field('Razão social *', `<input id="storeLegalName" maxlength="180" required value="${safe(item?.legal_name)}" placeholder="Razão social da loja">`)
    ].join('');

    return [
      field('Nome do tipo de ação *', `<input id="catalogName" maxlength="120" required value="${safe(item?.name)}" placeholder="Ex.: Campanha regional">`),
      field('Descrição', `<textarea id="catalogDescription" rows="3" maxlength="500" placeholder="Descreva este tipo de ação">${safe(item?.description)}</textarea>`)
    ].join('');
  }

  function currentCadTab() {
    const [, tab] = String(location.hash || '').replace(/^#/, '').split('/');
    const allowed = new Set(['fab', 'pix', 'marcas', 'grupos', 'lojas', 'classes', 'acoes']);
    return allowed.has(tab) ? tab : 'fab';
  }

  A.new = () => {
    const type = currentCadTab();
    if (type === 'lojas' && !state.storesTableReady) { toast('Aplique a migração de Lojas no Supabase antes de cadastrar.'); return; }
    const names = { fab: 'fabricante ou fornecedor', pix: 'identificação PIX', marcas: 'marca ou linha', lojas: 'loja', acoes: 'tipo de ação' };
    if (type === 'grupos' || type === 'classes') {
      toast('Este catálogo é oficial e não recebe novos itens por esta tela.');
      return;
    }
    if (!names[type]) return;
    if (type === 'pix' && !state.suppliers.some(item => item.is_active)) {
      toast('Cadastre primeiro um fabricante ou fornecedor ativo.');
      return;
    }
    if (type === 'lojas' && !state.groups.some(item => item.is_active)) {
      toast('Não há grupos comerciais ativos para vincular a loja.');
      return;
    }
    App.modal(`Novo cadastro · ${names[type]}`, formBody(type),
      '<button class="btn gh" onclick="this.closest(\'.md\').remove()">Cancelar</button>' +
      `<button class="btn gold" id="catalogSaveButton" onclick="A.saveCatalog('${type}',null)">Cadastrar</button>`);
  };

  A.editCad = (type, id) => {
    if (type === 'lojas' && !state.storesTableReady) return toast('Aplique a migração de Lojas no Supabase antes de editar.');
    if (type === 'grupos' || type === 'classes') return toast('Grupos e classificações oficiais não podem ser alterados nesta tela.');
    const source = type === 'fab' ? state.suppliers : type === 'pix' ? state.pix : type === 'marcas' ? state.brands : type === 'lojas' ? state.stores : state.actions;
    const item = source.find(row => row.id === id);
    if (!item) return toast('Cadastro não encontrado. Atualize a lista e tente novamente.');
    App.modal('Editar cadastro', formBody(type, item),
      '<button class="btn gh" onclick="this.closest(\'.md\').remove()">Cancelar</button>' +
      `<button class="btn gold" id="catalogSaveButton" onclick="A.saveCatalog('${type}','${id}')">Salvar alterações</button>`);
  };

  A.saveCatalog = async (type, id) => {
    const button = $id('catalogSaveButton');
    if (button) { button.disabled = true; button.textContent = 'Salvando…'; }
    const userId = roleUserId();
    try {
      let table = tableByType[type];
      let payload = {};
      if (!table || !userId) throw new Error('Não foi possível identificar o cadastro ou o usuário autenticado.');

      if (type === 'fab') {
        const displayName = txt($id('catalogName')?.value);
        if (!displayName) throw new Error('Informe o nome do fabricante ou fornecedor.');
        payload = {
          display_name: displayName,
          legal_name: txt($id('catalogLegalName')?.value) || null,
          tax_id: txt($id('catalogTaxId')?.value) || null,
          partner_type: $id('catalogPartnerType')?.value || 'both',
          notes: txt($id('catalogNotes')?.value) || null
        };
        if (!id) payload.created_by = userId;
        else payload.updated_by = userId;
      } else if (type === 'pix') {
        payload = {
          supplier_id: $id('catalogSupplier')?.value,
          pix_display_name: txt($id('catalogName')?.value),
          notes: txt($id('catalogNotes')?.value) || null
        };
        if (!payload.supplier_id || !payload.pix_display_name) throw new Error('Selecione o fabricante e informe a identificação PIX.');
        if (!id) payload.created_by = userId;
      } else if (type === 'marcas') {
        payload = {
          name: txt($id('catalogName')?.value),
          supplier_id: $id('catalogSupplier')?.value || null,
          notes: txt($id('catalogNotes')?.value) || null
        };
        if (!payload.name) throw new Error('Informe o nome da marca ou linha.');
        if (!id) payload.created_by = userId;
      } else if (type === 'lojas') {
        payload = {
          nickname: txt($id('storeNickname')?.value),
          commercial_group_id: txt($id('storeGroup')?.value),
          uf: txt($id('storeUf')?.value),
          legal_name: txt($id('storeLegalName')?.value)
        };
        if (!payload.nickname || !payload.commercial_group_id || !payload.uf || !payload.legal_name) {
          throw new Error('Preencha apelido da loja, grupo, UF e razão social.');
        }
        if (!id) payload.created_by = userId;
        else payload.updated_by = userId;
      } else if (type === 'acoes') {
        payload = {
          name: txt($id('catalogName')?.value),
          description: txt($id('catalogDescription')?.value) || null
        };
        if (!payload.name) throw new Error('Informe o nome do tipo de ação.');
        if (!id) payload.created_by = userId;
      }

      const query = id
        ? db.from(table).update(payload).eq('id', id)
        : db.from(table).insert(payload);
      const { error } = await query;
      if (error) throw error;
      await loadCatalogs();
      A.closeTop();
      toast(id ? 'Cadastro atualizado no Supabase.' : 'Cadastro salvo no Supabase.');
      App.go();
    } catch (error) {
      notifyError(error, id ? 'atualizar cadastro' : 'salvar cadastro');
      if (button) { button.disabled = false; button.textContent = id ? 'Salvar alterações' : 'Cadastrar'; }
    }
  };

  A.removeCad = (type, id) => {
    if (type === 'lojas' && !state.storesTableReady) return toast('Aplique a migração de Lojas no Supabase antes de desativar.');
    if (!tableByType[type]) return toast('Este cadastro não pode ser desativado por esta tela.');
    const source = type === 'fab' ? state.suppliers : type === 'pix' ? state.pix : type === 'marcas' ? state.brands : type === 'lojas' ? state.stores : state.actions;
    const item = source.find(row => row.id === id);
    if (!item) return toast('Cadastro não encontrado.');
    const name = type === 'fab' ? item.display_name : type === 'pix' ? item.pix_display_name : type === 'lojas' ? item.nickname : item.name;
    App.modal('Desativar cadastro', `<div class="warning-panel"><b>Deseja desativar “${safe(name)}”?</b><span>O cadastro deixará de ser oferecido para novas operações, mas será preservado no banco e nos vínculos históricos. Nenhuma negociação será apagada.</span></div>`,
      '<button class="btn gh" onclick="this.closest(\'.md\').remove()">Cancelar</button>' +
      `<button class="btn danger" id="catalogDeactivateButton" onclick="A.deactivateCatalog('${type}','${id}')">Desativar cadastro</button>`);
  };

  A.deactivateCatalog = async (type, id) => {
    const button = $id('catalogDeactivateButton');
    if (button) { button.disabled = true; button.textContent = 'Desativando…'; }
    try {
      const { error } = await db.from(tableByType[type]).update({ is_active: false }).eq('id', id);
      if (error) throw error;
      await loadCatalogs();
      A.closeTop();
      toast('Cadastro desativado. Os vínculos foram preservados.');
      App.go();
    } catch (error) {
      notifyError(error, 'desativar cadastro');
      if (button) { button.disabled = false; button.textContent = 'Desativar cadastro'; }
    }
  };

  async function init() {
    const page = App.c?.roleKey;
    if (page !== 'admin') return;
    if (!db || !window.tradeCurrentUser?.id) throw new Error('A sessão administrativa não está disponível. Entre novamente.');
    try {
      await loadCatalogs();
      // Grupos e classificações são catálogos oficiais: a interface permite consulta, não edição.
      if (App.c?.pages?.cad) {
        App.c.pages.cad.acts = () => {
          const tab = location.hash.split('/')[1] || 'fab';
          return ['grupos', 'classes'].includes(tab) || (tab === 'lojas' && !state.storesTableReady)
            ? ''
            : '<button class="btn gold" onclick="A.new()">+ Novo cadastro</button>';
        };
      }
      App.go();
      window.tradeCatalogStatus = 'initialized';
      console.info('TRADE CONTROL: cadastros conectados ao Supabase.', {
        suppliers: state.suppliers.length,
        pix: state.pix.length,
        brands: state.brands.length,
        groups: state.groups.length,
        stores: state.stores.length,
        classifications: state.classifications.length,
        actions: state.actions.length
      });
    } catch (error) {
      state.error = error;
      window.tradeCatalogStatus = 'error';
      console.error('TRADE CONTROL: falha ao carregar cadastros reais.', error);
      toast(error?.message || 'Não foi possível carregar os cadastros do banco.');
      if (App.c?.pages?.cad) {
        App.c.pages.cad.acts = () => '';
      }
      App.go();
    }
  }

  async function initReadOnly() {
    if (App.c?.roleKey !== 'diretoria') return;
    if (!db || !window.tradeCurrentUser?.id) throw new Error('A sessão da Diretoria não está disponível. Entre novamente.');
    try {
      await loadReadOnlyCatalogs();
      window.tradeCatalogStatus = 'initialized';
      console.info('TRADE CONTROL: catálogos de consulta da Diretoria carregados.', {
        groups: state.groups.length,
        classifications: state.classifications.length,
        stores: state.stores.length
      });
    } catch (error) {
      state.error = error;
      state.loaded = false;
      window.tradeCatalogStatus = 'error';
      console.error('TRADE CONTROL: falha ao carregar catálogos de consulta da Diretoria.', error);
      throw error;
    }
  }

  if (App.c?.roleKey === 'diretoria') {
    // Interface da Diretoria é estritamente consultiva; ações de manutenção não são expostas.
    ['new','editCad','saveCatalog','removeCad','deactivateCatalog'].forEach(key => delete A[key]);
  }

  window.TradeAdminCatalogs = {
    init,
    initReadOnly,
    reload: async () => {
      if (App.c?.roleKey === 'diretoria') await loadReadOnlyCatalogs();
      else await loadCatalogs();
      App.go();
    },
    getState: () => state
  };
})();
