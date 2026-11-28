# Modelo de dados proposto — TRADE CONTROL

## 1. Separação de domínios

O banco separa três contextos para não misturar operações atuais com o legado da planilha.

### Operação atual

- `profiles`: vínculo entre Auth e a pessoa que usa o sistema.
- `suppliers`: fabricantes/fornecedores cadastrados de forma normalizada.
- `supplier_pix_identifications`: nomes que aparecem no extrato e que foram associados manualmente a um fornecedor.
- `brands`: marcas e linhas.
- `commercial_groups`: somente ZTT, CELLA e FENIX para novas negociações.
- `classifications`: 13 classificações oficiais aprovadas.
- `action_types`: catálogo de ações comerciais.
- `negotiations`: acordo pelo valor integral, data de negociação e competência.
- `financial_validations`: um único estado financeiro por negociação.
- `finance_validation_events`: trilha de cada conferência feita pelo Financeiro.
- `validation_attachments`: referência aos comprovantes guardados no Storage.
- `unidentified_pix_occurrences`: ocorrência isolada de PIX não identificado; não cria ou altera negociação.

### Arquivo histórico

- `legacy_import_batches`: arquivo de origem, hash, quantidade de abas/linhas e estado da importação.
- `legacy_import_rows`: cada linha original não vazia, com nome exato da aba, número da linha, valores e fórmulas em JSONB.
- `legacy_record_interpretations`: camada opcional e revisada por pessoa para interpretar se uma linha antiga representa valor recebido, valor a receber, evento, total ou outro tipo.

### Auditoria

- `audit_log`: alterações de negociações e cadastros com ação, responsável, data/hora e valores anterior/novo.
- `finance_validation_events`: trilha específica da validação financeira.

## 2. Regra financeira central

`negotiations.amount` representa o valor integral negociado.

`financial_validations.result` aceita somente:

- `pending`: aguardando validação;
- `confirmed`: pagamento integral confirmado;
- `not_located`: pagamento não localizado.

Não existem campos para valor recebido parcial, saldo parcial ou data do pagamento. `validated_at` registra quando o Financeiro realizou a conferência, e não quando o pagamento ocorreu.

Uma trigger cria automaticamente a linha `pending` na tabela `financial_validations` quando uma nova negociação é cadastrada. Uma chave primária em `negotiation_id` garante uma única validação atual por negociação. O histórico de alterações fica em `finance_validation_events`.

O Financeiro não atualiza diretamente a tabela. A mudança ocorre pela função `finance_set_payment_result`, que valida o perfil e aceita somente `confirmed` ou `not_located`.

## 3. Relacionamentos

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : possui
  SUPPLIERS ||--o{ SUPPLIER_PIX_IDENTIFICATIONS : identifica
  SUPPLIERS ||--o{ BRANDS : representa
  SUPPLIERS ||--o{ NEGOTIATIONS : recebe
  BRANDS ||--o{ NEGOTIATIONS : referencia
  COMMERCIAL_GROUPS ||--o{ NEGOTIATIONS : classifica
  CLASSIFICATIONS ||--o{ NEGOTIATIONS : classifica
  ACTION_TYPES ||--o{ NEGOTIATIONS : categoriza
  NEGOTIATIONS ||--|| FINANCIAL_VALIDATIONS : valida
  NEGOTIATIONS ||--o{ FINANCE_VALIDATION_EVENTS : audita
  NEGOTIATIONS ||--o{ VALIDATION_ATTACHMENTS : comprova
  LEGACY_IMPORT_BATCHES ||--o{ LEGACY_IMPORT_ROWS : preserva
  LEGACY_IMPORT_ROWS ||--o| LEGACY_RECORD_INTERPRETATIONS : interpreta
```

## 4. Catálogos sem carga automática de fornecedores

O `seed.sql` insere apenas os cadastros cuja lista oficial já foi aprovada:

**Grupos:** ZTT, CELLA, FENIX.

**Classificações:** FRALDAS, LEITES, PBM, VAREJO, GENERICOS, SUPLEMENTO, PERFUMARIA, SIMILARES, DERMOCOSMETICOS, NOSSAS MARCAS, PROPAGADO, CONVENIENCIA e PERFUMES.

**Ações iniciais:** Ponta de gôndola, Display, Cestão, Campanha, Marketing, Evento, Acordo comercial e Outras ações.

Os fornecedores, PIX e marcas não são semeados a partir de rótulos da planilha, porque ainda precisam de saneamento e confirmação de equivalência.

## 5. Segurança

- `profiles.role` é o controle de acesso: `trade_admin`, `finance`, `director` ou `pending`.
- Novos usuários são criados inativos e pendentes; a atribuição de perfil é feita pelo Trade Admin.
- RLS é habilitado nas tabelas expostas.
- Trade Admin administra cadastros e negociações.
- Financeiro consulta negociações e executa a função de validação; não altera valores ou datas da negociação.
- Diretoria possui leitura gerencial.
- Comprovantes ficam em bucket privado do Storage.
- A chave `service_role` nunca deve ser publicada no HTML/JavaScript.

## 6. Views para o painel

- `v_trade_negotiations`: negociação, fornecedor, grupo, classificação, ação e situação financeira.
- `v_trade_monthly_summary`: total negociado, confirmado, aguardando e não localizado por competência.
- `v_trade_action_summary`: os mesmos indicadores agrupados por ação e competência.
- `v_trade_classification_summary`: os mesmos indicadores agrupados por classificação e competência.

As views usam `security_invoker = true` e dependem das políticas RLS das tabelas de origem.
