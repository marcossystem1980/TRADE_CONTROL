const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '../frontend/trade-control');
const read = (file) => fs.readFileSync(path.join(projectRoot, file), 'utf8');

const realNegotiation = {
  id: 'real-negotiation-001',
  code: 'NEG-2026-001',
  supplier_id: 'supplier-001',
  supplier_name: 'Fornecedor Real Ltda.',
  brand_id: null,
  brand_name: 'Marca Real',
  commercial_group_id: 'group-cella',
  commercial_group: 'CELLA',
  classification_id: 'class-leites',
  classification: 'LEITES',
  action_type_id: 'action-001',
  action_type: 'Acordo comercial',
  description: 'Acordo comercial — Marca Real',
  negotiation_date: '2026-10-08',
  reference_month: '2026-10-01',
  amount: 12500,
  payment_result: 'confirmed',
  validated_at: '2026-10-10T12:30:00Z',
  validated_by_name: 'Equipe Financeira',
  created_by: 'trade-admin-id',
  created_at: '2026-10-08T12:00:00Z',
  updated_at: '2026-10-10T12:30:00Z',
  modality: 'proprio',
  period_months: 1,
  details: 'Registro real vindo do mock Supabase.',
  renewed_from_negotiation_id: null
};

const responses = {
  commercial_groups: [{ id: 'group-cella', code: 'CELLA', name: 'CELLA', is_active: true, display_order: 1 }],
  classifications: [{ id: 'class-leites', code: 'LEITES', name: 'LEITES', is_active: true, display_order: 1 }],
  commercial_stores: [],
  v_trade_negotiations: [realNegotiation],
  negotiation_commercial_groups: [{ negotiation_id: realNegotiation.id, commercial_group_id: 'group-cella' }],
  negotiation_classifications: [{ negotiation_id: realNegotiation.id, classification_id: 'class-leites' }],
  negotiations: [],
  negotiation_commercial_stores: []
};

const queryLog = [];
class MockQuery {
  constructor(table) { this.table = table; this.calls = []; }
  select(value) { this.calls.push(['select', value]); return this; }
  order(...args) { this.calls.push(['order', ...args]); return this; }
  in(...args) { this.calls.push(['in', ...args]); return this; }
  eq(...args) { this.calls.push(['eq', ...args]); return this; }
  range() { queryLog.push({ table: this.table, calls: [...this.calls] }); return Promise.resolve({ data: responses[this.table] || [], error: null }); }
  then(resolve, reject) { queryLog.push({ table: this.table, calls: [...this.calls] }); return Promise.resolve({ data: responses[this.table] || [], error: null }).then(resolve, reject); }
}

const window = {
  tradeCurrentUser: { id: 'director-user-id', email: 'diretoria@example.com' },
  tradeCurrentProfile: { id: 'director-user-id', role: 'director', is_active: true, full_name: 'Diretoria' },
  tradeDirectorDataMode: 'supabase',
  tradeSupabase: { from: (table) => new MockQuery(table) },
  addEventListener() {},
  setInterval() {},
  console
};
const document = { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; } };
const A = {};
const CAD = { grupos: [], classes: [] };
const ST = { aguardando: ['Aguardando', 'warn'], confirmado: ['Confirmado', 'ok'], nao_recebido: ['Não localizado', 'bad'] };
const NEG = [];
const App = {
  c: { roleKey: 'diretoria', pages: {} },
  go() {},
  watchNotificationChanges() {}
};
const context = {
  window, document, A, CAD, ST, NEG, App, S: { q: '', fn: null }, F: {},
  console, setTimeout, clearTimeout, URLSearchParams,
  BRL: (n) => `R$ ${Number(n || 0).toFixed(2)}`,
  esc: (value) => String(value ?? '').replace(/[&<>"']/g, ''),
  toast() {},
  periodProgressByCalendar() { return null; },
  isFarmarcasName() { return false; },
  localStorage: { getItem() { return null; }, setItem() {} }
};
vm.createContext(context);

(async () => {
  vm.runInContext(read('js/admin-catalogs.js'), context, { filename: 'admin-catalogs.js' });
  await window.TradeAdminCatalogs.initReadOnly();
  assert.equal(window.tradeCatalogStatus, 'initialized');
  assert.equal(CAD.grupos[0], 'CELLA');
  assert.equal(CAD.classes[0], 'LEITES');
  for (const key of ['new', 'editCad', 'saveCatalog', 'removeCad', 'deactivateCatalog']) {
    assert.equal(A[key], undefined, `Diretoria não deve expor A.${key}`);
  }

  vm.runInContext(read('js/admin-negotiations.js'), context, { filename: 'admin-negotiations.js' });
  const result = await window.TradeAdminNegotiations.initReadOnly();
  assert.equal(result, true);
  assert.equal(window.tradeNegotiationsStatus, 'initialized');
  assert.equal(NEG.length, 1);
  assert.equal(NEG[0].id, realNegotiation.id);
  assert.equal(NEG[0].fab, 'Fornecedor Real Ltda.');
  assert.equal(NEG[0].valor, 12500);
  assert.equal(NEG[0].status, 'confirmado');
  assert.equal(NEG[0].grupo, 'CELLA');
  assert.equal(NEG[0].classe, 'LEITES');
  for (const key of ['nova', 'toggleSpecificStores', 'startNewNegotiation', 'editNeg', 'renewNeg', 'chooseHistoricalModality', 'saveNegotiation']) {
    assert.equal(A[key], undefined, `Diretoria não deve expor A.${key}`);
  }
  assert.ok(queryLog.some(entry => entry.table === 'v_trade_negotiations'), 'deve consultar a view real de negociações');
  assert.ok(queryLog.some(entry => entry.table === 'negotiation_commercial_groups'), 'deve consultar vínculos de grupos');
  assert.ok(queryLog.some(entry => entry.table === 'negotiation_classifications'), 'deve consultar vínculos de classificações');
  assert.ok(queryLog.every(entry => entry.calls.every(([method]) => ['select', 'order', 'in', 'eq'].includes(method))), 'o fluxo da Diretoria deve fazer somente consultas');

  const core = read('js/core.js');
  const pageBoot = read('js/page-boot.js');
  assert.match(core, /role\s*===\s*'director'\s*&&\s*window\.tradeDirectorDataMode\s*!==\s*'supabase'/);
  assert.doesNotMatch(core, /Com divergência|c\('divergencia'\)/, 'Diretoria não deve usar estado de pagamento que não existe no enum do banco');
  assert.ok(pageBoot.indexOf("window.tradeDirectorDataMode = 'supabase'") < pageBoot.indexOf("await loadScript('js/core.js')"), 'modo Supabase deve ser ativado antes do core.js');
  assert.match(pageBoot, /TradeAdminCatalogs\.initReadOnly\(\)/);
  assert.match(pageBoot, /TradeAdminNegotiations\.initReadOnly\(\)/);
  assert.doesNotMatch(pageBoot, /dados da Diretoria ainda estão em integração/i);

  console.log('✓ Diretoria carrega catálogos mínimos do Supabase.');
  console.log('✓ Dashboard recebe negociações reais normalizadas no mesmo formato do ADM.');
  console.log('✓ Vínculos de grupo e classificação são carregados.');
  console.log('✓ A camada de interface da Diretoria não expõe ações de escrita.');
  console.log('✓ Fluxo da Diretoria executa somente consultas SELECT.');
  console.log('✓ Dados demonstrativos são desativados antes da inicialização do core.');
  console.log('Todos os testes de integração isolada da Diretoria passaram.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
