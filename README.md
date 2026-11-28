# TRADE CONTROL — Projeto integrado | V6.3.0 · Login Experience

Pacote inicial de backend preparado a partir do **frontend enviado** e da planilha real `RECEBIMENTOS DE TRADE 2025-2026(2).xlsx`.

> **A V6 é uma atualização do projeto integrado recebido, não uma instalação nova.** As migrações V1 documentam a estrutura inicial; a migração V6 é aditiva e foi preparada para ampliar o esquema existente. Nenhuma migração foi aplicada remotamente durante esta atualização. Faça backup e confirme a sequência correta antes de executar SQL.

## Atualização V6 incluída neste pacote

- Seleção de múltiplos grupos comerciais e classificações por negociação.
- Apresentação compacta na tabela: primeiro item + quantidade restante, por exemplo `FRALDAS +2` e `LEITES +1`.
- Indicador automático do período (`1/3`, `2/3`, `3/3` e `Encerrado`), contado a partir do mês da data da negociação.
- Renovação de negociação como novo registro independente, com vínculo à origem e nova validação financeira.
- Dashboard geral e relatórios calculam os totais gerais sobre negociações únicas; os detalhamentos por grupo/classificação permanecem organizados conforme os vínculos cadastrados.

**Importante:** a V6 depende da migração `supabase/migrations/202611140001_trade_multi_links_renewal.sql`. Não publique o frontend V6 antes de aplicar e verificar essa migração no ambiente de destino. Consulte `docs/ATUALIZACAO_V6_MULTIGRUPOS_RENOVACAO.md`.


## Refinamento visual V6.1 (antes da migração)

- Painel de notificações aberto no canto superior direito, como caixa flutuante, sem ocupar o centro da tela. Em telas estreitas, adapta-se à largura disponível.
- Filtros de seleção única e múltipla padronizados: rótulo acima, caixas com mesma altura, bordas, tipografia e seta visual. Grupo, Ano, Modalidade, Meses, Classificação e Situação seguem a mesma linguagem.
- Grade de filtros ajustada para aproveitar a largura disponível e reorganizar-se em três, duas ou uma coluna conforme a tela.
- Esta etapa alterou somente `frontend/trade-control/js/core.js` e `frontend/trade-control/css/style.css`, além desta documentação. Os arquivos SQL, migrations, políticas, tabelas e dados não foram alterados.

**A V6.1/V6.2 continua dependendo da migração V6**, que permanece apenas preparada no pacote e ainda não foi executada no banco remoto.


## Auditoria e refinamento V6.2 (antes do banco)

- Removidos formulários CRUD legados que poderiam competir com os módulos reais depois do carregamento.
- Corrigidos estados e rótulos antigos do Trade: a aba agora é “Não localizados”, alinhada ao fluxo financeiro atual.
- Unificado o cálculo do período entre Trade e Financeiro e reforçadas consultas paginadas/lotes.
- Corrigido o registro do mês da conferência e o fechamento do painel de notificações.
- Removidos estilos e helpers antigos sem chamadas.
- A migração V6 foi revisada para preservar modalidade histórica sem suposições, restringir escrita direta de negociações à RPC transacional e impedir edição após conferência financeira.
- O frontend distingue modalidade histórica não informada e solicita escolha explícita antes de editar/renovar.
- Incluído `docs/REVISAO_TECNICA_V62_AUDITORIA_REFINAMENTO.md` com achados, testes e itens ainda demonstrativos.

**Regra financeira definida nesta revisão:** qualquer negociação que já recebeu resultado do Financeiro (`confirmed` ou `not_located`) fica bloqueada para edição. Para um novo acordo, use Renovar negociação, que cria um registro independente. A RPC valida essa regra no banco, não apenas na interface.


## Experiência de entrada V6.3.0

- Login redesenhado com a linguagem visual verde profundo, dourado e creme, inspirada na experiência aprovada da Agenda Comprador, mas com identidade própria do TRADE CONTROL.
- A imagem institucional `assets/leao-login-green.jpg`, já pertencente ao Trade, é utilizada na tela de acesso e na transição. Nenhum logotipo ou emblema da Agenda Comprador foi copiado.
- A transição só começa após `signInWithPassword`, leitura do perfil em `public.profiles`, confirmação de `is_active` e resolução de uma rota autorizada (`trade_admin`, `finance` ou `director`).
- O ambiente de destino apresenta uma abertura discreta e curta; a camada respeita `prefers-reduced-motion` e tem tempo de segurança para não bloquear o painel.
- A recuperação de senha, o roteamento e a sessão Supabase existentes foram preservados.
- **Não há migração SQL nesta revisão.** As alterações desta experiência são apenas HTML, CSS e JavaScript do frontend.

