# TRADE CONTROL V6 — múltiplos vínculos, período automático e renovação

## Escopo desta atualização

**Migração revisada para o banco atual:** usar `supabase/migrations/202611140001_trade_multi_links_renewal.sql`, revisada antes da aplicação. Ela mantém a modalidade histórica `NULL` quando não houver modalidade explicitamente registrada nos metadados, não infere modalidade pelo nome do fornecedor e bloqueia a edição de negociações após qualquer conferência financeira. Não execute uma cópia anterior desta migração.

A V6 evolui a V5 sem reconstruir o site. O padrão visual dos cabeçalhos com o emblema dourado à esquerda e o leão verde permanece como identidade das janelas importantes.

### Cadastro de negociação

- Uma negociação pode ter um ou vários grupos comerciais.
- Uma negociação pode ter uma ou várias classificações.
- O formulário exige pelo menos um grupo e uma classificação.
- A modalidade (Trade Próprio ou Trade Farmarcas) continua identificada no mesmo cadastro de parceiro.
- O período segue opcional, de 1 a 3 meses.
- Os detalhes ficam em um único campo.

### Tabela principal

A negociação continua aparecendo em uma única linha e conserva um único valor integral. Para economizar espaço, a tabela apresenta o primeiro vínculo e a quantidade adicional:

- `FRALDAS +2` significa FRALDAS e mais duas classificações.
- `LEITES +1` significa LEITES e mais uma classificação.
- Os grupos seguem o mesmo padrão compacto.

O título/tooltip e o painel de detalhes permitem consultar os nomes completos. A apresentação compacta não cria linhas extras e não replica valores.

### Progresso do período

A contagem utiliza o mês-calendário da `negotiation_date` como primeiro mês:

- mês da negociação: `1/N`;
- mês seguinte: `2/N`;
- último mês: `N/N`;
- após o último mês: `Encerrado`.

A contagem é calculada no navegador usando a data atual local. Ela não exige atualização manual nem gravação mensal no banco. Sem período definido, a célula permanece vazia.

### Dashboard e Financeiro

- Indicadores gerais são calculados sobre a lista de negociações, uma vez por registro.
- Nos quadros por grupo e classificação, a negociação aparece em cada categoria à qual está vinculada. Os valores dessas categorias podem se sobrepor e a interface informa isso.
- O Financeiro continua conferindo uma única vez o valor integral da negociação, sem rateio ou pagamentos parciais.
- A lista financeira resume grupos como `CELLA +1`; o painel de detalhes apresenta os vínculos completos.

### Renovação

A ação **Renovar negociação** aparece no painel de detalhes do Trade. Ela abre um novo formulário com os dados comerciais da origem preenchidos: modalidade, parceiro, marca/linha, grupos, classificações, tipo de ação, período, detalhes e valor anterior para revisão.

A renovação:

- cria um novo registro e um novo código interno;
- usa a data atual como nova data de negociação e competência;
- mantém o valor anterior apenas como sugestão editável;
- recebe uma validação financeira nova, iniciada como aguardando pelo gatilho já existente;
- registra o ID da negociação de origem em `renewed_from_negotiation_id`;
- não copia resultado, comprovante, notas, conferente ou histórico financeiro da origem;
- não altera a negociação anterior.

Após o Financeiro registrar `confirmed` ou `not_located`, a negociação original fica bloqueada para edição. Isso preserva o acordo conferido e seus comprovantes; qualquer novo acordo deve ser registrado por Renovar negociação.

## Mudanças de banco incluídas (não aplicadas)

A migração aditiva `supabase/migrations/202611140001_trade_multi_links_renewal.sql`:

1. adiciona `modality`, `period_months`, `details` e `renewed_from_negotiation_id` em `public.negotiations`;
2. tenta recuperar modalidade, duração e detalhes do JSON histórico em `internal_notes`, preservando a coluna original;
3. cria `negotiation_commercial_groups` e `negotiation_classifications`;
4. preenche as novas tabelas com os vínculos únicos existentes;
5. habilita RLS e leitura para Trade Admin, Financeiro e Diretoria;
6. cria auditoria nas tabelas de associação;
7. cria a RPC transacional `trade_save_negotiation`, que salva a negociação e todos os vínculos juntos;
8. atualiza `v_trade_negotiations` e cria resumos por grupo e classificação sem multiplicar o total geral.

Os campos antigos `commercial_group_id` e `classification_id` permanecem como vínculo primário para compatibilidade com telas e consultas existentes. Não os remova nesta versão.

## Ordem segura para ativação

**Não publique o frontend V6 antes da migração no banco de teste/destino.** A V6 passa a consultar as novas tabelas, colunas e RPC.

1. Faça backup do banco Supabase e confirme o projeto correto.
2. Execute a migração `202611140001_trade_multi_links_renewal.sql` em ambiente de teste ou no SQL Editor após revisão.
3. Rode as consultas de `supabase/tests/verify_multi_group_renewal_v6.sql` e confira os resultados.
4. Teste os cenários abaixo com dados de teste.
5. Só depois publique o frontend V6.

Não reaplique as migrações V1 no projeto que já está integrado. Esta V6 é uma migração posterior e aditiva.

## Roteiro de testes de aceitação

1. Criar uma negociação com dois grupos e três classificações; verificar que a tabela exibe, por exemplo, `CELLA +1` e `FRALDAS +2`.
2. Abrir os detalhes e confirmar que todos os grupos e classificações aparecem.
3. Filtrar por cada grupo e classificação e verificar que a negociação aparece para qualquer vínculo selecionado.
4. Conferir que o Dashboard geral soma o valor uma única vez; nos relatórios por categoria, verificar a explicação de sobreposição.
5. Conferir no Financeiro que existe uma única validação e que o valor continua integral.
6. Verificar período de 1, 2 e 3 meses, incluindo a transição de mês e o status `Encerrado` depois do último mês.
7. Renovar uma negociação e confirmar que a origem permanece inalterada, o novo registro tem data/competência atuais e uma nova validação pendente, e os detalhes mostram a origem.
8. Testar Trade Próprio e Trade Farmarcas.

## Limitações de validação desta entrega

Os arquivos JavaScript foram submetidos a verificação de sintaxe. A migração SQL foi revisada estaticamente e incluída para conferência; não foi executada em um banco PostgreSQL/Supabase nesta entrega. A integração real deve ser validada depois do backup e da aplicação controlada da migração.
