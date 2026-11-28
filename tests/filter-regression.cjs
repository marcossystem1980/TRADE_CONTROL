/* Testes de regressão do motor compartilhado de filtros.
   Executar na raiz do projeto: node tests/filter-regression.cjs */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sourcePath = path.join(__dirname, '..', 'frontend', 'trade-control', 'js', 'core.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const start = source.indexOf('const normalizeFilterValue =');
const end = source.indexOf('/* Filtros de seleção múltipla', start);
if (start < 0 || end < 0) throw new Error('Motor compartilhado de filtros não localizado em core.js.');
const block = source.slice(start, end);
const normalizePartnerName = value => String(value ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR');
const base = { ano: '', meses: [], grupo: [], classe: [], status: [], modalidade: 'all', parceiro: '' };
function filter(filters, rows) {
  const context = { F: filters, normalizePartnerName };
  vm.createContext(context);
  vm.runInContext(`${block}\nthis.filterRows = filterRows;`, context);
  return context.filterRows(rows);
}
function expectIds(label, actual, expected) {
  const found = actual.map(row => row.id).sort();
  const wanted = [...expected].sort();
  if (JSON.stringify(found) !== JSON.stringify(wanted)) {
    throw new Error(`${label}: esperado ${wanted.join(', ') || '(vazio)'}, recebido ${found.join(', ') || '(vazio)'}`);
  }
  console.log(`✓ ${label}`);
}
const adminRows = [
  { id:'adm-1', reference_month:'2026-09-01', mes:'2026-09', grupos:[{name:'FÊNIX'}], classes:[{name:'GENERICOS'}], status:'aguardando', fab:'Farmacêutica Áurea', modalidade:'farmarcas' },
  { id:'adm-2', reference_month:'2026-10-01', mes:'2026-10', grupos:[{name:'CELLA'},{name:'ZTT'}], classes:[{name:'FRALDAS'}], status:'confirmado', fab:'Outro Fabricante', modalidade:'proprio' }
];
const financeRows = [
  { id:'fin-1', reference_month:'2026-09-01', mes:'2026-09', grupos:['FÊNIX'], classes:['GENERICOS'], status:'aguardando', payment_result:'pending', fab:'Farmacêutica Áurea', modalidade:'farmarcas' },
  { id:'fin-2', reference_month:'2026-10-01', mes:'2026-10', grupos:['CELLA','ZTT'], classes:['FRALDAS'], status:'confirmado', payment_result:'confirmed', fab:'Outro Fabricante', modalidade:'proprio' }
];
for (const [role, rows] of [['ADM', adminRows], ['Financeiro', financeRows]]) {
  expectIds(`${role}: grupo sem diferença de acento`, filter({...base, grupo:['FENIX']}, rows), [rows[0].id]);
  expectIds(`${role}: classificação sem diferença de acento`, filter({...base, classe:['GENÉRICOS']}, rows), [rows[0].id]);
  expectIds(`${role}: ano e mês`, filter({...base, ano:'2026', meses:['09']}, rows), [rows[0].id]);
  expectIds(`${role}: modalidade`, filter({...base, modalidade:'farmarcas'}, rows), [rows[0].id]);
  expectIds(`${role}: fornecedor sem diferença de acento`, filter({...base, parceiro:'AUREA'}, rows), [rows[0].id]);
  expectIds(`${role}: situação aguardando`, filter({...base, status:['aguardando']}, rows), [rows[0].id]);
  expectIds(`${role}: sem filtro retorna todos os períodos`, filter({...base}, rows), rows.map(row => row.id));
}
expectIds('Seleção múltipla usa OR dentro do grupo', filter({...base, grupo:['CELLA','FENIX']}, adminRows), ['adm-1','adm-2']);
expectIds('Campos diferentes combinam com AND', filter({...base, grupo:['FENIX'], classe:['FRALDAS']}, adminRows), []);
expectIds('Modalidade não informada localiza registros sem modalidade', filter({...base, modalidade:'nao_informada'}, [{id:'unknown', mes:'2026-01', status:'aguardando', fab:'Fornecedor', modalidade:null}]), ['unknown']);
const core = source;
if (!core.includes("resetFilters(){F.ano='';F.meses=[];")) throw new Error('Limpar filtros deve remover ano e mês.');
if (!core.includes("singleFilter('ano','Ano',yearItems")) throw new Error('Ano deve usar o seletor personalizado compartilhado.');
if (!core.includes("singleFilter('modalidade','Modalidade',modalityOptions")) throw new Error('Modalidade deve usar o seletor personalizado compartilhado.');
if (!core.includes("target?.closest('.multi-filter, .single-filter')")) throw new Error('Cliques dentro dos seletores single precisam preservar a caixa aberta.');
if (!core.includes("else if(key==='ano'){F.ano=value||'';F.meses=[];}")) throw new Error('Selecionar ano deve limpar seleção de meses.');
if (!core.includes("if(key==='modalidade')F.modalidade=value||'all';")) throw new Error('Selecionar modalidade deve atualizar o filtro compartilhado.');
if (!core.includes('role=\"radiogroup\"') || !core.includes('type=\"radio\"')) throw new Error('Seletores de escolha única precisam manter seleção por rádio acessível.');
if (core.includes('Os valores por grupo e classificação representam negociações vinculadas')) throw new Error('Aviso de sobreposição ainda está no motor de telas.');
const financeSource = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'trade-control', 'js', 'financeiro.js'), 'utf8');
if (!financeSource.includes('const rowsForMetrics = () => filteredRows(tab);')) throw new Error('Indicadores do Financeiro devem usar a mesma lista filtrada da aba atual.');
if (!financeSource.includes('allowed.includes(row.payment_result) && matchesFinanceQuickSearch(row)')) throw new Error('A listagem do Financeiro deve combinar aba de situação e busca rápida.');
if (!core.includes('const footer=`<tr class=\"table-total-row\"><td><b>Total geral · ${pendingRows.length} negociações</b>')) throw new Error('A tabela de pendências do Dashboard deve apresentar total geral.');
console.log('✓ Limpar filtros remove o recorte de período');
console.log('✓ Seletores de modalidade e ano usam menus personalizados acessíveis');
console.log('✓ Menus de escolha única não fecham ao interagir com seu conteúdo');
console.log('✓ Selecionar ano exibe todos os meses');
console.log('✓ Aviso solicitado removido das telas');
console.log('✓ Indicadores do Financeiro respeitam a aba e a busca ativa');
console.log('✓ Dashboard de pendências apresenta total geral');
console.log('Todos os testes do motor compartilhado de filtros passaram.');