Arquivos principais desta etapa: `login.html`, `css/login.css`, `js/login-experience.js`, `js/auth.js`, `css/entrada-painel.css`, `js/entrada-painel.js` e `js/page-boot.js`.



## V6.3.1 — Lojas específicas por negociação FARMARCAS (26/11/2026)

Esta atualização parte diretamente da V6.3.0 e preserva o login, a transição autenticada, os painéis, as regras financeiras e os cadastros existentes.

- O cadastro independente de lojas em `commercial_stores` é reutilizado; nenhum novo cadastro de loja é criado dentro da negociação.
- No formulário TRADE FARMARCAS, o controle compacto **Lojas específicas** abre uma seleção opcional. As lojas apresentadas acompanham os grupos escolhidos no próprio formulário.
- Uma negociação pode não ter lojas específicas ou pode ter uma ou várias lojas. Quando não há vínculo, nenhum significado adicional é presumido.
- O vínculo é gravado em `negotiation_commercial_stores`, com validação no banco para permitir somente modalidade FARMARCAS e lojas pertencentes aos grupos selecionados.
- A gravação usa a nova RPC `trade_save_negotiation_with_stores`, que chama a RPC original e salva os vínculos na mesma transação. A função original permanece intacta.
- A renovação pode carregar lojas ainda ativas da negociação de origem; o novo acordo recebe vínculos próprios.
- ADM e Financeiro exibem um controle discreto **Lojas** nos detalhes da negociação, com apelido, grupo, UF e razão social.
- Não há preenchimento automático de lojas em negociações históricas nem alteração de registros existentes.

### Migração necessária

Antes de testar a gravação de negociações com esta versão, aplique no SQL Editor do Supabase somente `supabase/migrations/202611260001_trade_negotiation_commercial_stores.sql`.

Pré-requisitos: o cadastro `commercial_stores` da migração `202611240001_trade_commercial_stores.sql` e a estrutura multi-grupo/RPC original de `202611140001_trade_multi_links_renewal.sql` precisam existir. A nova migração verifica esses pré-requisitos e interrompe com mensagem clara caso estejam ausentes. Não reaplique migrations antigas, seeds ou importação histórica.

Depois, execute `supabase/tests/verify_negotiation_commercial_stores.sql`. As consultas de integridade devem retornar zero linhas nos testes 2, 3 e 4.

### Testes funcionais

1. Criar negociação TRADE PRÓPRIO: o seletor de lojas não aparece.
2. Criar FARMARCAS sem abrir o seletor: salvar sem lojas específicas.
3. Criar FARMARCAS com grupos CELLA/FÊNIX/ZTT: abrir o seletor e conferir que somente lojas dos grupos marcados ficam disponíveis.
4. Selecionar uma ou várias lojas e salvar; reabrir detalhes no ADM e conferir apelido, grupo, UF e razão social.
5. Abrir a mesma negociação no Financeiro e conferir o controle **Lojas**.
6. Editar negociação pendente e remover/alterar as lojas; confirmar que os vínculos foram atualizados.
7. Renovar uma negociação FARMARCAS: confirmar que lojas ativas são copiadas como vínculo independente da nova negociação.
8. Confirmar que uma negociação já conferida continua bloqueada para edição, conforme a regra financeira existente.

**Estado da validação desta entrega:** verificações estáticas de sintaxe e referências serão executadas no pacote; a migração remota e a sessão visual com contas reais dependem de execução manual no Supabase/navegador.

## Stack

- Frontend existente: HTML, CSS e JavaScript puro (mantido sem reconstrução nesta etapa).
- Backend: Supabase Auth + PostgreSQL + Row Level Security + Storage.
- Código e histórico: GitHub.
- Hospedagem do frontend estático: Vercel.
- Não há React, Vite, npm ou Node.js no frontend enviado. O Supabase CLI pode ser usado para versionar/aplicar migrações, mas isso é uma ferramenta de banco, não um requisito para a página HTML/CSS/JS funcionar.

## Conteúdo

