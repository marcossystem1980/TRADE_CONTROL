/* TRADE CONTROL — componentes compartilhados; dados demonstrativos restritos à Diretoria. */
const $ = s => document.querySelector(s), A = {}, S = { q: '', fn: null };
const BRL = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MES = m => ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'][Number(String(m).slice(5)) - 1] + '/' + String(m).slice(2,4);
const DT = d => d ? d.split('-').reverse().join('/') : '—';
const periodProgressByCalendar = (dateValue, monthsValue, now = new Date()) => {
 const total = Number(monthsValue || 0);
 if (!total || !dateValue || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateValue))) return null;
 const [year, month] = String(dateValue).slice(0, 7).split('-').map(Number);
 if (!year || month < 1 || month > 12) return null;
 const elapsed = (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month) + 1;
 if (elapsed < 1) return { label: 'A iniciar', index: 0, total, ended: false };
 if (elapsed > total) return { label: 'Encerrado', index: total, total, ended: true };
 return { label: `${elapsed}/${total}`, index: elapsed, total, ended: false };
};
const normalizePartnerName = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR');
// Aceita pequenas variações de cadastro já existentes (ex.: FARMACAS), sem exigir
// uma nova linha no banco. A apresentação continua usando o nome canônico FARMARCAS.
const isFarmarcasName = value => {
 const compact = normalizePartnerName(value).replace(/[^A-Z0-9]/g, '');
 return compact.includes('FARMARCAS') || compact.includes('FARMACAS');
};
const modalityLabel = value => value === 'farmarcas' ? 'TRADE FARMARCAS' : (value === 'proprio' ? 'TRADE PRÓPRIO' : 'MODALIDADE NÃO INFORMADA');
const modalityClass = value => value === 'farmarcas' ? 'farmarcas' : (value === 'proprio' ? 'proprio' : 'unknown');
const NOW = new Date(), ANO_ATUAL = String(NOW.getFullYear()), MES_ATUAL = String(NOW.getMonth()+1).padStart(2,'0');
const ST = {
  aguardando:['Aguardando conferência','warn'], confirmado:['Confirmado','ok'], nao_recebido:['Não recebido','bad'],
  divergencia:['Divergência de valores','bad2'], historico:['Aguardando validação histórica','info']
};
const badge = s => `<span class="b ${ST[s]?.[1] || 'info'}">${ST[s]?.[0] || s}</span>`;
const isDirectorDemo = window.tradeCurrentProfile?.role === 'director' && window.tradeDirectorDataMode !== 'supabase';
const CAD = {
  grupos: isDirectorDemo ? ['CELLA','ZTT','FÊNIX'] : [],
  classes: isDirectorDemo ? ['FRALDAS','LEITES','PBM','VAREJO','GENÉRICOS','SUPLEMENTO','PERFUMARIA','SIMILARES','DERMOCOSMÉTICOS','NOSSAS MARCAS','PROPAGADO','CONVENIÊNCIA','PERFUMES'] : []
};
const NEG = isDirectorDemo ? [
 ['Nestlé Brasil','Ninho','CELLA','LEITES','Ponta de gôndola','2026-09',48000,'confirmado',48000,'2026-10-08'],
 ['Nestlé Brasil','NAN','CELLA','LEITES','Display de balcão','2026-10',32500,'aguardando'],
 ['Kimberly-Clark','Huggies','ZTT','FRALDAS','Cestões','2026-08',76000,'confirmado',76000,'2026-09-12'],
 ['Kimberly-Clark','Neve','ZTT','PERFUMARIA','Campanhas promocionais','2026-10',54000,'aguardando'],
 ['Procter & Gamble','Pampers','CELLA','FRALDAS','Display de chão','2026-07',91000,'divergencia',88500,'2026-08-20'],
 ['Procter & Gamble','Gillette','ZTT','PERFUMARIA','Marketing','2026-09',62000,'confirmado',62000,'2026-10-02'],
 ['Johnson & Johnson','Neutrogena','FÊNIX','DERMOCOSMÉTICOS','Ponta de gôndola','2026-10',45000,'aguardando'],
 ['Johnson & Johnson','Johnson’s','CELLA','CONVENIÊNCIA','Corridas e eventos','2026-06',28000,'nao_recebido'],
 ['EMS','EMS Genéricos','ZTT','GENÉRICOS','Campanhas promocionais','2026-08',120000,'confirmado',120000,'2026-09-25'],
 ['EMS','EMS Pharma','FÊNIX','PBM','Outras ações comerciais','2026-03',74000,'divergencia',70000,'2026-04-10'],
 ['Eurofarma','Eurofarma Similares','FÊNIX','SIMILARES','Marketing','2026-11',67000,'aguardando'],
 ['Unilever','Dove','CELLA','PERFUMARIA','Display de balcão','2025-12',39000,'historico'],
 ['Unilever','Rexona','ZTT','VAREJO','Cestões','2025-11',41500,'historico'],
 ['Natura','Ekos','FÊNIX','PERFUMES','Ponta de gôndola','2026-10',58000,'confirmado',58000,'2026-11-03'],
 ['Natura','Natura Tododia','CELLA','DERMOCOSMÉTICOS','Campanhas promocionais','2026-05',36000,'confirmado',36000,'2026-06-14'],
 ['Nestlé Brasil','Nescau','ZTT','PROPAGADO','Marketing','2026-11',52000,'aguardando']
].map((r,i)=>({id:'NEG-'+String(i+1).padStart(4,'0'),fab:r[0],marca:r[1],grupo:r[2],classe:r[3],acao:r[4],mes:r[5],valor:r[6],status:r[7],rec:r[8]||0,data:r[9]||'',modalidade:'proprio'})) : [];
const LOG = isDirectorDemo ? [
 {w:'09/11/2026 09:12',u:'Financeiro',t:'Confirmou pagamento · Natura · R$ 58.000,00'},
 {w:'06/11/2026 16:40',u:'Trade Admin',t:'Alterou a situação de um pagamento para “Não localizado”'},
 {w:'04/11/2026 11:05',u:'Financeiro',t:'Registrou uma ocorrência financeira · R$ 4.000,00'}
] : [];
const PERFIS = {
 admin:{name:'Admin Trade',email:'',photo:''},
 financeiro:{name:'Financeiro',email:'',photo:''},
 diretoria:{name:'Diretoria'}
};
const F = { ano:ANO_ATUAL, meses:[MES_ATUAL], grupo:[], classe:[], status:[], modalidade:'all', parceiro:'', aberto:'' };

