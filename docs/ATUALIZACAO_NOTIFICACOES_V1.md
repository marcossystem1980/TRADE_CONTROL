# TRADE CONTROL V6.2.1 — Atualização das notificações V1

## Escopo

Esta atualização modifica somente o comportamento do sino e da caixa de notificações, preservando a estrutura visual já aprovada.

### Regras aplicadas

- **Atrasada:** negociação com situação pendente cuja `negotiation_date` seja anterior à data local atual.
- **Sem confirmação:** negociação pendente cuja data seja hoje, futura ou não esteja disponível.
- **Pagamento não localizado:** sempre aparece enquanto permanecer nessa situação.
- **Pagamento confirmado:** não aparece.
- As notificações não dependem do filtro de competência selecionado na tela.

A data usada para classificar atraso é a data real da negociação (`negotiation_date`), não o mês de referência/competência.

## Atualização automática entre usuários

O frontend se inscreve em alterações das tabelas `public.negotiations` e `public.financial_validations` por Supabase Realtime. Os eventos são agrupados por uma pequena janela de 500 ms antes de recarregar os dados, evitando várias consultas para uma mesma operação transacional.

O contador do sino e a lista já aberta são atualizados após a recarga. Não há consulta periódica/polling contínuo.

## Integração no Supabase

Aplicar uma única vez o arquivo:

`supabase/migrations/202611170002_trade_notifications_realtime.sql`

No projeto TRADE CONTROL:

1. Abra **SQL Editor**.
2. Crie uma nova consulta.
3. Cole o conteúdo integral do arquivo SQL acima.
4. Execute.

O SQL cria a publicação `supabase_realtime` somente se ela não existir e inclui nela, de forma idempotente, apenas as tabelas `negotiations` e `financial_validations`. Não cria tabelas, não altera registros e não modifica políticas RLS ou permissões existentes.

### Conferir a publicação

Execute no SQL Editor:

```sql
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('negotiations', 'financial_validations')
order by tablename;
```

O resultado esperado contém duas linhas: `financial_validations` e `negotiations`.

As tabelas já possuem políticas RLS de leitura para os perfis ativos do TRADE CONTROL; esta atualização não cria nem amplia essas políticas.

## Comportamento ao clicar

- Perfil **ADM/Trade:** navega para `Negociações > Todas` e abre os detalhes da negociação selecionada.
- Perfil **Financeiro:** navega para `Conferência > Aguardando` ou `Conferência > Não localizados`, conforme a situação, e abre os detalhes da negociação selecionada.

A abertura utiliza os modais de detalhes já existentes em cada módulo. Nenhuma nova tela ou modal foi desenhada.

## Teste local recomendado

1. Inicie o frontend por Live Server e entre como ADM.
2. Abra o sino e confirme a classificação das pendências. Uma pendência com data anterior a hoje deve aparecer como **Atrasada**; uma com data hoje ou futura deve aparecer como **Sem confirmação**.
3. Clique em uma notificação e confirme que a tela de Negociações abre com os detalhes daquele registro.
4. Em outro navegador/perfil de navegador, entre como Financeiro. Confirme um pagamento de uma negociação que estava pendente.
5. No navegador do ADM, sem atualizar a página, confira se a notificação desaparece e se o contador é atualizado. Faça também o teste marcando uma negociação como **Pagamento não localizado**: a notificação deve permanecer com esse rótulo.
6. Clique em uma notificação do Financeiro e confira se a área correta da Conferência abre com os detalhes do registro.

Se o log do navegador mostrar `CHANNEL_ERROR` ou `TIMED_OUT`, conferir se o Realtime está habilitado no projeto e se as duas tabelas aparecem na consulta da publicação acima.

## Arquivos alterados

- `frontend/trade-control/js/core.js`
- `frontend/trade-control/js/admin-negotiations.js`
- `frontend/trade-control/js/financeiro.js`
- `frontend/trade-control/css/style.css` (somente cor do indicador de atraso)
- `supabase/migrations/202611170002_trade_notifications_realtime.sql` (novo)
- `docs/ATUALIZACAO_NOTIFICACOES_V1.md` (novo)