```text
TRADE_CONTROL_V6/
├── frontend/
│   └── trade-control/                # frontend estático; raiz publicada na Vercel
│       ├── index.html                 # rota inicial para login.html
│       ├── login.html                 # acesso Supabase e transição autenticada
│       ├── admin.html
│       ├── financeiro.html
│       ├── diretoria.html
│       ├── css/                       # inclui login.css e entrada-painel.css
│       ├── js/                        # inclui login-experience.js e entrada-painel.js
│       └── assets/
├── supabase/
│   ├── migrations/
│   │   ├── 202611100001_trade_control_core.sql
│   │   ├── 202611100002_trade_control_security.sql
│   │   └── 202611100003_trade_control_views_and_storage.sql
│   ├── seed.sql
│   ├── bootstrap_first_admin.sql
│   └── tests/                         # consultas de conferência documentadas
├── data/
│   ├── original_source.xlsx            # arquivo de origem recebido
│   ├── historical_import_rows.csv      # 1.406 linhas originais não vazias em JSON
│   ├── workbook_sheet_manifest.csv    # abas, faixas e contagens
│   └── source_metadata.json
└── docs/
    ├── DIAGNOSTICO_DADOS_REAIS.md
    ├── MODELO_DE_DADOS.md
    └── PLANO_DE_IMPLANTACAO.md
```

## Ordem de execução

### Para o Supabase que já está integrado ao TRADE CONTROL (cenário desta atualização)

1. **Não reaplique** as migrações iniciais `202611100001` a `202611100004`, não execute novamente `seed.sql` e não repita a importação histórica.
2. Faça backup do banco e confirme o projeto de destino.
3. Revise e aplique somente `202611140001_trade_multi_links_renewal.sql`.
4. Execute `supabase/tests/verify_multi_group_renewal_v6.sql` e confira os resultados vazios/iguais conforme descrito na documentação V6.
5. Só depois publique o frontend V6.

### Para uma instalação realmente nova

A documentação histórica em `docs/PLANO_DE_IMPLANTACAO.md` descreve a preparação inicial (migrations V1, catálogos, buckets, perfil e histórico). Ela não deve ser usada para reinstalar ou reconstruir o banco já integrado que estamos atualizando.

**Não execute tudo de uma vez no projeto remoto.** Não use chaves `service_role` no HTML/JavaScript nem no Vercel como variável exposta ao navegador.

## Regra funcional aplicada

Uma negociação nova tem um valor integral (`amount`) e uma validação financeira única (`pending`, `confirmed` ou `not_located`). A validação não possui valor recebido, data do pagamento, parcelamento ou saldo parcial. `validated_at` é somente o horário em que o Financeiro registrou sua conferência.

O acervo antigo não é convertido em novas negociações. A planilha é preservada em `legacy_import_rows` com aba, linha, valores de célula e fórmulas originais. Interpretações futuras ficam em `legacy_record_interpretations`, sempre com revisão humana.

## Situação da entrega

- Base SQL inicial V1 e documentação histórica: preservadas no pacote.
- Frontend: integrado a Supabase para Trade Admin e Financeiro; V6 acrescenta grupos/classificações múltiplos, período automático e renovação.
- Banco remoto: não foi alterado durante esta entrega.
- Migração V6: incluída separadamente e ainda não aplicada.
- Validação real: depende de executar a migração em ambiente de teste/destino e seguir o roteiro de aceitação.

## Estado desta entrega V6.2

- Frontend V6.2: auditoria e refinamento estático concluídos; veja `docs/REVISAO_TECNICA_V62_AUDITORIA_REFINAMENTO.md`.
- Histórico sem modalidade explícita permanece sem classificação; o frontend não deduz modalidade pelo nome do fornecedor.
- Frontend V6.1: refinamento visual dos filtros e do painel de notificações; arquivos JavaScript verificados com `node --check`.
- Migração V6: revisada estaticamente para preservar dados históricos, proteger permissões e bloquear edição após conferência financeira; ainda não executada no Supabase remoto.
- Consultas de conferência: `supabase/tests/verify_multi_group_renewal_v6.sql`.
- Integração real: requer backup, aplicação controlada da migração e roteiro de testes descrito em `docs/ATUALIZACAO_V6_MULTIGRUPOS_RENOVACAO.md`.

## Integração da tela Configurações do ADM (17/11/2026)

Foi adicionada a integração funcional dos blocos Meu perfil, Controle de acessos e Segurança do administrador, preservando o layout existente. Consulte `docs/INTEGRACAO_CONFIGURACOES_ADMIN_V1.md` para a lista de arquivos, aplicação da nova migration do bucket de fotos, publicação da Edge Function `trade-admin-access` e roteiro de validação. Esta atualização não reaplica migrations antigas, não reexecuta seeds e não altera os registros históricos.

## Atualização das notificações V1 (17/11/2026)

