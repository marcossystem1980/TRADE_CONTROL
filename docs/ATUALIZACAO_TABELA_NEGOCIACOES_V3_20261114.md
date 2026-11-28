# TRADE CONTROL — Refinamento da tabela de negociações (V3)

**Data:** 14/11/2026  
**Escopo:** frontend HTML, CSS e JavaScript. Nenhuma alteração no Supabase, SQL, tabelas, colunas, políticas, relacionamentos ou dados.

## Alterações

1. **Modalidade FARMARCAS**
   - O reconhecimento do parceiro aceita a grafia canônica `FARMARCAS` e variações comuns de cadastro como `FARMACAS`, inclusive quando o nome possui complemento.
   - A modalidade escolhida no formulário passa a ser registrada no JSON estruturado já armazenado em `negotiations.internal_notes`.
   - O carregamento usa a modalidade explicitamente armazenada quando disponível e mantém a identificação pelo nome do parceiro como fallback para registros anteriores.
   - O parceiro FARMARCAS continua usando o cadastro já existente em `suppliers`; não há criação automática nem alteração de cadastro no banco.

2. **Tabela principal**
   - Nova coluna compacta `Período`, exibindo `1 mês`, `2 meses`, `3 meses` ou `—`.
   - Cabeçalhos clicáveis para ordenar por fabricante/marca, grupo, classificação, ação comercial, período, mês de referência, valor negociado e situação.
   - Primeiro clique aplica ordem decrescente; clique seguinte alterna para crescente.
   - Larguras controladas, alinhamento e etiquetas de situação padronizadas para evitar que textos longos desorganizem as linhas.
   - Layout móvel apresenta as células como cartões sem remover campos.

3. **Filtros**
   - Reorganização da grade em seis posições com quebras responsivas.
   - Opções de situação com rótulos curtos (`Aguardando`, `Confirmado`, `Não localizado`), mantendo os mesmos valores internos de filtro.
   - O filtro de modalidade continua compartilhado com Dashboard e telas que usam `filterRows`.

4. **Identidade visual**
   - Substituição da imagem clara recortada pelo PNG do leão com transparência sobre fundo verde institucional.
   - Faixas decorativas sem textos redundantes no cadastro e no painel lateral de detalhes.
   - Cartões vazios de detalhes/observações deixam de ser exibidos quando não há conteúdo.

## Arquivos alterados

- `frontend/trade-control/js/core.js`
- `frontend/trade-control/js/admin-negotiations.js`
- `frontend/trade-control/css/style.css`

## Compatibilidade e validações

- A coluna `internal_notes` já existia no schema e era utilizada para período, detalhes e observações; este pacote apenas acrescenta a propriedade `modality` ao JSON já existente.
- Os registros anteriores sem a propriedade `modality` continuam sendo reconhecidos pelo nome do parceiro.
- A competência (`reference_month`), os códigos internos e os relacionamentos não foram removidos nem alterados.
- Sintaxe JavaScript verificada com `node --check` para todos os arquivos JS do frontend.
- Testada a identificação de `FARMARCAS`, `Farmarcas`, `FARMACAS` e `Grupo Farmarcas Ltda.`, sem classificar fabricantes comuns como Farmarcas.
- A validação final de gravação/leitura deve ser feita no navegador conectado ao projeto Supabase real, pois este pacote não acessa a instância do usuário.
