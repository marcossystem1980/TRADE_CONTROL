/* Regressão dos painéis resumidos do Dashboard ADM/Diretoria.
   Executar na raiz: node tests/dashboard-summary-regression.cjs */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'trade-control', 'js', 'core.js'), 'utf8');
const start = source.indexOf('/* Agregações por categoria usam o mesmo conjunto filtrado da tela.');
const end = source.indexOf('const monthly =', start);
if (start < 0 || end < 0) throw new Error('Funções de agregação/totalização do Dashboard não localizadas.');
const block = source.slice(start, end);
const normalizePartnerName = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR');
const base = { ano:'', meses:[], grupo:[], classe:[], status:[], modalidade:'all', parceiro:'' };
const data = [
  {id:'n1', mes:'2026-11', grupos:['CELLA','ZTT'], classes:['FRALDAS'], grupo:'CELLA · ZTT', classe:'FRALDAS', valor:100, rec:0},
  {id:'n2', mes:'2026-11', grupos:['CELLA'], classes:['CONVENIENCIA'], grupo:'CELLA', classe:'CONVENIENCIA', valor:200, rec:50},
  {id:'n3', mes:'2026-11', grupos:['FÊNIX'], classes:['SUPLEMENTO'], grupo:'FÊNIX', classe:'SUPLEMENTO', valor:50, rec:50}
];
function makeContext(filters) {
  const context = {
    F: filters,
    NEG: data,
    normalizePartnerName,
    sum: (rows, fn) => rows.reduce((total,row) => total + fn(row), 0),
    BRL: value => `R$ ${Number(value).toFixed(2).replace('.', ',')}`,
    esc: value => String(value ?? ''),
    rows: null
  };
  vm.createContext(context);
  const filterStart = source.indexOf('const normalizeFilterValue =');
  const filterEnd = source.indexOf('/* Filtros de seleção múltipla', filterStart);
  vm.runInContext(source.slice(filterStart, filterEnd) + '\nthis.filterRows = filterRows; this.rowFilterValues = rowFilterValues; this.hasSelectedValue = hasSelectedValue;', context);
  vm.runInContext('this.rows = () => filterRows(NEG);', context);
  vm.runInContext(block + '\nthis.agg = agg; this.uniqueNegotiations = uniqueNegotiations; this.dashboardTotalStrip = dashboardTotalStrip;', context);
  return context;
}
function assert(condition, message) { if (!condition) throw new Error(message); console.log(`✓ ${message}`); }

const ctx = makeContext({...base, grupo:['CELLA']});
const groupItems = ctx.agg('grupo');
const groupNames = groupItems.map(item => item.k).sort();
assert(JSON.stringify(groupNames) === JSON.stringify(['CELLA']), 'Filtro CELLA restringe o gráfico de grupos somente a CELLA.');
const classItems = ctx.agg('classe');
assert(classItems.length === 2 && classItems.reduce((n,item)=>n+item.neg,0) === 300, 'Filtro CELLA mantém as classificações das negociações filtradas.');
const strip = ctx.dashboardTotalStrip(ctx.rows(), [{key:'valor',label:'Total negociado'}]);
assert(strip.includes('2 negociações') && strip.includes('R$ 300,00'), 'Rodapé usa duas negociações únicas e valor total do filtro, sem repetir valor por vínculo.');

const noGroup = makeContext({...base});
const allGroups = noGroup.agg('grupo');
assert(allGroups.length === 3, 'Sem filtro, categorias múltiplas aparecem uma vez cada no detalhamento por grupo.');
const uniqueTotal = noGroup.dashboardTotalStrip(noGroup.rows(), [{key:'valor',label:'Total negociado'}]);
assert(uniqueTotal.includes('3 negociações') && uniqueTotal.includes('R$ 350,00'), 'Total geral usa a base de três negociações únicas, não a soma das três linhas de grupo.');
const classFiltered = makeContext({...base, classe:['SUPLEMENTO']});
assert(classFiltered.agg('classe').map(item=>item.k).join(',') === 'SUPLEMENTO', 'Filtro de classificação restringe o próprio painel à classificação selecionada.');

for (const file of ['admin.js','diretoria.js']) {
  const page = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'trade-control', 'js', file), 'utf8');
  assert(page.includes('render:t=>P.dash(t)'), `${file} reutiliza os painéis compartilhados do Dashboard.`);
}
console.log('Todos os testes de painéis e totalização passaram.');