Foi ajustada somente a lógica do sino e da caixa de notificações: pendências são classificadas pela data real da negociação, pagamentos não localizados permanecem visíveis e pagamentos confirmados deixam de gerar alerta. O clique leva à área correspondente e abre os detalhes já existentes. A atualização automática entre usuários usa Supabase Realtime; antes de testá-la, aplique `supabase/migrations/202611170002_trade_notifications_realtime.sql` no SQL Editor. Consulte `docs/ATUALIZACAO_NOTIFICACOES_V1.md` para o roteiro e a consulta de conferência. O desenho da caixa foi preservado.


## Atualização V6.3.2
Consulte `docs/ATUALIZACAO_V632_FILTROS_E_TOTAIS.md` para filtros compartilhados, totais e testes desta revisão. Não há migração SQL nesta atualização.


## V6.3.3 — Totais nos Dashboards

A V6.3.3 acrescenta rodapés de totalização aos painéis compartilhados de ADM e Diretoria e faz os painéis de grupo/classificação respeitarem a categoria selecionada. Não requer SQL. Consulte `docs/ATUALIZACAO_V633_TOTAIS_DASHBOARD_ADM_DIRETORIA.md`. A integração da Diretoria foi concluída na V6.3.4.1 e deve ser homologada com a conta real no Supabase; consulte `docs/ATUALIZACAO_V6341_DIRETORIA_SUPABASE.md`.


## V6.3.4.1 — Diretoria integrada ao Supabase

A Diretoria passa a consumir negociações e vínculos reais pelo mesmo carregador/normalizador utilizado pelo ADM, compartilhando filtros, indicadores, gráficos e relatórios. O perfil permanece somente para consulta. Não requer SQL novo. Consulte `docs/ATUALIZACAO_V6341_DIRETORIA_SUPABASE.md` e conclua a homologação com a conta real antes de publicação.

## V6.3.4.2 — Histórico geral e Fechamentos do ADM

Esta revisão parte da V6.3.4.1 (Diretoria conectada ao Supabase em modo somente leitura) e preserva a identidade visual V6.3.4.

- A aba **Conferência → Histórico de alterações** agora combina `audit_log` com `finance_validation_events`, exibindo inclusão, alteração, remoção e conferência financeira com filtros e detalhes antes/depois.
- **Fechamentos → Exportação mensal** gera XLSX por competência de negociação, incluindo resumo, negociações, resultados e histórico de conferência, fabricantes e identificações PIX.
- **Fechamentos → Backup completo** gera um XLSX tabular das tabelas operacionais, vínculos, validações, anexos (metadados), ocorrências PIX, lotes/linhas/interpretações históricas e auditoria.
- **Fechamentos → Histórico** registra os arquivos no Supabase e permite baixá-los novamente por URL assinada de curta duração.
- Os XLSX ficam em bucket privado `trade-exportacoes`. O módulo é carregado somente no perfil `trade_admin`.

### Migração necessária nesta etapa

Aplicar apenas `supabase/migrations/202611260002_trade_admin_exports_history.sql` no projeto Supabase TRADE CONTROL, depois de fazer backup e confirmar que as migrações anteriores já estão aplicadas. Em seguida, executar `supabase/tests/verify_trade_admin_exports_history.sql`.

Não reaplicar migrations antigas, `seed.sql` nem a importação histórica. Esta etapa não altera negociações nem regras financeiras. Consulte `docs/ATUALIZACAO_V6342_AUDITORIA_E_FECHAMENTOS.md` para o escopo, as limitações e o roteiro de homologação.

### Limites do backup

O backup gerado no navegador é tabular, não um dump físico do PostgreSQL. Ele não contém senhas, tokens, sessões, `auth.users` nem binários de comprovantes/fotos. Os metadados dos anexos são incluídos; os arquivos permanecem nos buckets privados. O XLSX original da planilha permanece no diretório privado do projeto.


## V6.3.4.3 — Padronização dos filtros Modalidade e Ano

Modalidade e Ano passam a utilizar os seletores personalizados do design system, no mesmo padrão visual de Meses, Grupo e Classificação. A seleção de Ano continua limpando os meses selecionados; as opções de Modalidade continuam sendo escolhas únicas. Os filtros múltiplos não foram alterados. Esta revisão modifica somente `frontend/trade-control/js/core.js` e `frontend/trade-control/css/style.css`, acrescenta teste de regressão e não requer SQL. Consulte `docs/ATUALIZACAO_V6343_FILTROS_MODALIDADE_ANO.md`.