const I = {
 dash:'<path d="M3 13h8V3H3zM13 21h8v-6h-8zM13 3v8h8V3zM3 21h8v-6H3z"/>',
 neg:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5"/>',
 conf:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 cad:'<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>',
 rel:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
 fech:'<path d="M3 7h18v4H3zM5 11v9h14v-9M10 15h4"/>',
 hist:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2z"/>'
};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum = (a,f) => a.reduce((s,r)=>s+f(r),0);
const toast = t => { const d=document.createElement('div'); d.textContent=t; $('#toast')?.appendChild(d); setTimeout(()=>d.remove(),3200); };
const field = (l,i) => `<label>${l}${i}</label>`;
const opts = (a,all,sel) => (all?`<option value="">${all}</option>`:'')+a.map(x=>`<option value="${esc(x)}"${x==sel?' selected':''}>${esc(x)}</option>`).join('');
const card = (t,s,b,c='') => `<div class="c ${c}"><h3>${t}</h3><p>${s||''}</p>${b}</div>`;
const kp = (l,v,x='',c='') => `<div class="kp ${c}"><span>${l}</span><b>${v}</b><small>${x}</small></div>`;
const search = ph => `<input class="search-input" placeholder="${ph}" value="${esc(S.q)}" oninput="S.q=this.value;const target=$('#tb');if(target&&S.fn)target.innerHTML=S.fn();if(typeof S.onQueryChange==='function')S.onQueryChange()" style="width:min(360px,100%);margin-bottom:16px">`;
const hb = (a,k='neg',cl='') => {const m=Math.max(...a.map(x=>x[k]),1);return a.map(x=>`<div class="hb"><em title="${esc(x.k)}">${esc(x.k)}</em><s><i class="${cl}" style="width:${x[k]/m*100}%"></i></s><b>${BRL(x[k])}</b></div>`).join('')||'<div class="emp">Sem dados no período.</div>';};
const modalitySummary = (records=rows()) => {const groups=new Map();records.forEach(row=>{const key=row.modalidade==='proprio'?'proprio':row.modalidade==='farmarcas'?'farmarcas':'nao_informada';const item=groups.get(key)||{key,label:modalityLabel(row.modalidade),count:0,amount:0};item.count++;item.amount+=Number(row.valor||0);groups.set(key,item);});const order=['proprio','farmarcas','nao_informada'];return order.map(key=>groups.get(key)).filter(Boolean);};
const modalityChart = (records=rows()) => {const items=modalitySummary(records);if(!items.length)return '<div class="emp">Sem negociações por modalidade no período selecionado.</div>';const max=Math.max(...items.map(item=>item.amount),1);return `<div class="modality-chart">${items.map(item=>`<div class="hb"><em title="${esc(item.label)}">${esc(item.label)}</em><s><i style="width:${item.amount/max*100}%"></i></s><b>${item.count} · ${BRL(item.amount)}</b></div>`).join('')}</div>${dashboardTotalStrip(records)}`;};
/* Filtros compartilhados do TRADE CONTROL.
   O mesmo motor atende ADM e Financeiro, independentemente de grupos/classes
   chegarem como strings ou objetos relacionados. Comparação sem diferença de acento. */
const normalizeFilterValue = value => normalizePartnerName(value).replace(/[^A-Z0-9]+/g, ' ').trim();
const rowFilterValues = (row, arrayKey, singleKey) => {
  const source = Array.isArray(row?.[arrayKey]) ? row[arrayKey] : [];
  const values = source.map(item => typeof item === 'string' ? item : item?.name).filter(Boolean);
  const fallback = row?.[singleKey];
  if (!values.length && fallback) return String(fallback).split(/[·|;]/).map(value => value.trim()).filter(Boolean);
  return values;
};
const normalizeFilterStatus = row => {
  const value = normalizeFilterValue(row?.status || row?.payment_result);
  if (['PENDING','AGUARDANDO','AGUARDANDO CONFERENCIA','AGUARDANDO VALIDACAO'].includes(value)) return 'aguardando';
  if (['CONFIRMED','CONFIRMADO','PAGAMENTO CONFIRMADO'].includes(value)) return 'confirmado';
  if (['NOT LOCATED','NAO LOCALIZADO','NAO RECEBIDO','PAGAMENTO NAO LOCALIZADO'].includes(value)) return 'nao_recebido';
  return value.toLowerCase().replace(/\s+/g, '_');
};
const rowReferenceMonth = row => String(row?.reference_month || row?.mes || '').slice(0, 7);
const hasSelectedValue = (selected, candidates) => !selected.length || selected.some(value => {
  const expected = normalizeFilterValue(value);
  return candidates.some(candidate => normalizeFilterValue(candidate) === expected);
});
/* A primeira abertura mantém a competência atual. Ao escolher um ano ou limpar,
   o usuário passa a ver todos os meses daquele recorte. */
