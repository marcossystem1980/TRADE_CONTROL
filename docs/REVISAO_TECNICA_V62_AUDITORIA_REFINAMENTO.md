# TRADE CONTROL V6.2 — Revisão técnica e refinamento pré-migração

## Objetivo

Revisar o pacote V6.1 antes de qualquer alteração no Supabase, eliminando caminhos legados que poderiam competir com os módulos integrados, corrigindo rótulos de situação obsoletos e reforçando consultas para bases maiores. A migração V6 continua apenas preparada; não foi executada.

## Ajustes aplicados

### Frontend

- Removidos do `admin.js` os antigos formulários CRUD demonstrativos de negociação e cadastros que eram substituídos pelos módulos reais depois do carregamento. Os fallbacks agora apresentam estado de carregamento, evitando uma janela em que o usuário poderia tentar gravar apenas em memória.
- Mantidos os componentes realmente utilizados pelos módulos integrados, incluindo modal de detalhes, navegação, busca e fallback até os módulos do Supabase estarem prontos.
- Unificado o cálculo do progresso em meses-calendário em `periodProgressByCalendar`, compartilhado por Trade e Financeiro.
- A atualização do indicador de período no Trade ocorre ao retornar à aba, ao recuperar foco e por verificação periódica. Não exige edição manual.
- Reforçadas paginação e consultas por lotes para negociações, vínculos, eventos, comprovantes e perfis, evitando depender do limite padrão de linhas do PostgREST e reduzindo listas `IN` excessivamente grandes.
- Adicionados critérios de ordenação determinísticos com desempate por ID nas consultas paginadas.
- Corrigido o resumo de conferência mensal para usar `validated_at` como data da conferência, sem rotular esse dado como data de pagamento.
- Corrigido o nome da aba de Trade: “Divergências” foi substituída por “Não localizados”, porque o fluxo financeiro atual utiliza `pending`, `confirmed` e `not_located`; divergência/histórico permanecem apenas nos dados demonstrativos da Diretoria.
- Os filtros de situação do Trade agora exibem somente os estados reais daquele fluxo. Os estados adicionais de demonstração continuam disponíveis apenas na Diretoria.
- O KPI de atenção do Trade passou a mostrar “Não localizados”, em vez de um contador de divergências que não corresponde ao modelo financeiro atual.
- Corrigido o fechamento do painel de notificações para remover o próprio painel acionado, sem remover outro modal que eventualmente esteja aberto.
- Reforçado o escape de texto ao exibir registros do histórico.
- Ajustadas mensagens de perfil Trade para deixar claro que a alteração ainda é uma prévia local e não é persistida no Supabase.
- Identificado o histórico de Fechamentos como demonstrativo, sem apresentar os exemplos estáticos como dados reais.
- Removidos estilos legados sem uso (`status-trigger`, `modality-context` e `modality-intro`) e o helper de gráfico antigo já sem chamadas.

### Migração SQL V6

- Mantida como migração aditiva, sem execução remota.
- O backfill agora atualiza uma negociação somente quando modalidade, período ou detalhes realmente mudarem. Isso evita atualizar `updated_at` e gerar eventos de auditoria desnecessários para todos os registros durante a migração.
- A sincronização dos relacionamentos múltiplos agora aplica somente diferenças: remove vínculos que deixaram de existir e insere os novos com `ON CONFLICT DO NOTHING`, evitando apagar/recriar vínculos que continuam iguais e poluir a auditoria.
- As verificações de existência de constraints e triggers são limitadas à tabela correta.

## Verificações estáticas executadas

- `node --check`: os 10 arquivos JavaScript passaram.
- CSS: `style.css` e `login.css` foram analisados sem erros sintáticos.
- HTML: os seis arquivos de página foram analisados; referências locais de scripts, folhas de estilo e imagens não ausentes.
- Lógica de período: 7 cenários passaram, incluindo 1/3, 2/3, 3/3, Encerrado, 1/1, 2/2 e A iniciar.
- Resumo compacto de vínculos: 4 cenários passaram, incluindo `FRALDAS +2` e `LEITES +1`.
- Reconhecimento FARMARCAS: 4 variações de grafia passaram.
- Não foram executados testes de navegador com credenciais reais, consultas no Supabase real ou execução da migração SQL.

## Funcionalidades ainda demonstrativas ou incompletas

- Diretoria permanece em ambiente demonstrativo, com dados de exemplo sinalizados.
- Fechamentos/exportações ainda não geram arquivos reais; o histórico mostrado é ilustrativo.
- Configurações de acesso e senha do Trade ainda não estão conectadas ao gerenciamento real do Auth.
- Perfil Trade (nome/e-mail/foto) é uma prévia local; a gravação permanente ainda não foi integrada.
- Histórico geral de auditoria exibido na área Trade ainda não consulta a tabela `audit_log`; o histórico de conferências do Financeiro é consultado pelo módulo conectado.
- Os arquivos `assets/logo.png` e `assets/teste.png` não têm referências ativas localizadas nesta revisão, mas foram preservados por segurança como possíveis assets do usuário.
- O emblema dourado utiliza a URL externa definida no projeto, com fallback visual. Não foi trocado por outro arquivo para preservar a imagem escolhida pelo usuário.

## Regra financeira incorporada à migração revisada

A migração V6 revisada adota a opção conservadora: a negociação só pode ser editada enquanto a validação financeira estiver `pending`. Depois que o Financeiro registra `confirmed` ou `not_located`, a RPC bloqueia alterações de dados comerciais. O frontend também oculta a ação de edição e mantém disponível **Renovar negociação**.

A renovação cria novo registro, novo código e nova validação pendente, preservando a negociação original, seu resultado financeiro e os comprovantes já anexados. Assim, uma confirmação anterior nunca passa a representar um valor ou acordo diferente.

## Segurança e integridade

- Nenhuma conexão foi feita ao Supabase remoto.
- Nenhuma tabela, policy, bucket, dado ou usuário remoto foi alterado.
- Nenhum SQL foi executado.
- O pacote mantém o histórico e os campos legados; as novas relações permanecem aditivas.
