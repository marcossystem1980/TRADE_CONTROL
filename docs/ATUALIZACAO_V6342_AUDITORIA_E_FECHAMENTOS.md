# TRADE CONTROL V6.3.4.2 — Auditoria geral e Fechamentos do ADM

**Base:** V6.3.4.1 — Diretoria integrada ao Supabase
**Pacote:** V6.3.4.2 — Auditoria e Fechamentos  
**Escopo:** concluir o Histórico de alterações do ADM e transformar Fechamentos/Exportações em operações reais.

## 1. Histórico geral de alterações

- A aba `Conferência > Histórico de alterações` consulta `public.audit_log`, já existente no banco.
- O histórico incorpora também `public.finance_validation_events`, porque as mudanças de resultado financeiro são registradas nessa tabela por `finance_set_payment_result` e não como UPDATE direto de `financial_validations`.
- Os eventos são apresentados juntos, em ordem cronológica, com responsável, área/tabela, operação, identificador e detalhe Antes/Depois.
- Inclui filtros por área/tabela, operação, data inicial/final e busca; a paginação é local após a leitura das duas trilhas.
- A interface é somente leitura. A autorização efetiva continua na RLS do banco: `audit_log` e `finance_validation_events` permitem consulta ao Trade Admin.

## 2. Exportação mensal

- Seleciona uma competência `reference_month` real.
- Gera um arquivo XLSX com as abas Resumo, Negociações, Conferências, Histórico de conferências, Fabricantes e Identificações PIX.
- Usa `v_trade_negotiations`/dados normalizados já carregados pelo módulo do ADM e complementa com validações e eventos financeiros autorizados.
- Não usa a data de conferência como competência.
- Não converte automaticamente linhas brutas da planilha antiga em negociações operacionais.

## 3. Backup completo de dados

- Exporta as tabelas operacionais, relacionamentos, validações, anexos (metadados), ocorrências PIX, lotes/linhas/interpretações históricas, auditoria e histórico de exportações disponíveis ao Trade Admin.
- O XLSX preserva JSON e texto longo em partes na aba `JSON_EXTENSO`, sem truncar campos acima do limite de uma célula Excel.
- Por segurança, não inclui senhas, tokens, sessões nem `auth.users`.
- Inclui metadados dos comprovantes e fotos, não os binários. Os objetos continuam nos respectivos buckets privados. O arquivo XLSX fonte original permanece no repositório privado do projeto.

## 4. Histórico dos arquivos gerados

- Nova tabela aditiva `public.trade_export_history` guarda tipo, competência, nome do arquivo, caminho privado, tamanho, quantidade de registros, total negociado, metadados, usuário e horário.
- Novo bucket privado `trade-exportacoes` guarda os XLSX gerados.
- RLS e policies de Storage restringem leitura e gravação ao papel `trade_admin`; não existe atualização de arquivos. Há uma permissão de remoção limitada à pasta do próprio administrador, usada apenas para limpar um arquivo temporário se o registro do histórico falhar. A interface não oferece exclusão de exportações arquivadas.
- A aba Histórico permite gerar URL assinada temporária para baixar o arquivo novamente.
- A inserção do histórico é auditada por `audit_row_change`.

## 5. Banco de dados

Aplicar somente a migration nova:

`supabase/migrations/202611260002_trade_admin_exports_history.sql`

Depois executar o teste somente leitura:

`supabase/tests/verify_trade_admin_exports_history.sql`

A migration é aditiva: não altera negociações, validações financeiras, catálogos, funções comerciais ou permissões existentes. Ela cria apenas a tabela de histórico de exportações, seu índice, RLS/policies e o bucket privado dedicado.

## 6. Testes

Executar na raiz do projeto:

```bash
node tests/admin-operations-regression.cjs
node tests/filter-regression.cjs
node tests/dashboard-summary-regression.cjs
node tests/director-supabase-readonly-regression.cjs
```

Também foram verificados `node --check` em todos os scripts ativos, parsing CSS, referências locais, IDs HTML e integridade do ZIP. O teste com mock não substitui a homologação no Supabase remoto com a conta ADM.

## 7. Homologação manual

1. Aplicar a migration acima no SQL Editor do projeto TRADE CONTROL.
2. Executar `verify_trade_admin_exports_history.sql` e conferir tabela, policies e bucket privado.
3. Entrar como Trade Admin; abrir `Conferência > Histórico de alterações` e conferir eventos de cadastros, negociações e conferências financeiras.
4. Gerar um fechamento para uma competência com negociações e abrir o XLSX no Excel/LibreOffice.
5. Abrir `Fechamentos > Histórico`, baixar novamente o arquivo por URL assinada.
6. Gerar um backup completo e verificar as abas de tabelas, vínculos, histórico bruto, auditoria e JSON_EXTENSO quando houver conteúdo longo.
7. Confirmar que Financeiro e Diretoria não recebem acesso à área Fechamentos nem à tabela/bucket de exportações.

## Limitações conhecidas

- Esta etapa não cria automaticamente um histórico de exportações anteriores; só registra os arquivos gerados após aplicação da nova migration.
- O backup do navegador é um backup tabular dos dados expostos ao perfil Trade Admin, não um dump físico do PostgreSQL nem um pacote binário de todos os objetos Storage.