const yearOptions = () => [...new Set(NEG.map(r=>rowReferenceMonth(r).slice(0,4)).filter(Boolean).concat(ANO_ATUAL))].filter(y=>Number(y)<=Number(ANO_ATUAL)).sort().reverse();
const monthOptions = () => Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
const filterRows = list => (Array.isArray(list) ? list : []).filter(r=>{
  const referenceMonth = rowReferenceMonth(r);
  const groups = rowFilterValues(r, 'grupos', 'grupo');
  const classes = rowFilterValues(r, 'classes', 'classe');
  const partnerText = normalizeFilterValue([r?.fab, r?.fornecedor, r?.supplier_name].filter(Boolean).join(' '));
  const searchText = normalizeFilterValue(F.parceiro);
  const modality = normalizeFilterValue(r?.modalidade);
  const selectedModality = normalizeFilterValue(F.modalidade);
  const modalityMatches = selectedModality === 'ALL' ||
    (selectedModality === 'NAO INFORMADA' ? !['PROPRIO','FARMARCAS'].includes(modality) : modality === selectedModality);
  return (!F.ano || referenceMonth.startsWith(F.ano)) &&
    (!F.meses.length || F.meses.includes(referenceMonth.slice(5,7))) &&
    hasSelectedValue(F.grupo, groups) && hasSelectedValue(F.classe, classes) &&
    (!F.status.length || F.status.some(status => normalizeFilterStatus(r) === normalizeFilterStatus({status}))) &&
    (!searchText || partnerText.includes(searchText)) && modalityMatches;
});
/* Filtros de seleção múltipla reutilizáveis: meses, grupos, classificações e situações. */
const multiFilter = (key, title, items, emptyLabel, clearLabel) => {
 const selected=F[key], labelByValue=new Map(items.map(([value,label])=>[value,label]));
 const summary=!selected.length?emptyLabel:selected.length<=2?selected.map(value=>labelByValue.get(value)||value).join(' · '):`${selected.length} selecionados`;
 const isOpen=F.aberto===key;
 return `<div class="filter-field multi-filter multi-filter-${key}"><span class="filter-label">${title}</span><button type="button" class="filter-trigger" aria-expanded="${isOpen}" aria-label="Filtrar por ${esc(title.toLowerCase())}" onclick="App.toggleFilterMenu('${key}')"><b title="${esc(summary)}">${esc(summary)}</b><span class="chev" aria-hidden="true">⌄</span></button>${isOpen?`<div class="multi-menu"><div class="multi-menu-head"><strong>Selecionar ${title.toLowerCase()}</strong><button type="button" onclick="App.clearFilter('${key}')">${clearLabel}</button></div>${items.map(([value,label])=>`<label class="check-option"><input type="checkbox" value="${esc(value)}" ${selected.includes(value)?'checked':''} onchange="App.toggleFilterValue('${key}',this.value,this.checked)"><span>${esc(label)}</span></label>`).join('')}</div>`:''}</div>`;
};
/* Seletores de escolha única com a mesma aparência dos filtros em lista.
   Usados em Modalidade e Ano para remover o menu nativo do navegador (realce azul). */
