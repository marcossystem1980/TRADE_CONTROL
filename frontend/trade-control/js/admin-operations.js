/* TRADE CONTROL — Etapa 2: auditoria geral e exportações reais do ADM.
   Dependências: core.js, admin.js, admin-catalogs.js e admin-negotiations.js.
   Não usa bibliotecas externas; o XLSX é montado localmente em OOXML/ZIP. */
(() => {
  'use strict';

  const db = window.tradeSupabase;
  const exportBucket = 'trade-exportacoes';
  const xlsxMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const PAGE_SIZE = 40;
  const auditState = { rows: [], page: 0, total: 0, loaded: false, loading: false, error: null, filters: { entity: '', operation: '', from: '', to: '', search: '' }, actors: new Map() };
  const exportState = { rows: [], page: 0, total: 0, loaded: false, loading: false, error: null, busy: false };
  const $id = id => document.getElementById(id);
  const safe = value => esc(value ?? '');
  const localTimestamp = value => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
  };
  const monthStart = value => /^\d{4}-\d{2}$/.test(value || '') ? `${value}-01` : null;
  const monthLabel = value => {
    if (!value) return 'Competência não informada';
    const [year, month] = value.slice(0, 7).split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  };
  const entityLabels = {
    suppliers: 'Fabricantes e fornecedores', supplier_pix_identifications: 'Identificações PIX', brands: 'Marcas',
    commercial_groups: 'Grupos comerciais', classifications: 'Classificações', action_types: 'Tipos de ações',
    negotiations: 'Negociações', unidentified_pix_occurrences: 'Ocorrências PIX',
    legacy_record_interpretations: 'Interpretações históricas', negotiation_commercial_groups: 'Vínculos de grupos',
    negotiation_classifications: 'Vínculos de classificações', commercial_stores: 'Lojas',
    negotiation_commercial_stores: 'Vínculos de lojas', trade_export_history: 'Exportações do ADM',
    finance_validation_events: 'Conferências financeiras'
  };
  const operationLabels = { INSERT: 'Inclusão', UPDATE: 'Alteração', DELETE: 'Remoção', VALIDATION: 'Conferência' };
  const resultLabels = { pending: 'Aguardando conferência', confirmed: 'Pagamento confirmado', not_located: 'Pagamento não localizado' };

  async function fetchAll(makeQuery, pageSize = 1000) {
    const all = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await makeQuery().range(offset, offset + pageSize - 1);
      if (error) throw error;
      const batch = data || [];
      all.push(...batch);
      if (batch.length < pageSize) break;
    }
    return all;
  }

  async function fetchAllForIds(ids, makeQuery, batchSize = 200) {
    const unique = [...new Set((ids || []).filter(Boolean))];
    const all = [];
    for (let i = 0; i < unique.length; i += batchSize) {
      const batch = unique.slice(i, i + batchSize);
      all.push(...await fetchAll(() => makeQuery(batch)));
    }
    return all;
  }

  function auditFiltersHtml() {
    const f = auditState.filters;
    return `<section class="c audit-filter-card">
      <div class="audit-filter-grid">
        <label>Área / tabela<select id="auditEntity"><option value="">Todas</option>${Object.entries(entityLabels).map(([key,label]) => `<option value="${key}" ${f.entity===key?'selected':''}>${safe(label)}</option>`).join('')}</select></label>
        <label>Operação<select id="auditOperation"><option value="">Todas</option><option value="INSERT" ${f.operation==='INSERT'?'selected':''}>Inclusão</option><option value="UPDATE" ${f.operation==='UPDATE'?'selected':''}>Alteração</option><option value="DELETE" ${f.operation==='DELETE'?'selected':''}>Remoção</option><option value="VALIDATION" ${f.operation==='VALIDATION'?'selected':''}>Conferência</option></select></label>
        <label>De<input id="auditFrom" type="date" value="${safe(f.from)}"></label>
        <label>Até<input id="auditTo" type="date" value="${safe(f.to)}"></label>
        <label class="audit-search-field">Buscar registro<input id="auditSearch" type="search" maxlength="80" placeholder="Tabela, identificador ou negociação" value="${safe(f.search)}"></label>
        <div class="audit-filter-actions"><button class="btn gold" type="button" onclick="TradeAdminOperations.applyAuditFilters()">Aplicar filtros</button><button class="btn gh" type="button" onclick="TradeAdminOperations.clearAuditFilters()">Limpar</button></div>
      </div>
    </section>`;
  }

  function loadAuditPage() {
    if (auditState.loading) return;
    auditState.loading = true;
    auditState.error = null;
    const f = { ...auditState.filters };
    (async () => {
      try {
        // Datas do filtro representam dias no fuso local do navegador.
        // Converter os limites para ISO UTC evita perder eventos no início/fim do dia.
        const dateFilter = query => {
          if (f.from) {
            const fromUtc = new Date(`${f.from}T00:00:00`).toISOString();
            query = query.gte('occurred_at', fromUtc);
          }
          if (f.to) {
            const toUtc = new Date(`${f.to}T23:59:59.999`).toISOString();
            query = query.lte('occurred_at', toUtc);
          }
          return query;
        };
        const includeGeneral = !f.entity || f.entity !== 'finance_validation_events';
        const includeFinance = !f.entity || f.entity === 'finance_validation_events';
        const [generalRows, financeRows] = await Promise.all([
          includeGeneral ? fetchAll(() => {
            let query = db.from('audit_log').select('id,entity_table,entity_pk,operation,old_data,new_data,actor_id,occurred_at').order('occurred_at', { ascending: false }).order('id', { ascending: false });
            if (f.entity) query = query.eq('entity_table', f.entity);
            return dateFilter(query);
          }) : Promise.resolve([]),
          includeFinance ? fetchAll(() => dateFilter(db.from('finance_validation_events').select('id,negotiation_id,previous_result,new_result,notes,actor_id,occurred_at').order('occurred_at', { ascending: false }).order('id', { ascending: false }))) : Promise.resolve([])
        ]);
        const financeRowsMapped = financeRows.map(event => {
          const negotiation = NEG.find(row => row.id === event.negotiation_id);
          return {
            id: event.id,
            entity_table: 'finance_validation_events',
            entity_pk: event.negotiation_id,
            operation: 'VALIDATION',
            old_data: { result: event.previous_result },
            new_data: { result: event.new_result, notes: event.notes },
            actor_id: event.actor_id,
            occurred_at: event.occurred_at,
            negotiation_label: negotiation ? `${negotiation.fab}${negotiation.marca ? ` · ${negotiation.marca}` : ''}` : 'Negociação histórica',
            source: 'finance'
          };
        });
        let combined = [
          ...generalRows.map(row => ({ ...row, source: 'audit', negotiation_label: '' })),
          ...financeRowsMapped
        ];
        combined.sort((a,b) => String(b.occurred_at || '').localeCompare(String(a.occurred_at || '')) || String(b.id).localeCompare(String(a.id)));
        if (f.operation) combined = combined.filter(row => row.operation === f.operation);
        const search = String(f.search || '').trim().toLocaleLowerCase('pt-BR');
        if (search) combined = combined.filter(row => [row.entity_table, row.entity_pk, row.negotiation_label, row.operation, JSON.stringify(row.old_data || {}), JSON.stringify(row.new_data || {})].join(' ').toLocaleLowerCase('pt-BR').includes(search));
        const total = combined.length;
        const actorIds = [...new Set(combined.map(row => row.actor_id).filter(Boolean))];
        const profiles = actorIds.length ? await fetchAllForIds(actorIds, batch => db.from('profiles').select('id,full_name,username').in('id', batch)) : [];
        const actors = new Map(profiles.map(profile => [profile.id, profile.full_name || profile.username || 'Usuário sem nome']));
        auditState.actors = actors;
        auditState.total = total;
        auditState.rows = combined.slice(auditState.page * PAGE_SIZE, (auditState.page + 1) * PAGE_SIZE).map(row => ({ ...row, actor_name: actors.get(row.actor_id) || 'Sistema / usuário não identificado' }));
        auditState.loaded = true;
      } catch (error) {
        auditState.rows = [];
        auditState.total = 0;
        auditState.error = error;
        auditState.loaded = false;
        console.error('TRADE CONTROL · histórico geral de auditoria:', error);
      } finally {
        auditState.loading = false;
        if (location.hash.startsWith('#conf/hist')) App.go();
      }
    })();
  }

  function renderAudit() {
    if (!auditState.loaded && !auditState.loading && !auditState.error) loadAuditPage();
    if (auditState.loading || (!auditState.loaded && !auditState.error)) {
      return card('Histórico geral de alterações', 'Registros de auditoria gravados automaticamente pelo banco de dados.', '<div class="emp">Consultando o histórico no Supabase…</div>');
    }
    if (auditState.error) {
      return card('Histórico indisponível', 'Não foi possível consultar a tabela de auditoria.', `<div class="integration-notice"><b>Falha na consulta.</b> ${safe(auditState.error.message || 'Confira as permissões RLS da tabela audit_log.')}</div><button class="btn gh" onclick="TradeAdminOperations.reloadAudit()">Tentar novamente</button>`);
    }
    const start = auditState.total ? auditState.page * PAGE_SIZE + 1 : 0;
    const end = Math.min((auditState.page + 1) * PAGE_SIZE, auditState.total);
    const pager = `<div class="audit-pagination"><span>Exibindo ${start}–${end} de ${auditState.total.toLocaleString('pt-BR')} registros</span><div><button class="btn gh sm" ${auditState.page===0?'disabled':''} onclick="TradeAdminOperations.auditPage(-1)">Anterior</button><button class="btn gh sm" ${end>=auditState.total?'disabled':''} onclick="TradeAdminOperations.auditPage(1)">Próxima</button></div></div>`;
    const table = tbl([
      ['Data e horário', row => `<b>${safe(localTimestamp(row.occurred_at))}</b>`],
      ['Responsável', row => safe(row.actor_name)],
      ['Área', row => `<b>${safe(entityLabels[row.entity_table] || row.entity_table)}</b>${row.negotiation_label ? `<small>${safe(row.negotiation_label)}</small>` : ''}`],
      ['Operação', row => `<span class="b ${row.operation==='INSERT'?'ok':row.operation==='DELETE'?'bad':'info'}">${safe(operationLabels[row.operation] || row.operation)}</span>`],
      ['Registro', row => `<span class="audit-record-id">${safe(row.entity_pk)}</span>`],
      ['', () => '<span class="table-action-hint">Ver alterações <span>›</span></span>']
    ], auditState.rows, 'Nenhuma alteração encontrada para os filtros selecionados.', 'TradeAdminOperations.auditDetails');
    return `<div class="audit-heading"><div><b>Histórico geral de alterações</b><span>Rastreabilidade de cadastros, negociações, vínculos e operações administrativas.</span></div><span class="audit-count">${auditState.total.toLocaleString('pt-BR')} registros</span></div>${auditFiltersHtml()}<section class="c audit-table-card">${table}${pager}</section>`;
  }

  function detailValue(value) {
    if (value === undefined || value === null) return '<span class="audit-null">—</span>';
    const content = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
    return `<pre class="audit-json">${safe(content)}</pre>`;
  }

  function auditDetails(index) {
    const row = auditState.rows[index];
    if (!row) return;
    const keys = [...new Set([...Object.keys(row.old_data || {}), ...Object.keys(row.new_data || {})])].sort();
    const changes = keys.map(key => `<tr><td><b>${safe(key)}</b></td><td>${detailValue(row.old_data?.[key])}</td><td>${detailValue(row.new_data?.[key])}</td></tr>`).join('');
    App.modal(
      App.lionTitle('Detalhes da auditoria', `${safe(entityLabels[row.entity_table] || row.entity_table)} · ${safe(operationLabels[row.operation] || row.operation)}`),
      `<div class="audit-detail-meta"><div><small>Data e horário</small><b>${safe(localTimestamp(row.occurred_at))}</b></div><div><small>Responsável</small><b>${safe(row.actor_name)}</b></div><div><small>${row.source==='finance'?'Identificador da negociação':'Identificador do registro'}</small><b>${safe(row.entity_pk)}</b></div></div>
       <div class="audit-diff-wrap"><table class="audit-diff"><thead><tr><th>Campo</th><th>Antes</th><th>Depois</th></tr></thead><tbody>${changes || '<tr><td colspan="3">Este evento não possui valores anteriores ou novos.</td></tr>'}</tbody></table></div>
       <p class="form-hint">Consulta somente leitura. Os registros de auditoria são preservados pelo banco de dados.</p>`
    );
  }

  function applyAuditFilters() {
    const from = $id('auditFrom')?.value || '';
    const to = $id('auditTo')?.value || '';
    if (from && to && from > to) { toast('A data inicial não pode ser posterior à data final.'); return; }
    auditState.filters = {
      entity: $id('auditEntity')?.value || '', operation: $id('auditOperation')?.value || '',
      from, to, search: $id('auditSearch')?.value.trim() || ''
    };
    auditState.page = 0;
    auditState.loaded = false;
    auditState.error = null;
    App.go();
  }

  function clearAuditFilters() {
    auditState.filters = { entity: '', operation: '', from: '', to: '', search: '' };
    auditState.page = 0;
    auditState.loaded = false;
    auditState.error = null;
    App.go();
  }

  function auditPage(delta) {
    const next = auditState.page + Number(delta || 0);
    const max = Math.max(0, Math.ceil(auditState.total / PAGE_SIZE) - 1);
    auditState.page = Math.max(0, Math.min(max, next));
    auditState.loaded = false;
    App.go();
  }

  function monthOptions() {
    const rows = window.TradeAdminNegotiations?.getState?.().rows || NEG;
    const values = [...new Set(rows.map(row => String(row.reference_month || row.mes || '').slice(0, 7)).filter(value => /^\d{4}-\d{2}$/.test(value)))].sort().reverse();
    return values;
  }

  function renderClosures(tab) {
    if (tab === 'backup') {
      return card('Backup completo', 'Gere uma cópia tabular dos cadastros, negociações, validações, vínculos, histórico bruto e trilha de auditoria disponíveis no Supabase.',
        `<div class="export-intro"><div class="export-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h18v4H3zM5 11v9h14v-9M10 15h4M4 4h16"/></svg></div><div><b>Backup integral dos dados acessíveis ao Trade Admin</b><span>Inclui os registros e os campos JSON originais. Não inclui senhas, sessões de autenticação nem os arquivos binários dos comprovantes e fotos; os metadados dos anexos são incluídos.</span></div></div>
         <div class="export-actions"><button class="btn gold" type="button" onclick="TradeAdminOperations.generateFullBackup()" ${exportState.busy?'disabled':''}>${exportState.busy?'Preparando backup…':'Gerar backup completo (.xlsx)'}</button></div><p class="form-hint">O arquivo é armazenado em um bucket privado e também fica disponível no Histórico de exportações.</p>`);
    }
    if (tab === 'hist') return renderExportHistory();
    const months = monthOptions();
    const latest = months[0] || new Date().toISOString().slice(0, 7);
    return card('Exportação mensal', 'Gere um relatório Excel com os dados de uma competência selecionada.',
      `<div class="export-month-layout"><label class="filter-field">Competência<select id="exportMonth">${months.length ? months.map(value => `<option value="${value}" ${value===latest?'selected':''}>${safe(monthLabel(value))}</option>`).join('') : `<option value="${latest}">${safe(monthLabel(latest))}</option>`}</select></label>
       <div class="export-month-summary"><span>O arquivo conterá resumo gerencial, negociações, conferências, histórico de conferências, fabricantes e identificações PIX.</span></div>
       <button class="btn gold" type="button" onclick="TradeAdminOperations.generateMonthly()" ${exportState.busy?'disabled':''}>${exportState.busy?'Gerando arquivo…':'Gerar Excel da competência'}</button></div>
       <p class="form-hint">A exportação mensal usa a competência da negociação e inclui os resultados financeiros registrados, sem tratar a data de conferência como competência. Linhas brutas da planilha antiga que ainda não foram interpretadas como negociações operacionais não entram automaticamente neste fechamento.</p>`);
  }

  function renderExportHistory() {
    if (!exportState.loaded && !exportState.loading && !exportState.error) loadExportHistory();
    if (exportState.loading || (!exportState.loaded && !exportState.error)) return card('Histórico de exportações', 'Arquivos gerados e registrados pelo Administrador Trade.', '<div class="emp">Consultando o histórico no Supabase…</div>');
    if (exportState.error) return card('Histórico indisponível', 'A consulta ao histórico de exportações não foi concluída.', `<div class="integration-notice"><b>Confira a migração da Etapa 2.</b> ${safe(exportState.error.message || 'A tabela trade_export_history não está disponível.')}</div><button class="btn gh" onclick="TradeAdminOperations.reloadExportHistory()">Tentar novamente</button>`);
    const start = exportState.total ? exportState.page * PAGE_SIZE + 1 : 0;
    const end = Math.min((exportState.page + 1) * PAGE_SIZE, exportState.total);
    const pager = `<div class="audit-pagination"><span>Exibindo ${start}–${end} de ${exportState.total.toLocaleString('pt-BR')} arquivos</span><div><button class="btn gh sm" ${exportState.page===0?'disabled':''} onclick="TradeAdminOperations.exportPage(-1)">Anterior</button><button class="btn gh sm" ${end>=exportState.total?'disabled':''} onclick="TradeAdminOperations.exportPage(1)">Próxima</button></div></div>`;
    return `<div class="audit-heading"><div><b>Histórico de exportações</b><span>Arquivos privados, com autoria, competência e tamanho registrados.</span></div><span class="audit-count">${exportState.total.toLocaleString('pt-BR')} arquivos</span></div>
      <section class="c audit-table-card">${tbl([
        ['Gerado em', row => `<b>${safe(localTimestamp(row.generated_at))}</b>`],
        ['Tipo', row => row.export_type==='monthly'?'Fechamento mensal':'Backup completo'],
        ['Competência', row => safe(row.reference_month ? monthLabel(row.reference_month) : 'Todos os períodos')],
        ['Arquivo', row => `<b>${safe(row.file_name)}</b><small>${(Number(row.file_size_bytes||0)/1024/1024).toFixed(2).replace('.',',')} MB · ${Number(row.record_count||0).toLocaleString('pt-BR')} registros</small>`],
        ['Responsável', row => safe(row.generated_by_name || 'Administrador Trade')],
        ['', row => `<button class="btn gh sm" onclick="TradeAdminOperations.downloadExport('${row.id}')">Baixar</button>`]
      ], exportState.rows, 'Nenhuma exportação foi registrada ainda.', null)}${pager}</section>`;
  }

  async function loadExportHistory() {
    if (exportState.loading) return;
    exportState.loading = true;
    exportState.error = null;
    try {
      const from = exportState.page * PAGE_SIZE;
      const { data, error, count } = await db.from('trade_export_history')
        .select('id,export_type,reference_month,file_name,object_path,file_size_bytes,record_count,amount_total,metadata,generated_by,generated_at', { count: 'exact' })
        .order('generated_at', { ascending: false }).order('id', { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      const actorIds = [...new Set((data || []).map(row => row.generated_by).filter(Boolean))];
      const profiles = actorIds.length ? await fetchAllForIds(actorIds, batch => db.from('profiles').select('id,full_name').in('id', batch)) : [];
      const names = new Map(profiles.map(row => [row.id, row.full_name || 'Administrador Trade']));
      exportState.rows = (data || []).map(row => ({ ...row, generated_by_name: names.get(row.generated_by) || 'Administrador Trade' }));
      exportState.total = Number(count || 0);
      exportState.loaded = true;
    } catch (error) {
      exportState.rows = [];
      exportState.total = 0;
      exportState.error = error;
      exportState.loaded = false;
      console.error('TRADE CONTROL · histórico de exportações:', error);
    } finally {
      exportState.loading = false;
      if (location.hash.startsWith('#fech/hist')) App.go();
    }
  }

  function exportPage(delta) {
    const max = Math.max(0, Math.ceil(exportState.total / PAGE_SIZE) - 1);
    exportState.page = Math.max(0, Math.min(max, exportState.page + Number(delta || 0)));
    exportState.loaded = false;
    App.go();
  }

  async function downloadExport(id) {
    const row = exportState.rows.find(item => item.id === id);
    if (!row) { toast('Arquivo não localizado no histórico atual. Atualize a lista.'); return; }
    try {
      const { data, error } = await db.storage.from(exportBucket).createSignedUrl(row.object_path, 120);
      if (error) throw error;
      const anchor = document.createElement('a');
      anchor.href = data.signedUrl;
      anchor.download = row.file_name;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      console.error('TRADE CONTROL · baixar exportação:', error);
      toast(error.message || 'Não foi possível gerar o link privado do arquivo.');
    }
  }

  function colName(index) {
    let n = index + 1;
    let name = '';
    while (n > 0) { const r = (n - 1) % 26; name = String.fromCharCode(65 + r) + name; n = Math.floor((n - 1) / 26); }
    return name;
  }

  function xmlEscape(value) {
    return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  function cellXml(value, cellRef, header) {
    if (value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'value')) {
      const style = value.style === 'currency' ? 2 : (header ? 1 : 0);
      return cellXml(value.value, cellRef, header || style === 1).replace('<c ', `<c s="${style}" `);
    }
    if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${cellRef}"${header?' s="1"':''}><v>${value}</v></c>`;
    if (typeof value === 'boolean') return `<c r="${cellRef}" t="b"><v>${value?'1':'0'}</v></c>`;
    const textValue = value == null ? '' : String(value);
    return `<c r="${cellRef}" t="inlineStr"${header?' s="1"':''}><is><t xml:space="preserve">${xmlEscape(textValue)}</t></is></c>`;
  }

  function makeSheetXml(sheet) {
    const rows = sheet.rows || [];
    const body = rows.map((row, rIndex) => `<row r="${rIndex + 1}">${row.map((value, cIndex) => cellXml(value, `${colName(cIndex)}${rIndex + 1}`, rIndex === 0)).join('')}</row>`).join('');
    const maxColumns = Math.max(1, ...rows.map(row => row.length));
    const maxRows = Math.max(1, rows.length);
    const lastCell = `${colName(maxColumns - 1)}${maxRows}`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><sheetData>${body}</sheetData><autoFilter ref="A1:${lastCell}"/></worksheet>`;
  }

  function crc32(bytes) {
    let crc = -1;
    for (let i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ -1) >>> 0;
  }

  function zipStore(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const file of files) {
      const name = encoder.encode(file.name);
      const data = typeof file.data === 'string' ? encoder.encode(file.data) : file.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length + data.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0,0x04034b50,true); lv.setUint16(4,20,true); lv.setUint16(6,0x0800,true); lv.setUint16(8,0,true);
      lv.setUint16(10,0,true); lv.setUint16(12,0,true); lv.setUint32(14,crc,true); lv.setUint32(18,data.length,true); lv.setUint32(22,data.length,true);
      lv.setUint16(26,name.length,true); lv.setUint16(28,0,true); local.set(name,30); local.set(data,30+name.length);
      localParts.push(local);
      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true); cv.setUint16(8,0x0800,true); cv.setUint16(10,0,true);
      cv.setUint16(12,0,true); cv.setUint16(14,0,true); cv.setUint32(16,crc,true); cv.setUint32(20,data.length,true); cv.setUint32(24,data.length,true);
      cv.setUint16(28,name.length,true); cv.setUint16(30,0,true); cv.setUint16(32,0,true); cv.setUint16(34,0,true); cv.setUint16(36,0,true);
      cv.setUint32(38,0,true); cv.setUint32(42,offset,true); central.set(name,46); centralParts.push(central);
      offset += local.length;
    }
    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true); ev.setUint16(4,0,true); ev.setUint16(6,0,true); ev.setUint16(8,files.length,true); ev.setUint16(10,files.length,true);
    ev.setUint32(12,centralSize,true); ev.setUint32(16,offset,true); ev.setUint16(20,0,true);
    return new Blob([...localParts, ...centralParts, end], { type: xlsxMime });
  }

  function buildWorkbook(sheets) {
    if (!Array.isArray(sheets) || !sheets.length) throw new Error('Não há conteúdo para gerar a planilha.');
    const safeSheets = sheets.map((sheet,index) => ({
      name: String(sheet.name || `Planilha${index+1}`).slice(0,31).replace(/[\\/*?:\[\]]/g,'_'),
      rows: Array.isArray(sheet.rows) && sheet.rows.length ? sheet.rows : [['Sem registros']]
    }));
    const uniqueNames = new Set();
    safeSheets.forEach((sheet,index) => {
      let name = sheet.name || `Planilha${index+1}`;
      let candidate = name, suffix = 2;
      while (uniqueNames.has(candidate)) { const tail = `_${suffix++}`; candidate = name.slice(0,31-tail.length) + tail; }
      sheet.name = candidate; uniqueNames.add(candidate);
    });
    const contentOverrides = safeSheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
    const workbookSheets = safeSheets.map((sheet,i)=>`<sheet name="${xmlEscape(sheet.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('');
    const rels = safeSheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('') + `<Relationship Id="rId${safeSheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
    const files = [
      { name:'[Content_Types].xml', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${contentOverrides}</Types>` },
      { name:'_rels/.rels', data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name:'xl/workbook.xml', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${workbookSheets}</sheets><calcPr calcId="191029"/></workbook>` },
      { name:'xl/_rels/workbook.xml.rels', data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` },
      { name:'xl/styles.xml', data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Manrope"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Manrope"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D3329"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFB8975A"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' }
    ];
    safeSheets.forEach((sheet,i)=>files.push({ name:`xl/worksheets/sheet${i+1}.xml`, data:makeSheetXml(sheet) }));
    return zipStore(files);
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = fileName; anchor.style.display = 'none';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function saveGeneratedFile({ blob, fileName, exportType, referenceMonth, recordCount, amountTotal, metadata }) {
    const userId = window.tradeCurrentUser?.id;
    if (!userId) throw new Error('Não foi possível identificar o Administrador Trade da sessão.');
    if (blob.size > 100 * 1024 * 1024) throw new Error('O arquivo ultrapassou o limite de 100 MB do armazenamento privado. Divida a exportação antes de tentar novamente.');
    const fileId = crypto.randomUUID();
    const objectPath = `exports/${userId}/${fileId}.xlsx`;
    const { error: uploadError } = await db.storage.from(exportBucket).upload(objectPath, blob, { upsert: false, contentType: xlsxMime, cacheControl: '0' });
    if (uploadError) throw new Error(`O arquivo não foi arquivado no Storage privado: ${uploadError.message}`);
    const { error: historyError } = await db.from('trade_export_history').insert({
      export_type: exportType,
      reference_month: referenceMonth || null,
      file_name: fileName,
      object_path: objectPath,
      file_size_bytes: blob.size,
      record_count: recordCount,
      amount_total: Number(amountTotal || 0),
      metadata: metadata || {},
      generated_by: userId
    });
    if (historyError) {
      console.error('Arquivo armazenado, mas o histórico não foi registrado:', historyError);
      const { error: cleanupError } = await db.storage.from(exportBucket).remove([objectPath]);
      if (cleanupError) console.warn('O arquivo órfão não pôde ser removido após falha no histórico:', cleanupError);
      throw new Error(`O histórico não foi gravado. O arquivo temporário foi descartado quando possível. Confira a migração e as políticas RLS: ${historyError.message}`);
    }
    downloadBlob(blob, fileName);
    exportState.loaded = false;
    exportState.error = null;
    exportState.page = 0;
    toast('Arquivo gerado e arquivado no histórico privado.');
    return { objectPath, fileName, size: blob.size };
  }

  async function generateMonthly() {
    if (exportState.busy) return;
    const selectedMonth = $id('exportMonth')?.value || '';
    const referenceMonth = monthStart(selectedMonth);
    if (!referenceMonth) { toast('Selecione uma competência válida.'); return; }
    const sourceRows = window.TradeAdminNegotiations?.getState?.().rows || [];
    const rows = sourceRows.filter(row => String(row.reference_month || row.mes || '').slice(0,7) === selectedMonth);
    if (!rows.length) { toast('Não existem negociações cadastradas para essa competência.'); return; }
    exportState.busy = true;
    App.go();
    try {
      const ids = rows.map(row => row.id);
      const [validations, events] = await Promise.all([
        fetchAllForIds(ids, batch => db.from('financial_validations').select('negotiation_id,result,notes,validated_by,validated_at').in('negotiation_id', batch)),
        fetchAllForIds(ids, batch => db.from('finance_validation_events').select('id,negotiation_id,previous_result,new_result,notes,actor_id,occurred_at').in('negotiation_id', batch).order('occurred_at', { ascending: false }))
      ]);
      const actorIds = [...new Set([...validations.map(row=>row.validated_by),...events.map(row=>row.actor_id)].filter(Boolean))];
      const profiles = actorIds.length ? await fetchAllForIds(actorIds, batch => db.from('profiles').select('id,full_name').in('id', batch)) : [];
      const actorNames = new Map(profiles.map(row=>[row.id,row.full_name || 'Usuário']));
      const validationById = new Map(validations.map(row=>[row.negotiation_id,row]));
      const catalogState = window.TradeAdminCatalogs?.getState?.() || {};
      const suppliers = catalogState.suppliers || [];
      const supplierIds = new Set(rows.map(row=>row.supplier_id).filter(Boolean));
      const pixRows = (catalogState.pix || []).filter(item=>supplierIds.has(item.supplier_id));
      const paymentResult = row => validationById.get(row.id)?.result || (row.status==='confirmado'?'confirmed':row.status==='nao_recebido'?'not_located':'pending');
      const confirmed = rows.filter(row=>paymentResult(row)==='confirmed');
      const pending = rows.filter(row=>paymentResult(row)==='pending');
      const notLocated = rows.filter(row=>paymentResult(row)==='not_located');
      const negotiatedTotal = rows.reduce((sum,row)=>sum+Number(row.valor||0),0);
      const confirmedTotal = confirmed.reduce((sum,row)=>sum+Number(row.valor||0),0);
      const supplierAgg = new Map();
      rows.forEach(row=>{
        const key = row.supplier_id || row.fab;
        const item = supplierAgg.get(key) || { name:row.fab, count:0, amount:0, confirmed:0 };
        item.count++; item.amount += Number(row.valor||0);
        if ((validationById.get(row.id)?.result || row.status)==='confirmed') item.confirmed += Number(row.valor||0);
        supplierAgg.set(key,item);
      });
      const negotiationSheet = [['Fabricante / fornecedor','Marca','Modalidade','Grupos','Classificações','Tipo de ação','Descrição','Competência','Data da negociação','Valor negociado','Situação financeira','Conferido em','Responsável pela conferência','Lojas específicas','Detalhes']];
      rows.forEach(row=>{
        const v=validationById.get(row.id)||{};
        const status=v.result || (row.status==='confirmado'?'confirmed':row.status==='nao_recebido'?'not_located':'pending');
        negotiationSheet.push([row.fab,row.marca,row.modalidade==='farmarcas'?'TRADE FARMARCAS':row.modalidade==='proprio'?'TRADE PRÓPRIO':'Não informada',(row.grupos||[]).map(item=>typeof item==='string'?item:item.name).join(' · '),(row.classes||[]).map(item=>typeof item==='string'?item:item.name).join(' · '),row.acao,row.description||'',monthLabel(selectedMonth),row.negotiation_date||'',{value:Number(row.valor||0),style:'currency'},resultLabels[status]||status,v.validated_at||row.validated_at||'',actorNames.get(v.validated_by)||row.validated_by_name||'',(row.lojas||[]).map(item=>item.nickname).join(' · '),row.details||'']);
      });
      const validationSheet = [['Fabricante / fornecedor','Marca','Competência','Valor integral','Resultado','Observações da conferência','Conferido em','Responsável']];
      rows.forEach(row=>{
        const v=validationById.get(row.id)||{};
        const status=v.result || (row.status==='confirmado'?'confirmed':row.status==='nao_recebido'?'not_located':'pending');
        validationSheet.push([row.fab,row.marca,monthLabel(selectedMonth),{value:Number(row.valor||0),style:'currency'},resultLabels[status]||status,v.notes||'—',v.validated_at||row.validated_at||'',actorNames.get(v.validated_by)||row.validated_by_name||'—']);
      });
      const eventSheet = [['Data e horário','Fabricante / fornecedor','Marca','Situação anterior','Nova situação','Observações','Responsável']];
      const byId = new Map(rows.map(row=>[row.id,row]));
      events.sort((a,b)=>String(a.occurred_at).localeCompare(String(b.occurred_at))).forEach(event=>{
        const row=byId.get(event.negotiation_id);
        eventSheet.push([event.occurred_at||'',row?.fab||'Negociação histórica',row?.marca||'',resultLabels[event.previous_result]||event.previous_result,resultLabels[event.new_result]||event.new_result,event.notes||'',actorNames.get(event.actor_id)||'Usuário']);
      });
      const manufacturerSheet = [['Fabricante / fornecedor','Negociações','Valor negociado','Valor confirmado']];
      [...supplierAgg.values()].sort((a,b)=>b.amount-a.amount).forEach(item=>manufacturerSheet.push([item.name,item.count,{value:item.amount,style:'currency'},{value:item.confirmed,style:'currency'}]));
      const pixSheet = [['Fabricante / fornecedor','Identificação PIX','Situação do cadastro']];
      pixRows.sort((a,b)=>String(a.pix_display_name).localeCompare(String(b.pix_display_name),'pt-BR')).forEach(item=>{
        const supplier=suppliers.find(row=>row.id===item.supplier_id);
        pixSheet.push([supplier?.display_name||'Fornecedor não identificado',item.pix_display_name,item.is_active?'Ativo':'Inativo']);
      });
      const summarySheet = [
        ['Resumo gerencial', 'Valor'],
        ['Competência', monthLabel(selectedMonth)],
        ['Negociações', rows.length],
        ['Valor negociado', {value:negotiatedTotal,style:'currency'}],
        ['Valor confirmado', {value:confirmedTotal,style:'currency'}],
        ['Saldo aguardando conferência', {value:pending.reduce((sum,row)=>sum+Number(row.valor||0),0),style:'currency'}],
        ['Negociações aguardando conferência', pending.length],
        ['Pagamentos não localizados', notLocated.length],
        ['Eventos de conferência no período', events.length],
        ['Gerado em', new Date().toISOString()]
      ];
      const fileName=`trade-fechamento-${selectedMonth}.xlsx`;
      const blob=buildWorkbook([
        {name:'Resumo',rows:summarySheet}, {name:'Negociacoes',rows:negotiationSheet}, {name:'Conferencias',rows:validationSheet},
        {name:'Historico_Conferencias',rows:eventSheet}, {name:'Fabricantes',rows:manufacturerSheet}, {name:'Identificacoes_PIX',rows:pixSheet}
      ]);
      await saveGeneratedFile({ blob, fileName, exportType:'monthly', referenceMonth, recordCount:rows.length, amountTotal:negotiatedTotal, metadata:{ competence:selectedMonth, sheets:['Resumo','Negociacoes','Conferencias','Historico_Conferencias','Fabricantes','Identificacoes_PIX'] } });
    } catch (error) {
      console.error('TRADE CONTROL · exportação mensal:', error);
      toast(error.message || 'Não foi possível gerar o Excel mensal.');
    } finally {
      exportState.busy = false;
      App.go();
    }
  }

  const backupTables = [
    ['profiles','Perfis',['id']], ['suppliers','Fornecedores',['id']], ['supplier_pix_identifications','Identificacoes_PIX',['id']],
    ['brands','Marcas',['id']], ['commercial_groups','Grupos',['id']], ['classifications','Classificacoes',['id']], ['action_types','Tipos_de_Acao',['id']],
    ['commercial_stores','Lojas',['id']], ['negotiations','Negociacoes',['id']],
    ['negotiation_commercial_groups','Vinculos_Grupos',['negotiation_id','commercial_group_id']],
    ['negotiation_classifications','Vinculos_Classificacoes',['negotiation_id','classification_id']],
    ['negotiation_commercial_stores','Vinculos_Lojas',['negotiation_id','commercial_store_id']],
    ['financial_validations','Validacoes_Financeiras',['negotiation_id']], ['finance_validation_events','Eventos_Financeiros',['id']],
    ['validation_attachments','Metadados_Anexos',['id']], ['unidentified_pix_occurrences','Ocorrencias_PIX',['id']],
    ['legacy_import_batches','Lotes_Historicos',['id']], ['legacy_import_rows','Linhas_Historicas',['id']],
    ['legacy_record_interpretations','Interpretacoes_Historicas',['id']], ['audit_log','Auditoria',['id']],
    ['trade_export_history','Historico_Exportacoes',['id']]
  ];

  async function generateFullBackup() {
    if (exportState.busy) return;
    exportState.busy = true;
    App.go();
    try {
      const sheets = [{name:'Leia_me',rows:[['Backup TRADE CONTROL','Informação'],['Gerado em',new Date().toISOString()],['Escopo','Dados tabulares consultáveis pelo perfil Trade Admin no Supabase.'],['Segurança','Não inclui senhas, tokens, sessões de autenticação ou usuários internos auth.users.'],['Arquivos','Inclui metadados de anexos; os binários de comprovantes e fotos permanecem nos buckets privados.'],['Origem histórica','Inclui lotes, linhas brutas e interpretações armazenados no banco; o arquivo XLSX original fonte permanece no repositório privado do projeto.'],['Campos extensos','Conteúdos JSON/texto acima do limite de célula do Excel são preservados por partes na aba JSON_EXTENSO.']]}];
      const largeValues=[];
      let totalRows=0;
      let totalNegotiated=0;
      for (const [table,sheetName,orderKeys] of backupTables) {
        let all=[];
        const makeQuery=()=>{
          let q=db.from(table).select('*');
          orderKeys.forEach(key=>{q=q.order(key,{ascending:true,nullsFirst:true});});
          return q;
        };
        all=await fetchAll(makeQuery);
        totalRows+=all.length;
        if (table==='negotiations') totalNegotiated=all.reduce((sum,row)=>sum+Number(row.amount||0),0);
        const keys=[...new Set(all.flatMap(row=>Object.keys(row)))];
        const rows=keys.length ? [keys] : [['Registros']];
        if (!all.length && keys.length) rows.push(['Nenhum registro encontrado']);
        all.forEach((record,rowIndex)=>{
          rows.push(keys.map(key=>{
            const raw=record[key];
            let value=raw==null?'':(typeof raw==='object'?JSON.stringify(raw):raw);
            if (typeof value==='string' && value.length>30000) {
              const pk=record.id||record.negotiation_id||record.batch_id||String(rowIndex+1);
              const chunkSize=28000;
              const totalParts=Math.ceil(value.length/chunkSize);
              for(let part=0;part<totalParts;part++) largeValues.push([table,String(pk),key,part+1,totalParts,value.slice(part*chunkSize,(part+1)*chunkSize)]);
              value='[CONTEÚDO COMPLETO NA ABA JSON_EXTENSO]';
            }
            return value;
          }));
        });
        sheets.push({name:sheetName,rows});
      }
      if (largeValues.length) sheets.push({name:'JSON_EXTENSO',rows:[['Tabela','Identificador do registro','Campo','Parte','Total de partes','Conteúdo'],...largeValues]});
      const blob=buildWorkbook(sheets);
      const date=new Date().toISOString().slice(0,10);
      const fileName=`trade-control-backup-completo-${date}.xlsx`;
      await saveGeneratedFile({ blob, fileName, exportType:'full_backup', referenceMonth:null, recordCount:totalRows, amountTotal:totalNegotiated, metadata:{ tables:backupTables.map(item=>item[0]), sheetCount:sheets.length, largeValueChunks:largeValues.length, includesStorageBinaries:false, includesAuthUsers:false } });
    } catch (error) {
      console.error('TRADE CONTROL · backup completo:', error);
      toast(error.message || 'Não foi possível gerar o backup completo.');
    } finally {
      exportState.busy = false;
      App.go();
    }
  }

  async function init() {
    if (App.c?.roleKey !== 'admin') return;
    if (!db || !window.tradeCurrentUser?.id) throw new Error('A sessão administrativa não está disponível. Entre novamente.');
    const previousConfRender = App.c.pages.conf.render;
    App.c.pages.conf.render = tab => tab==='hist' ? renderAudit() : previousConfRender(tab);
    App.c.pages.fech.render = renderClosures;
    A.auditDetails = auditDetails;
    App.go();
  }

  window.TradeAdminOperations = {
    init, applyAuditFilters, clearAuditFilters, auditPage, auditDetails,
    reloadAudit(){auditState.loaded=false;auditState.error=null;App.go();},
    generateMonthly, generateFullBackup, downloadExport,
    exportPage(delta){exportPage(delta);},
    reloadExportHistory(){exportState.loaded=false;exportState.error=null;App.go();},
    buildWorkbookForTest: buildWorkbook
  };
})();
