# TRADE CONTROL — Atualização visual V4

## Escopo
- Cabeçalhos dos modais Nova negociação, escolha de modalidade e Detalhes da negociação passam a usar a imagem verde do leão como fundo e o emblema dourado ao lado do título.
- Removido o banner separado dentro do corpo dos modais para eliminar a duplicidade visual.
- Removido o campo Observações da interface de cadastro e da visualização dos detalhes.
- Conteúdo existente em `observations` no JSON legado de `internal_notes` é unido ao texto de `details` durante a leitura; ao salvar, o conteúdo passa a ser gravado no único campo de detalhes.
- Registros antigos em texto livre de `internal_notes` continuam sendo exibidos no campo Detalhes da negociação.

## Integridade
- Nenhum SQL foi executado.
- Nenhuma tabela, coluna, política, relacionamento ou configuração do Supabase foi modificada.
- O marcador interno `[TRADE_CONTROL_FORM_V1]` foi mantido para compatibilidade com registros já gravados.
- A imagem verde utilizada localmente é `frontend/trade-control/assets/leao-login-green.jpg`.
- O emblema dourado foi referenciado a partir do link de imagem informado pelo usuário. Para eliminar dependência de hospedagem externa, pode-se posteriormente adicionar o PNG original à pasta `assets`.

## Validação
- Conferir sintaxe JavaScript de todos os scripts.
- Conferir ausência de `nObservations` e da chamada separada de observações no formulário.
- Conferir migração de notas legadas para o único campo Detalhes da negociação.
