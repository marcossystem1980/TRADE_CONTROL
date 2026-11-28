# TRADE CONTROL V6.3.2 — Filtros consistentes e totais

**Base:** TRADE CONTROL V6.3.1 — Lojas específicas por negociação FARMARCAS  
**Escopo:** correção do motor de filtros compartilhado por ADM e Financeiro, padronização dos filtros de situação e inclusão de totais de consulta.

## 1. Filtros

- O motor `filterRows` permanece centralizado em `js/core.js` e atende às duas áreas.
- Grupos e classificações são comparados sem diferença entre maiúsculas/minúsculas, acentos e espaços, e aceitam valores carregados como strings ou objetos.
- O campo de competência aceita `reference_month` e o formato derivado `mes`.
- A seleção de ano limpa a seleção de meses; o ano selecionado passa a mostrar todos os meses.
- **Limpar filtros** agora remove também ano e mês, mostrando todos os períodos. A abertura inicial continua no mês corrente.
- Filtros de grupo e classificação passam a incluir cadastros inativos para permitir consultar negociações históricas vinculadas a esses itens.
- Nas telas de Negociações do ADM e Conferência do Financeiro, o filtro adicional de situação foi removido porque as abas já separam as situações. A tela de Conferência do ADM mantém o filtro de situação, pois não possui abas equivalentes.

## 2. Totais

- KPIs de resumo passam a aparecer nas abas do Dashboard ADM, usando o conjunto filtrado de negociações únicas.
- A evolução mensal inclui quantidade de negociações por competência e rodapé com os totais gerais filtrados.
- Relatórios consolidados incluem rodapé de total geral, calculado uma única vez por negociação a partir do conjunto filtrado, nunca pela soma dos vínculos por grupo/classificação.
- As tabelas de Negociações do ADM, Conferência do ADM e Conferência do Financeiro exibem totais do conjunto efetivamente listado.
- O Financeiro exibe quantidade de negociações no filtro, valor total negociado, valor confirmado e valor aguardando.
- A busca rápida de identificação PIX/marca atualiza simultaneamente a tabela e os indicadores, usando o mesmo texto de pesquisa sem diferença de acento. Os indicadores respeitam também a aba de situação aberta (Aguardando, Confirmadas ou Não localizados), exatamente como a tabela.
- Removida a mensagem sobre valores por grupo/classificação poderem se repetir.

## 3. Regras preservadas

- Filtros de grupo/classificação continuam usando lógica OR dentro de cada seleção e AND entre campos diferentes.
- Competência continua sendo a referência mensal da negociação; data de conferência permanece separada.
- A soma de valores totais sempre parte da lista-base filtrada (uma linha por negociação). Totais por categoria continuam sendo calculados por vínculo, sem alterar os dados nem os vínculos existentes.
- Nenhuma alteração de banco, RLS, RPC, Auth, Storage, lojas, notificações ou regras de validação financeira.
- A área Diretoria continua no modo demonstrativo que já existia nesta base.

## 4. Arquivos alterados

- `frontend/trade-control/js/core.js`
- `frontend/trade-control/js/admin-catalogs.js`
- `frontend/trade-control/js/admin-negotiations.js`
- `frontend/trade-control/js/admin.js`
- `frontend/trade-control/js/financeiro.js`
- `frontend/trade-control/css/style.css`

## 5. Validação

Verificações de sintaxe JavaScript, parsing CSS, referências locais, integridade do ZIP e testes automatizados do motor de filtros com formatos de grupos/classes de ADM e Financeiro. Não foi executada sessão real autenticada contra o Supabase remoto; a validação final dos dados reais deve ser feita no Live Server com as contas de ADM e Financeiro.
