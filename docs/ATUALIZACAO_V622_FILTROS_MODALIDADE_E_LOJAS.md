# TRADE CONTROL V6.2.2 — filtros, modalidade e cadastro de Lojas

## Escopo desta revisão

- Reaproveita o comportamento da pesquisa já existente em Negociações, posicionando um único campo Fabricante / fornecedor junto aos filtros nas telas que compartilham filtros de negociação.
- Mantém um único campo de pesquisa de parceiro. O Financeiro conserva uma busca separada por identificação PIX ou marca; não há dois campos para pesquisar fabricante/fornecedor.
- Adiciona ao Dashboard de ADM e Diretoria o gráfico horizontal de negociações por modalidade, com quantidade de acordos e valor negociado. Inclui a categoria “Modalidade não informada” quando aplicável, sem inferir a modalidade histórica.
- Adiciona a opção “Lojas” aos Cadastros do ADM, reutilizando o padrão existente de listagem, pesquisa, detalhes, inclusão, edição e desativação.
- Cada loja fica vinculada a um registro já existente em `commercial_groups` (CELLA, FENIX ou ZTT). O apelido é único globalmente, inclusive em registros inativos. UF é validada por restrição do banco.
- Unifica o estilo do botão “Sair da conta” para ADM, Financeiro e Diretoria.

## Estrutura de Lojas

Tabela nova: `public.commercial_stores`.

Campos: `nickname`, `commercial_group_id`, `uf`, `legal_name`, `is_active`, `created_by`, `updated_by`, `created_at`, `updated_at`.

Não foram adicionados campos de loja às negociações, porque essa relação não fazia parte do escopo solicitado nesta etapa. O cadastro é independente e vinculado ao grupo comercial.

## Migração

`supabase/migrations/202611240001_trade_commercial_stores.sql` é aditiva; não recria nem altera as tabelas existentes. Deve ser revisada e aplicada no Supabase antes do teste do cadastro Lojas. Até lá, os cadastros anteriores continuam carregando; a opção Lojas exibe um aviso e não permite gravações. O script de verificação somente leitura está em `supabase/tests/verify_commercial_stores.sql`.

## Observação sobre Diretoria

Nesta versão recebida, `diretoria.js` e a documentação anterior identificam a área da Diretoria como demonstrativa; os exemplos atuais têm modalidade `TRADE PRÓPRIO`. O novo gráfico foi acrescentado usando os dados já exibidos naquele painel. Portanto, o gráfico da Diretoria continua demonstrativo até uma etapa de integração de leitura real, enquanto o ADM utiliza as negociações consultadas no Supabase.

## Validação realizada nesta entrega

- Verificação de sintaxe dos arquivos JavaScript.
- Conferência estática da estrutura HTML e dos caminhos de recursos.
- Verificação dos pontos de integração dos filtros e dos novos cadastros.
- Migração SQL revisada estaticamente; não executada contra o Supabase remoto.
- Não foram realizadas alterações em Auth, dados existentes, Storage, permissões remotas ou negociações.
