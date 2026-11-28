# TRADE CONTROL V6.3.3 — Totais organizados nos Dashboards

**Base:** TRADE CONTROL V6.3.2 — Filtros e totais
**Escopo:** fechamento visual dos painéis de resumo nos ambientes ADM e Diretoria e refinamento do detalhamento por grupo/classificação.

## 1. Totais nos painéis

- Os painéis por grupo, classificação, tipo de ação, fabricante, modalidade e evolução mensal recebem rodapés padronizados.
- Os rodapés mostram a quantidade de negociações no filtro e os valores negociado/confirmado aplicáveis ao painel.
- A totalização utiliza uma lista deduplicada por ID de negociação. Não soma as linhas de categoria para produzir o total geral.
- O mesmo componente visual é utilizado pelo Dashboard do ADM e pelo Dashboard da Diretoria, por meio de `P.dash()` compartilhado em `core.js`.

## 2. Filtros de grupo e classificação nos próprios painéis

- Quando um grupo está selecionado, o painel “Negociado por grupo” mostra somente os grupos selecionados presentes nas negociações filtradas.
- Quando uma classificação está selecionada, o painel de classificação mostra somente as classificações selecionadas presentes nas negociações filtradas.
- Os demais painéis continuam apresentando categorias relacionadas às negociações que passaram pelos filtros gerais.
- Valores e quantidade são agregados por vínculo na categoria; o rodapé do Dashboard representa a base de negociações únicas do filtro.

## 3. Regras preservadas

- Não há alteração de tabelas, views, RPCs, RLS, autenticação, storage, cadastros de lojas ou vínculos Farmarcas.
- Não há migração SQL necessária.
- O Dashboard da Diretoria continua no modo demonstrativo já documentado na V6.3.2; a atualização aperfeiçoa sua apresentação, mas não converte seus dados demonstrativos em dados reais do Supabase.
- Os filtros e os totais do ADM continuam sendo alimentados pelo conjunto real carregado no módulo de negociações.

## 4. Arquivos alterados

- `frontend/trade-control/js/core.js`
- `frontend/trade-control/css/style.css`
- `tests/dashboard-summary-regression.cjs` (novo)
- `docs/ATUALIZACAO_V633_TOTAIS_DASHBOARD_ADM_DIRETORIA.md` (novo)
- `BUILD_METADATA_V633.json` (novo)

## 5. Validação

- Testes automatizados de filtro por grupo/classificação, categoria múltipla e totalização por negociações únicas.
- `node --check` nos arquivos JavaScript do projeto.
- Parsing CSS, referências locais, IDs HTML e integridade do ZIP.
- Não foi executada sessão autenticada contra o Supabase remoto nem teste visual completo em navegador; validar os resultados finais com contas reais no Live Server.
