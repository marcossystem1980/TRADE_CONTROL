# TRADE CONTROL — Refinamento dos cabeçalhos V5

## Objetivo
Padronizar o cabeçalho institucional dos principais modais, com o emblema dourado à esquerda, título e subtítulo ao lado e a imagem do leão verde como fundo.

## Onde foi aplicado
- Escolha da modalidade, Nova negociação, edição e Detalhes da negociação (Trade).
- Notificações importantes.
- Detalhes da negociação e ações de conferência/revisão (Financeiro).
- Detalhes de cadastro.
- Detalhes de histórico e auditoria.

## Onde foi mantido o cabeçalho compacto
- Inclusão e edição simples de cadastros.
- Confirmações e avisos destrutivos (ex.: desativar cadastro).
- Cabeçalhos das páginas e do Dashboard. O padrão foi reservado para janelas de maior conteúdo, para evitar excesso de banners.

## Implementação
- O HTML do título foi centralizado em `App.lionTitle`, evitando cópias de marcação entre módulos.
- O emblema foi movido para a esquerda; título e subtítulo ficam imediatamente à direita.
- O fundo continua usando `assets/leao-login-green.jpg`.
- O emblema dourado utiliza a imagem referenciada no código atual, com fallback visual caso o recurso externo não carregue.
- Não houve alterações em SQL, schema, dados, políticas, autenticação ou regras de negócio.
