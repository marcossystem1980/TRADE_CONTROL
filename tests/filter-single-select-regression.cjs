/* Testes dos seletores personalizados de Modalidade e Ano. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'trade-control', 'js', 'core.js'), 'utf8');
let focused = false;
const document = {
  querySelector(selector) {
    if (selector.includes('single-filter-')) return { focus() { focused = true; } };
    return null;
  }
};
const window = { tradeCurrentProfile: null, tradeDirectorDataMode: 'supabase' };
const context = { window, document, location: { hash: '' }, console, setTimeout, clearTimeout };
vm.createContext(context);
vm.runInContext(`${source}\nthis.__test = { singleFilter, F, App };`, context);
const { singleFilter, F, App } = context.__test;

F.aberto = 'modalidade';
const modality = singleFilter('modalidade', 'Modalidade', [
  ['all', 'Todas as modalidades'], ['proprio', 'Trade Próprio'],
  ['farmarcas', 'Trade Farmarcas'], ['nao_informada', 'Não informada']
], 'Todas as modalidades', 'Todas');
if (!modality.includes('single-filter-modalidade') || !modality.includes('role="radiogroup"')) throw new Error('Modalidade não renderizou o seletor compartilhado.');
if (!modality.includes('type="radio"') || modality.includes('<select')) throw new Error('Modalidade deve usar opções de escolha única personalizadas.');
console.log('✓ Modalidade renderiza menu personalizado com seleção única.');

F.aberto = 'ano';
const year = singleFilter('ano', 'Ano', [['', 'Todos os anos'], ['2026', '2026'], ['2025', '2025']], 'Todos os anos', 'Todos');
if (!year.includes('single-filter-ano') || !year.includes('2026')) throw new Error('Ano não renderizou as opções disponíveis.');
console.log('✓ Ano exibe Todos os anos e os anos disponíveis.');

App.go = () => {};
App.selectFilterValue('ano', '2025');
if (F.ano !== '2025' || F.meses.length !== 0 || F.aberto !== '') throw new Error('Selecionar ano não atualizou o recorte como esperado.');
if (!focused) throw new Error('O foco não retornou ao acionador depois da seleção do ano.');
console.log('✓ Selecionar ano limpa meses, fecha o menu e devolve o foco.');

App.selectFilterValue('modalidade', 'farmarcas');
if (F.modalidade !== 'farmarcas' || F.aberto !== '') throw new Error('Selecionar modalidade não atualizou o filtro.');
App.selectFilterValue('modalidade', '');
if (F.modalidade !== 'all') throw new Error('Limpar modalidade não restaurou Todas as modalidades.');
console.log('✓ Modalidade atualiza o filtro e permite retornar a Todas.');

const outsideClick = source.includes("target?.closest('.multi-filter, .single-filter')");
if (!outsideClick) throw new Error('O fechamento por clique externo não reconhece o novo seletor.');
console.log('✓ Clique externo preserva interação dentro de ambos os tipos de seletor.');
console.log('Todos os testes dos seletores de escolha única passaram.');