const singleFilter = (key, title, items, emptyLabel, clearLabel='Limpar') => {
 const selected=String(F[key] ?? ''), selectedItem=items.find(([value])=>String(value)===selected);
 const summary=selectedItem?.[1] || emptyLabel;
 const isOpen=F.aberto===key;
 return `<div class="filter-field single-filter single-filter-${key}"><span class="filter-label">${title}</span><button type="button" class="filter-trigger" aria-haspopup="true" aria-expanded="${isOpen}" aria-label="Filtrar por ${esc(title.toLowerCase())}" onclick="App.toggleFilterMenu('${key}')"><b title="${esc(summary)}">${esc(summary)}</b><span class="chev" aria-hidden="true">⌄</span></button>${isOpen?`<div class="multi-menu single-menu" role="radiogroup" aria-label="Selecionar ${esc(title.toLowerCase())}"><div class="multi-menu-head"><strong>Selecionar ${esc(title.toLowerCase())}</strong><button type="button" onclick="App.selectFilterValue('${key}','')">${clearLabel}</button></div>${items.map(([value,label])=>`<label class="single-option${String(value)===selected?' is-selected':''}"><input type="radio" name="filter-${key}" value="${esc(value)}" ${String(value)===selected?'checked':''} onchange="App.selectFilterValue('${key}',this.value)"><span>${esc(label)}</span></label>`).join('')}</div>`:''}</div>`;
};
const monthNames = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const filterBar = (withStatus=false, withPartnerSearch=true) => {
 const directorStatuses = window.tradeCurrentProfile?.role === 'director'
   ? Object.keys(ST).filter(key => !['aguardando','confirmado','nao_recebido'].includes(key)).map(key => [key, ST[key][0]])
   : [];
 const statusOptions = [['aguardando','Aguardando'],['confirmado','Confirmado'],['nao_recebido','Não localizado'],...directorStatuses];
 const partnerField = withPartnerSearch ? `<label class="filter-field partner-search-filter"><span>Fabricante / fornecedor</span><input class="filter-text-input" id="partnerFilter" type="search" value="${esc(F.parceiro)}" placeholder="Buscar fabricante ou fornecedor" aria-label="Buscar fabricante ou fornecedor" oninput="App.updatePartnerSearch(this.value,this)"></label>` : '';
 const modalityOptions=[['all','Todas as modalidades'],['proprio','Trade Próprio'],['farmarcas','Trade Farmarcas'],['nao_informada','Não informada']];
 const yearItems=[['','Todos os anos'],...yearOptions().map(year=>[year,year])];
 return `<div class="filter-panel"><div class="filter-heading"><div><strong>Filtros</strong><small>Modalidade, competência e classificações</small></div><button class="filter-reset" onclick="App.resetFilters()">Limpar filtros</button></div><div class="fl">${partnerField}${singleFilter('modalidade','Modalidade',modalityOptions,'Todas as modalidades','Todas')}${singleFilter('ano','Ano',yearItems,'Todos os anos','Todos')}${multiFilter('meses','Meses',monthOptions().map(m=>[m,monthNames[Number(m)-1]]),'Todos os meses','Todos')}${multiFilter('grupo','Grupo',CAD.grupos.map(v=>[v,v]),'Todos os grupos','Todos')}${multiFilter('classe','Classificação',CAD.classes.map(v=>[v,v]),'Todas as classificações','Todas')}${withStatus?multiFilter('status','Situação',statusOptions,'Todas as situações','Todas'):''}</div></div>`;
};
const rows = () => filterRows(NEG);
/* Agregações por categoria usam o mesmo conjunto filtrado da tela.
   Quando grupo/classificação está selecionado, o painel correspondente mostra
   somente as categorias selecionadas, sem reexibir vínculos paralelos. */
const agg = (k,a=rows()) => {
 const m={};
 const selectedCategories = k==='grupo' ? F.grupo : (k==='classe' ? F.classe : []);
 a.forEach(r=>{
  const sourceValues = k==='grupo' ? rowFilterValues(r,'grupos','grupo') : (k==='classe' ? rowFilterValues(r,'classes','classe') : [r[k]]);
  const values = [...new Set(sourceValues.filter(Boolean))].filter(value => !selectedCategories.length || hasSelectedValue(selectedCategories,[value]));
  values.forEach(value=>{
   const x=m[value]=m[value]||{k:value,neg:0,rec:0,n:0};
   x.neg+=Number(r.valor||0);x.rec+=Number(r.rec||0);x.n++;
  });
 });
 return Object.values(m).sort((a,b)=>b.neg-a.neg);
};
const uniqueNegotiations = records => {
 const unique = new Map();
 (Array.isArray(records)?records:[]).forEach((row,index)=>unique.set(row?.id || `__dashboard_row_${index}`,row));
 return [...unique.values()];
};
/* Rodapé visual compartilhado pelos painéis do Dashboard ADM e Diretoria.
   A base sempre é a lista filtrada de negociações únicas, nunca a soma das barras. */
