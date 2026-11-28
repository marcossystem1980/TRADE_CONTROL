# Refinamento visual V6.1 — filtros e notificações

## Objetivo
Ajustar dois pontos antes de qualquer alteração no banco: o posicionamento da caixa de notificações e a consistência visual dos filtros de Grupo e Ano com os demais controles.

## Notificações
O painel passa a abrir no canto superior direito, abaixo da área do cabeçalho, como uma caixa flutuante. Mantém o cabeçalho institucional com o emblema, lista, botão de fechar e fechamento ao clicar fora. Em telas estreitas, usa largura adaptada e continua alinhado ao topo direito com margens de segurança.

## Filtros
- Todos os controles têm rótulo acima e caixa abaixo.
- Os seletores nativos (Modalidade e Ano) usam seta visual própria, bordas, altura e estados hover/focus alinhados aos seletores múltiplos.
- Meses, Grupo, Classificação e Situação mantêm a seleção múltipla, mas agora usam o mesmo desenho externo dos seletores de escolha única.
- A grade se adapta: cinco/seis controles por largura disponível, depois três, duas e uma coluna em telas menores.
- A lógica de filtragem, os valores de `F`, os eventos de seleção e a função de reset foram preservados.

## Escopo e segurança
Esta etapa altera somente `frontend/trade-control/js/core.js` (estrutura visual do seletor múltiplo) e `frontend/trade-control/css/style.css` (estilos e responsividade), além da documentação. Não altera consultas Supabase, payloads, tabelas, colunas, policies, migrations, seeds ou dados. A migração V6 continua pendente de revisão/aplicação em ambiente de teste.

## Validação realizada
- Verificação de sintaxe dos arquivos JavaScript com `node --check`.
- Análise sintática das regras CSS novas.
- Conferência do HTML/template dos filtros: os controles de seleção única e múltipla usam estrutura de rótulo acima e caixa abaixo.
- Conferência de escopo: arquivos de SQL/Supabase não foram alterados nesta etapa.

A validação visual final deve ser realizada no navegador do ambiente do usuário, pois a política local de execução bloqueou a abertura do navegador automatizado nesta sessão.
