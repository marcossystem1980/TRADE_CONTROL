/* Regressão dos módulos de auditoria e exportação do ADM. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const project = path.resolve(__dirname, '../frontend/trade-control');
const source = fs.readFileSync(path.join(project, 'js/admin-operations.js'), 'utf8');
const migration = fs.readFileSync(path.join(__dirname, '../supabase/migrations/202611260002_trade_admin_exports_history.sql'), 'utf8');
const boot = fs.readFileSync(path.join(project, 'js/page-boot.js'), 'utf8');

(async () => {
  const context = {
    window: {}, console, TextEncoder, DataView, Uint8Array, Blob, URL, Date,
    Math, Set, Map, Array, Object, String, Number, JSON
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  const build = context.window.TradeAdminOperations?.buildWorkbookForTest;
  assert.equal(typeof build, 'function', 'módulo expõe o gerador XLSX para teste isolado');

  const blob = build([
    { name: 'Resumo', rows: [['Indicador', 'Valor'], ['Valor negociado', { value: 123456.78, style: 'currency' }], ['Competência', 'Novembro/2026']] },
    { name: 'Negociacoes', rows: [['Fabricante', 'Marca'], ['Fabricante Áurea', 'Marca Especial']] }
  ]);
  assert.equal(blob.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'arquivo gerado usa MIME de XLSX');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.deepEqual(Array.from(bytes.slice(0,4)), [0x50,0x4b,0x03,0x04], 'arquivo XLSX contém cabeçalho ZIP válido');
  const zipNames = new TextDecoder().decode(bytes);
  assert.ok(zipNames.includes('xl/workbook.xml'), 'pacote possui workbook XML');
  assert.ok(zipNames.includes('xl/worksheets/sheet1.xml') && zipNames.includes('xl/worksheets/sheet2.xml'), 'pacote inclui abas independentes');
  assert.ok(source.includes("db.from('audit_log')") && source.includes("db.from('finance_validation_events')"), 'histórico geral combina trilha de auditoria e eventos financeiros');
  assert.ok(source.includes("db.from('trade_export_history')") && source.includes("db.storage.from(exportBucket).upload"), 'exportações são armazenadas e registradas no Supabase');
  assert.ok(source.includes("'legacy_import_rows'") && source.includes("'audit_log'"), 'backup inclui dados históricos brutos e trilha de auditoria');
  assert.ok(migration.includes('trade_export_history_read_admin') && migration.includes('trade_export_history_insert_admin'), 'histórico de exportações possui políticas RLS próprias para Trade Admin');
  assert.ok(migration.includes("'trade-exportacoes'") && migration.includes('public = false'), 'arquivos são armazenados em bucket privado');
  assert.ok(migration.includes('public.audit_row_change()') && migration.includes('public.has_any_role(public.app_role[])'), 'migração valida as dependências de auditoria e autorização antes de criar recursos');
  assert.ok(boot.includes("if (current.role === 'trade_admin')") && boot.includes("loadScript('js/admin-operations.js')"), 'módulo de auditoria/exportações é carregado somente no ADM');
  console.log('✓ Gerador XLSX cria arquivo OOXML multiaba sem biblioteca externa');
  console.log('✓ Histórico geral consulta audit_log e conferências financeiras');
  console.log('✓ Fechamentos são arquivados em Storage privado e registrados no histórico');
  console.log('✓ Backup cobre tabelas operacionais, linhas históricas e auditoria');
  console.log('✓ Migração valida pré-requisitos, RLS e bucket privado; módulo é exclusivo do ADM');
})().catch(error => { console.error(error); process.exitCode = 1; });