const dashboardTotalStrip = (records=rows(), metrics=[{key:'valor',label:'Total negociado'}]) => {
 const base=uniqueNegotiations(records);
 const countLabel=base.length===1?'negociação':'negociações';
 const metricHtml=metrics.map(metric=>`<div class="dash-total-item"><span>${esc(metric.label)}</span><strong>${BRL(sum(base,row=>Number(row?.[metric.key]||0)))}</strong></div>`).join('');
 return `<div class="dash-total-strip" role="group" aria-label="Totais do filtro atual"><div class="dash-total-item dash-total-count"><span>Negociações no filtro</span><strong>${base.length} ${countLabel}</strong></div>${metricHtml}</div>`;
};
const dashboardBreakdownCard = (title,subtitle,items,barKey='neg',barClass='',records=rows()) => {
 const metric=barKey==='rec'?{key:'rec',label:'Total confirmado'}:{key:'valor',label:'Total negociado'};
 return card(title,subtitle,`${hb(items,barKey,barClass)}${dashboardTotalStrip(records,[metric])}`);
};
const monthly = (records=rows()) => {const m={};records.forEach(r=>{const competence=rowReferenceMonth(r);if(competence)(m[competence]=m[competence]||{neg:0,rec:0}).neg+=Number(r.valor||0);if(r.data){const validatedMonth=r.data.slice(0,7);(m[validatedMonth]=m[validatedMonth]||{neg:0,rec:0}).rec+=Number(r.rec||0);}});return Object.keys(m).sort().map(k=>({k,...m[k]}));};
const vbars = (records=rows()) => {const m=monthly(records),mx=Math.max(...m.map(x=>Math.max(x.neg,x.rec)),1);return `<div class="lg"><span><u></u>Negociado (competência)</span><span><u class="r"></u>Confirmado (mês da conferência)</span></div><div class="vb">${m.map(x=>`<div><p><i title="${BRL(x.neg)}" style="height:${x.neg/mx*100}%"></i><i class="r" title="${BRL(x.rec)}" style="height:${x.rec/mx*100}%"></i></p><span>${MES(x.k)}</span></div>`).join('')}</div>${dashboardTotalStrip(records,[{key:'valor',label:'Total negociado'},{key:'rec',label:'Total confirmado'}])}`;};
const kpis = (records=rows()) => {const a=uniqueNegotiations(records),n=sum(a,r=>Number(r.valor||0)),r=sum(a,x=>Number(x.rec||0)),c=s=>a.filter(x=>normalizeFilterStatus(x)===normalizeFilterStatus({status:s})).length;return `<div class="k">${kp('Total negociado',BRL(n),a.length+' negociações','hero')}${kp('Total confirmado',BRL(r),c('confirmado')+' confirmados')}${kp('Saldo não confirmado',BRL(n-r),c('aguardando')+' aguardando conferência')}${kp('Não localizados',c('nao_recebido'),'pagamento não localizado')}</div>`;};
const pend = () => {const pendingRows=rows().filter(r=>r.status!=='confirmado');const m={};pendingRows.forEach(r=>{const x=m[r.fab]=m[r.fab]||{k:r.fab,n:0,v:0};x.n++;x.v+=Number(r.valor||0)-Number(r.rec||0);});const totalPending=sum(pendingRows,r=>Number(r.valor||0)-Number(r.rec||0));const footer=`<tr class="table-total-row"><td><b>Total geral · ${pendingRows.length} negociações</b></td><td class="n"><b>${pendingRows.length}</b></td><td class="n"><b>${BRL(totalPending)}</b></td></tr>`;return tbl([['Fabricante',r=>`<b>${esc(r.k)}</b>`],['Negociações',r=>r.n,'n'],['Valor pendente',r=>BRL(r.v),'n']],Object.values(m).sort((a,b)=>b.v-a.v),'Nenhuma pendência no período.',null,footer);};

