# TRADE CONTROL V6.3.4.3 — Padronização dos filtros Modalidade e Ano

## Objetivo

Padronizar a apresentação dos filtros **Modalidade** e **Ano** com os seletores personalizados já utilizados em Meses, Grupo e Classificação, eliminando os menus nativos do navegador e o realce azul padrão do sistema operacional.

## Alterações

- Modalidade utiliza menu flutuante do design system, com opções de escolha única: Todas as modalidades, Trade Próprio, Trade Farmarcas e Não informada.
- Ano utiliza o mesmo menu flutuante, com opção Todos os anos e os anos disponíveis na base consultada.
- A seleção única utiliza controles de rádio acessíveis e destaque visual discreto em dourado.
- Ao selecionar um ano, a seleção de meses é limpa, preservando a regra anterior.
- Os seletores fecham após a escolha; o foco retorna ao acionador.
- O fechamento por clique externo reconhece tanto os filtros múltiplos quanto os novos seletores de escolha única.
- Os seletores usam a mesma altura, borda, tipografia, raio, seta e comportamento responsivo dos demais filtros.

## Escopo e preservação

- Arquivos funcionais alterados: `frontend/trade-control/js/core.js` e `frontend/trade-control/css/style.css`.
- Testes acrescentados: `tests/filter-single-select-regression.cjs`.
- Testes de regressão existentes preservados.
- Nenhuma alteração em dados, Supabase, RLS, Storage, RPCs, autenticação, permissões ou regras comerciais.
- Nenhuma migração SQL necessária.

## Testes

- ADM e Financeiro: grupo, classificação, período, modalidade, fornecedor e situação.
- Seleção única de modalidade e ano, retorno para Todas/Todos, limpeza de meses ao trocar o ano, fechamento do menu e restauração do foco.
- Fechamento por clique externo sem encerrar o menu ao interagir dentro dele.
- Dashboards, totalizações, Diretoria somente leitura e operações administrativas.
- `node --check` em todos os arquivos JavaScript.
- Parser CSS e integridade do pacote ZIP.

## Como validar

Abra `frontend/trade-control/index.html` pelo Live Server. No Dashboard, abra Modalidade e Ano. Os dois menus devem ter o mesmo acabamento de Meses, Grupo e Classificação. Modalidade e Ano permitem uma escolha por vez; os filtros múltiplos permanecem inalterados.
