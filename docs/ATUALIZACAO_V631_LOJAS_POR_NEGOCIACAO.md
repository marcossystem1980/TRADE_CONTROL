# TRADE CONTROL V6.3.1 — Lojas específicas por negociação FARMARCAS

**Base:** TRADE CONTROL V6.3.0 — Login Experience  
**Data:** 26/11/2026  
**Escopo:** vínculo opcional entre negociações FARMARCAS e o cadastro existente de lojas.

## Regra funcional

- O cadastro de lojas continua sendo único e independente em `public.commercial_stores`.
- O formulário só exibe o seletor de lojas na modalidade TRADE FARMARCAS.
- A seleção é opcional. Nenhuma loja marcada significa que não foram indicadas lojas específicas; não significa, por si só, que todas as lojas estejam incluídas.
- As opções são limitadas às lojas que pertencem aos grupos atualmente selecionados na negociação.
- Podem ser associadas várias lojas à mesma negociação. Uma loja pode aparecer em mais de uma negociação quando o acordo exigir.
- Não são copiados dados da loja para texto livre: a relação guarda os IDs e consulta o cadastro para exibir apelido, grupo, UF e razão social.
- A renovação cria uma nova negociação e novos vínculos, sem alterar a negociação de origem. Lojas inativas não são copiadas para uma nova renovação.

## Banco de dados

Nova tabela: `public.negotiation_commercial_stores`

- `negotiation_id` → `public.negotiations(id)`
- `commercial_store_id` → `public.commercial_stores(id)`
- Chave primária composta para evitar duplicação do mesmo vínculo.
- RLS permite leitura para Trade Admin, Financeiro e Diretoria. Escrita direta é revogada; gravação passa pela RPC autorizada.
- Trigger de auditoria registra inclusões e remoções dos vínculos.

Nova RPC: `public.trade_save_negotiation_with_stores(...)`. A função é SECURITY DEFINER, valida o papel Trade Admin, verifica modalidade FARMARCAS e pertença das lojas aos grupos informados, chama a RPC original `trade_save_negotiation` e sincroniza os vínculos dentro da mesma transação. A função anterior permanece intacta.

## Frontend

- `frontend/trade-control/js/admin-negotiations.js`: carrega os vínculos, mostra o seletor opcional, filtra opções conforme os grupos, persiste via RPC nova e apresenta detalhes compactos no drawer do ADM.
- `frontend/trade-control/js/financeiro.js`: carrega os vínculos para consulta e apresenta a mesma caixa de detalhes no drawer do Financeiro.
- `frontend/trade-control/css/style.css`: estilos responsivos do seletor e da caixa de detalhes.

## Migração e sequência

1. Confirmar que `commercial_stores` existe (migração `202611240001_trade_commercial_stores.sql`).
2. Confirmar que a RPC original multi-grupo `trade_save_negotiation` existe (migração `202611140001_trade_multi_links_renewal.sql`).
3. Aplicar apenas `supabase/migrations/202611260001_trade_negotiation_commercial_stores.sql`.
4. Executar `supabase/tests/verify_negotiation_commercial_stores.sql`.
5. Abrir a V6.3.1 no Live Server e testar os cenários documentados no README.

Não há backfill. Todas as negociações existentes permanecem sem lojas específicas até que o Trade Admin faça uma associação explícita em uma negociação editável ou numa nova negociação. Negociações já conferidas continuam imutáveis e devem usar o fluxo de renovação para um novo acordo.

## Limites da validação da entrega

A revisão do pacote inclui inspeção de alterações, verificação de sintaxe JavaScript, parsing CSS, referências locais e integridade ZIP. A migração não é executada no projeto Supabase do usuário por esta entrega; a aceitação real depende de aplicar a migration e testar com contas autenticadas ADM e Financeiro.
