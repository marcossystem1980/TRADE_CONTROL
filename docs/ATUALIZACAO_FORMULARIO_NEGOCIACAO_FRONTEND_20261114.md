# TRADE CONTROL — Atualização do formulário de negociação (frontend)

## Escopo aplicado

- Mantida a escolha inicial entre **TRADE PRÓPRIO** e **TRADE FARMARCAS**.
- Removido o cartão redundante “MODALIDADE SELECIONADA” do formulário; a modalidade permanece identificada no título.
- Substituída a repetição textual por uma faixa visual discreta com a imagem `assets/leao.jpg`.
- Mantida a data da negociação.
- Adicionado o período opcional em meses, com as opções 1, 2 e 3 meses, além de “Sem período definido”.
- Adicionados os campos “Detalhes da negociação” e “Observações”.
- Removido o campo visível “Mês de referência” do formulário.
- Removida a exibição dos códigos de negociação nas telas de detalhes e conferência. Os identificadores continuam no banco para preservar integridade, unicidade, relacionamentos e auditoria.
- Detalhes da negociação passam a abrir em painel lateral pela direita; a mesma apresentação é usada no detalhe financeiro.
- Mantida a estrutura visual da tabela principal do Trade nesta etapa, conforme planejamento da atualização.

## Persistência sem alteração do schema

A tabela `public.negotiations` já possui o campo `internal_notes`. Os campos de período, detalhes e observações são armazenados nesse campo usando um envelope JSON identificado por `TRADE_CONTROL_FORM_V1`. Textos antigos que não possuem esse marcador são apresentados como observações e preservados quando o registro é salvo.

A leitura desses metadados é feita por consulta direta a `negotiations`, sem alterar a view `v_trade_negotiations`.

## Regra de competência

- Em uma **nova negociação**, `reference_month` é preenchido automaticamente com o mês da `negotiation_date`.
- Ao **editar uma negociação existente**, a competência já gravada é preservada, mesmo que seja diferente do mês da data da negociação.
- Os filtros e relatórios que usam `reference_month` continuam com a coluna e a lógica de consulta existentes.

## Não alterado

- Nenhuma migration ou SQL foi alterado.
- Nenhuma tabela, coluna, política RLS, relacionamento, bucket ou configuração Supabase foi criada, removida ou modificada.
- As regras de validação financeira permanecem intactas.
- A tabela principal do Trade e o layout do Dashboard não foram reformulados nesta etapa.

## Arquivos de frontend ajustados

- `frontend/trade-control/js/admin-negotiations.js`
- `frontend/trade-control/js/financeiro.js`
- `frontend/trade-control/js/admin.js`
- `frontend/trade-control/js/core.js`
- `frontend/trade-control/css/style.css`