/* Tabelas com linha clicável para abrir detalhes. */
const tbl = (cols, data, empty='Nada por aqui ainda.', onRow=null, footerHtml='') => data.length ? `<div class="tw"><table><thead><tr>${cols.map(c=>`<th class="${c[2]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${data.map((r,i)=>`<tr ${onRow?`class="clickable-row" tabindex="0" onclick="${onRow}( ${i} )" onkeydown="if(event.key==='Enter'){${onRow}(${i})}"`:''}>${cols.map(c=>`<td class="${c[2]||''}" data-label="${esc(String(c[0]).replace(/<[^>]*>/g,''))}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody>${footerHtml?`<tfoot>${footerHtml}</tfoot>`:''}</table></div>` : `<div class="emp">${empty}</div>`;
const P = {
 dash(t){
  const role=window.tradeCurrentProfile?.role;
  if(['trade_admin','director'].includes(role) && window.tradeNegotiationsStatus!=='initialized'){
   const failed=window.tradeNegotiationsStatus==='error';
   const audience=role==='director'?'Diretoria':'Dashboard';
   return card(failed?'Não foi possível carregar os dados':`Carregando informações da ${audience}`,failed?'A consulta ao Supabase não foi concluída. Atualize a página ou confira a conexão e as permissões.':'Consultando negociações, vínculos e validações financeiras no Supabase.','<div class="emp">'+(failed?'Os indicadores reais não foram carregados. Tente atualizar a página ou solicite ao Administrador Trade que confira as permissões.':'Aguarde a conclusão do carregamento…')+'</div>');
  }
  const filtered=uniqueNegotiations(rows());
  const g=agg('grupo',filtered);
  const summary=kpis(filtered);
  if(t==='pend')return filterBar()+summary+card('Fabricantes com pagamentos pendentes','Negociações ainda sem confirmação financeira',pend(filtered));
  if(t==='grupos')return filterBar()+summary+`<div class="g g3">${dashboardBreakdownCard('Negociado por grupo','',g,'neg','',filtered)}${dashboardBreakdownCard('Negociado por classificação','',agg('classe',filtered),'neg','',filtered)}</div>`+dashboardBreakdownCard('Resultado por tipo de ação','Valor negociado em cada ação comercial',agg('acao',filtered),'neg','',filtered);
  if(t==='fab')return filterBar()+summary+`<div class="g g3">${dashboardBreakdownCard('Maiores por valor negociado','',agg('fab',filtered).slice(0,6),'neg','',filtered)}${dashboardBreakdownCard('Maiores por valor confirmado','',agg('fab',filtered).sort((a,b)=>b.rec-a.rec).slice(0,6),'rec','r',filtered)}</div>`+card('Fabricantes com pagamentos pendentes','',pend(filtered));
  if(t==='evolucao'){const data=monthly(filtered).reverse(),totalNegotiated=sum(filtered,r=>Number(r.valor||0)),totalConfirmed=sum(filtered,r=>Number(r.rec||0));const footer=`<tr class="table-total-row"><td><b>Total geral · ${filtered.length} negociações únicas</b></td><td class="n"><b>${BRL(totalNegotiated)}</b></td><td class="n"><b>${BRL(totalConfirmed)}</b></td></tr>`;return filterBar()+summary+card('Evolução mensal','Negociado por competência e confirmado no mês da conferência',vbars(filtered))+card('Detalhe por mês','',tbl([['Mês',r=>MES(r.k)],['Negociado',r=>BRL(r.neg),'n'],['Confirmado',r=>BRL(r.rec),'n']],data,'Sem movimentação no período.',null,footer));}
  return filterBar()+summary+`<div class="g g2">${card('Negociado e confirmado por mês','',vbars(filtered))}${dashboardBreakdownCard('Negociações vinculadas por grupo','',g,'neg','',filtered)}</div>`+card('Negociações por modalidade','Quantidade de acordos e valor negociado, conforme os filtros selecionados.',modalityChart(filtered));
 },
 rel(k){
  if(window.tradeCurrentProfile?.role==='director' && window.tradeNegotiationsStatus!=='initialized'){
   const failed=window.tradeNegotiationsStatus==='error';
   return card(failed?'Relatórios indisponíveis':'Carregando relatórios gerenciais',failed?'Não foi possível consultar os dados reais no Supabase. Nenhum dado demonstrativo será apresentado.':'Consultando negociações e validações financeiras autorizadas para a Diretoria.','<div class="emp">'+(failed?'Atualize a página ou solicite a conferência das permissões ao Administrador Trade.':'Aguarde a conclusão do carregamento…')+'</div>');
  }
  const a=agg(k),filtered=rows(),totalNegotiated=sum(filtered,r=>Number(r.valor||0)),totalConfirmed=sum(filtered,r=>Number(r.rec||0)),totalPending=totalNegotiated-totalConfirmed,totalCount=filtered.length,rate=totalNegotiated?Math.min(100,Math.round(totalConfirmed/totalNegotiated*100)):0;const footer=`<tr class="table-total-row"><td><b>Total geral · ${totalCount} negociações únicas</b></td><td>${totalCount}</td><td class="n"><b>${BRL(totalNegotiated)}</b></td><td class="n"><b>${BRL(totalConfirmed)}</b></td><td class="n"><b>${BRL(totalPending)}</b></td><td><b>${rate}%</b></td></tr>`;return filterBar()+kpis()+card('Resultado consolidado','Valores considerando os filtros selecionados',tbl([['Item',r=>`<b>${esc(r.k)}</b>`],['Negociações',r=>r.n,'n'],['Negociado',r=>BRL(r.neg),'n'],['Confirmado',r=>BRL(r.rec),'n'],['Não confirmado',r=>BRL(r.neg-r.rec),'n'],['Recebido %',r=>`<div class="hb progress-cell"><s><i style="width:${Math.min(100,Math.round(r.rec/(r.neg||1)*100))}%"></i></s></div>`]],a,'Sem dados para os filtros selecionados.',null,footer));}
};
const RELTABS = [['fab','Fabricantes'],['grupo','Grupos'],['classe','Classificações'],['acao','Tipos de ação']];

const localToday = () => {
 const now = new Date();
 return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
};
const notifications = () => {
 const today = localToday();
 return NEG.flatMap(row => {
  if (row.status === 'confirmado') return [];
  const negotiationDate = /^\d{4}-\d{2}-\d{2}$/.test(String(row.negotiation_date || ''))
   ? row.negotiation_date
   : '';
  if (row.status === 'nao_recebido') {
   return [{
    id: row.id, sortDate: negotiationDate || '9999-12-31', title: `${row.fab} · ${row.marca || 'Negociação'}`,
    tag: 'Pagamento não localizado', status: 'nao_recebido', paymentStatus: 'nao_recebido',
    desc: `${negotiationDate ? `Negociada em ${DT(negotiationDate)} · ` : ''}${row.mes ? MES(row.mes) : 'Competência não informada'} · ${BRL(row.valor)} sem localização financeira`
   }];
  }
  if (row.status !== 'aguardando') return [];
  const overdue = Boolean(negotiationDate && negotiationDate < today);
  return [{
   id: row.id, sortDate: negotiationDate || '9999-12-31', title: `${row.fab} · ${row.marca || 'Negociação'}`,
   tag: overdue ? 'Atrasada' : 'Sem confirmação',
   status: overdue ? 'atrasada' : 'aguardando', paymentStatus: 'aguardando',
   desc: `${negotiationDate ? `${overdue ? 'Vencida em' : 'Negociada em'} ${DT(negotiationDate)} · ` : ''}${row.mes ? MES(row.mes) : 'Competência não informada'} · ${BRL(row.valor)} aguardando confirmação`
  }];
 }).sort((a,b) => {
  const rank = { atrasada: 0, nao_recebido: 1, aguardando: 2 };
  const byStatus = rank[a.status] - rank[b.status];
  if (byStatus) return byStatus;
  return a.sortDate.localeCompare(b.sortDate);
 });
};

const GOLDEN_LION_EMBLEM_URL = 'https://images.openai.com/static-rsc-4/fqhtOImxZoG1McPQswuqKgmimgTm0M1koKtMK-EgzDwjFyJDKbhh5uvqsEmzBfKDlZ9XaBpWRG7DvS4U2jfa5WSk2GsVuLamsfxL6Vj5tkEOqyouYS2MaCFa9UeD8gnS4J7Uvmlnugs5dlE0tTw-EjJY_KKLaNu1P6JG6WHIIIE?purpose=inline';

const App = {
 c:null,last:'',notificationChannel:null,notificationRefreshTimer:null,
 lionTitle(title,subtitle=''){
  return `<span class="trade-modal-heading"><span class="trade-modal-emblem-wrap"><img class="trade-modal-emblem" src="${GOLDEN_LION_EMBLEM_URL}" alt="Emblema dourado de leão" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="trade-modal-emblem-fallback" aria-hidden="true">♌</span></span><span class="trade-modal-heading-copy"><span class="trade-modal-heading-title">${esc(title)}</span>${subtitle?`<span class="trade-modal-heading-subtitle">${esc(subtitle)}</span>`:''}</span></span>`;
 },
 resetFilters(){F.ano='';F.meses=[];F.grupo=[];F.classe=[];F.status=[];F.modalidade='all';F.parceiro='';F.aberto='';S.q='';App.go();},
 updatePartnerSearch(value,input){const cursor=Number.isInteger(input?.selectionStart)?input.selectionStart:String(value??'').length;F.parceiro=String(value??'');this.go();const next=document.getElementById('partnerFilter');if(next){next.focus();try{next.setSelectionRange(cursor,cursor);}catch(_){}}},
 toggleFilterMenu(key){F.aberto=F.aberto===key?'':key;App.go();},
 selectFilterValue(key,value){
  if(key==='modalidade')F.modalidade=value||'all';
  else if(key==='ano'){F.ano=value||'';F.meses=[];}
  else return;
  F.aberto='';App.go();
  document.querySelector(`.single-filter-${key} .filter-trigger`)?.focus();
 },
 toggleFilterValue(key,value,checked){if(!Array.isArray(F[key]))return;F[key]=checked?[...new Set([...F[key],value])]:F[key].filter(item=>item!==value);App.go();},
 clearFilter(key){if(Array.isArray(F[key]))F[key]=[];App.go();},
 modal(title,body,buttons='',extraClass=''){
  const m=document.createElement('div');m.className=`md ${extraClass}`;
  m.innerHTML=`<div class="mb"><div class="modal-head"><h3>${title}</h3><button class="icon-btn close-modal" aria-label="Fechar" onclick="this.closest('.md').remove()">×</button></div><div class="f">${body}</div><footer>${buttons||'<button class="btn gh" onclick="this.closest(\'.md\').remove()">Fechar</button>'}</footer></div>`;
  document.body.appendChild(m);m.addEventListener('click',e=>{if(e.target===m)m.remove();});return m;
 },
 menu(){document.body.classList.toggle('open');},
 go(){
  const c=App.c,[a,b]=location.hash.slice(1).split('/'),p=c.pages[a]?a:c.nav[0].id,pg=c.pages[p],t=b||(pg.tabs&&pg.tabs[0][0]);
  document.body.classList.remove('open');if(a!==App.last){S.q='';S.onQueryChange=null;}App.last=a;
  document.querySelectorAll('nav a').forEach(x=>x.classList.toggle('on',x.dataset.p===p));
  App.refreshHeader();
  App.refreshNotificationUI();
  $('#h1').textContent=pg.title;$('#sub').textContent=pg.sub;$('#acts').innerHTML=pg.acts?pg.acts():'';
  $('#tabs').style.display=pg.tabs?'flex':'none';$('#tabs').innerHTML=(pg.tabs||[]).map(([i,l])=>`<a href="#${p}/${i}" class="${i===t?'on':''}">${l}</a>`).join('');
  $('#view').innerHTML=pg.render(t);$('#view').className='in';
 },
 refreshNotificationUI(){
  const count=$('.notification-count');
  if(count)count.textContent=String(notifications().length);
  const modal=document.querySelector('.md.notification-modal');
  if(modal)App.renderNotificationList(modal);
 },
 renderNotificationList(modal){
  const target=modal?.querySelector('[data-notification-content]');
  if(!target)return;
  const list=notifications();
  target.innerHTML=list.length?`<div class="notification-list">${list.map(n=>`<button type="button" class="notification-item" data-notification-id="${esc(n.id)}" data-notification-status="${esc(n.paymentStatus)}"><span class="notification-dot ${n.status}"></span><span class="notification-copy"><b>${esc(n.title)}</b><small>${esc(n.desc)}</small></span><span class="notification-tag">${esc(n.tag)}</span></button>`).join('')}</div>`:'<div class="empty-state"><b>Nenhuma notificação importante</b><span>As negociações atrasadas ou sem confirmação aparecerão aqui.</span></div>';
  target.querySelectorAll('[data-notification-id]').forEach(button=>button.addEventListener('click',()=>{
   const id=button.dataset.notificationId;
   const paymentStatus=button.dataset.notificationStatus;
   modal.remove();
   App.openNotificationDetails(id,paymentStatus);
  }));
 },
 openNotificationDetails(id,paymentStatus){
  const role=App.c?.roleKey;
  const destination=role==='admin'?'#neg/todas':(paymentStatus==='nao_recebido'?'#conf/nao_localizados':'#conf/aguardando');
  const openDetails=()=>{
   const handler=role==='admin'?A.details:A.financeDetails;
   if(typeof handler==='function')handler(id);
   else toast('Não foi possível abrir os detalhes. Atualize a lista de negociações e tente novamente.');
  };
  if(location.hash!==destination){
   window.addEventListener('hashchange',()=>window.setTimeout(openDetails,0),{once:true});
   location.hash=destination;
  }else{
   App.go();
   window.setTimeout(openDetails,0);
  }
 },
 openNotifications(){
  document.querySelector('.md.notification-modal')?.remove();
  const modal=App.modal(App.lionTitle('Notificações importantes','Alertas e pendências que merecem sua atenção.'),'<div data-notification-content></div>','<button class="btn gh" onclick="this.closest(\'.md\').remove()">Fechar</button>','notification-modal');
  App.renderNotificationList(modal);
 },
 watchNotificationChanges(refresh){
  const db=window.tradeSupabase;
  const userId=window.tradeCurrentUser?.id;
  const role=App.c?.roleKey||'session';
  if(this.notificationChannel||!db||typeof db.channel!=='function'||typeof refresh!=='function')return;
  const scheduleRefresh=()=>{
   if(this.notificationRefreshTimer)clearTimeout(this.notificationRefreshTimer);
   this.notificationRefreshTimer=setTimeout(async()=>{
    this.notificationRefreshTimer=null;
    try{await refresh();}
    catch(error){console.warn('TRADE CONTROL · não foi possível atualizar as notificações em tempo real:',error);}
   },500);
  };
  const channel=db.channel(`trade-notifications-${userId||role}`)
   .on('postgres_changes',{event:'*',schema:'public',table:'negotiations'},scheduleRefresh)
   .on('postgres_changes',{event:'*',schema:'public',table:'financial_validations'},scheduleRefresh)
   .subscribe(status=>{
    if(status==='SUBSCRIBED')console.info('TRADE CONTROL: notificações em tempo real conectadas.');
    else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('TRADE CONTROL: conexão Realtime indisponível para notificações.',status);
   });
  this.notificationChannel=channel;
  window.addEventListener('beforeunload',()=>{
   if(this.notificationRefreshTimer)clearTimeout(this.notificationRefreshTimer);
   if(this.notificationChannel){db.removeChannel(this.notificationChannel);this.notificationChannel=null;}
  },{once:true});
 },
 settings(){if(!['admin','financeiro'].includes(App.c.roleKey))return;location.hash='#settings';},
 saveProfile(form){
  const p=PERFIS[App.c.roleKey];p.name=form.querySelector('[name="displayName"]').value.trim()||p.name;
  if(App.c.roleKey==='admin')p.email=form.querySelector('[name="profileEmail"]').value.trim();
  const file=form.querySelector('[name="profilePhoto"]').files[0];
  const previewMessage='Prévia atualizada nesta sessão. A gravação permanente do perfil Trade ainda não está integrada.';
  if(file){const reader=new FileReader();reader.onload=()=>{p.photo=reader.result;toast(previewMessage);App.go();};reader.readAsDataURL(file);}else{toast(previewMessage);App.go();}
 },
 init(c){
  App.c=c;document.title=c.title;
  if(['admin','financeiro'].includes(c.roleKey)&&!c.nav.some(n=>n.id==='settings'))c.nav.push({id:'settings',label:'Configurações',icon:'settings'});
  document.body.innerHTML=`<aside class="sb"><div class="brand-wrap"><img class="logo" src="assets/logo-transparent.png" alt="Grupo Zanol & Thomaz"></div><div class="role">${c.role}</div><nav>${c.nav.map(n=>`<a href="#${n.id}" data-p="${n.id}"><svg viewBox="0 0 24 24">${I[n.icon]}</svg>${n.label}</a>`).join('')}</nav><div class="side-foot"><span>TRADE CONTROL</span><small>Gestão de acordos comerciais</small></div></aside><div class="ov" onclick="App.menu()"></div><main><header class="top"><button class="bg" onclick="App.menu()" aria-label="Abrir menu">☰</button><div class="page-heading"><h1 id="h1"></h1><p id="sub"></p></div><div class="top-right"><div id="acts"></div><div class="user-ident">${c.roleKey==='diretoria'?'':`<span class="avatar" id="topAvatar">${esc((PERFIS[c.roleKey].name||'U').slice(0,1).toUpperCase())}</span>`}<span class="user-text"><b id="topName">${esc(PERFIS[c.roleKey].name)}</b><small>${c.role}</small></span></div>${c.roleKey!=='diretoria'?`<button class="icon-btn notification-btn" onclick="App.openNotifications()" aria-label="Notificações"><svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><i class="notification-count">${notifications().length}</i></button>`:''}</div></header><div class="tabs" id="tabs"></div><section id="view"></section></main><div id="toast"></div>`;
  App.refreshHeader();
  document.addEventListener('click',event=>{
   if(!F.aberto)return;
   const target=event.target instanceof Element?event.target:null;
   if(target?.closest('.multi-filter, .single-filter'))return;
   F.aberto='';
   document.querySelector('.multi-menu')?.remove();
   document.querySelectorAll('.filter-trigger[aria-expanded="true"]').forEach(button=>button.setAttribute('aria-expanded','false'));
  });
  addEventListener('hashchange',App.go);App.go();
 },
 refreshHeader(){const p=PERFIS[App.c.roleKey];if($('#topName'))$('#topName').textContent=p.name;if($('#topAvatar')){if(p.photo)$('#topAvatar').innerHTML=`<img src="${p.photo}" alt="Foto do perfil">`;else $('#topAvatar').textContent=(p.name||'U').slice(0,1).toUpperCase();}}
};
