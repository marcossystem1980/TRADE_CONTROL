# TRADE CONTROL V6.3.4.1 — Diretoria integrada ao Supabase

**Base funcional e visual:** V6.3.4 — Estilo dos Totais  
**Etapa:** 1 da finalização pré-publicação  
**Escopo:** conectar os painéis e relatórios da Diretoria aos mesmos registros reais já utilizados pelo ADM e pelo Financeiro, mantendo a Diretoria somente para consulta.

## O que foi alterado

- O `page-boot.js` ativa o modo Supabase da Diretoria antes de carregar `core.js`, impedindo que os dados de demonstração sejam apresentados durante a inicialização.
- O ambiente da Diretoria carrega apenas os catálogos necessários para rotular dados e vínculos: grupos, classificações e lojas.
- O módulo de negociações reutiliza o mesmo carregador e a mesma normalização já utilizados pelo ADM. Não foi criada uma segunda consulta paralela para calcular os dashboards.
- A leitura usa `v_trade_negotiations`, `negotiation_commercial_groups`, `negotiation_classifications`, `negotiations` (para relações de renovação) e `negotiation_commercial_stores`.
- Os dados normalizados alimentam o mesmo `NEG`, o mesmo motor de filtros e as mesmas funções `P.dash()` e `P.rel()` utilizados pelo ADM.
- A Diretoria não expõe ações de cadastro, edição, renovação ou gravação na interface.
- Se a consulta falhar, o Dashboard e os relatórios mostram um estado de erro. Não voltam a apresentar os dados fictícios anteriores.
- A consulta usa paginação e lotes do carregador já existente.

## Segurança e banco de dados

Nenhuma migração SQL nova foi criada e nenhuma tabela, view, RPC, função, bucket ou política foi alterada nesta etapa.

As migrations já presentes no projeto declaram leitura para o papel `director` nas negociações, validações financeiras, cadastros necessários, vínculos de grupos/classificações, lojas e vínculos de lojas. As políticas de escrita das negociações e dos cadastros continuam restritas ao `trade_admin`; a alteração de validações continua restrita à função autorizada do Financeiro.

O frontend não é a fronteira final de segurança: as permissões RLS e as regras das RPCs continuam responsáveis por negar operações não autorizadas. A aplicação remota dessas migrations ainda precisa ser confirmada no projeto Supabase de destino.

## Testes executados

- `node --check` em todos os JavaScripts ativos.
- `tests/filter-regression.cjs` — 22 verificações aprovadas.
- `tests/dashboard-summary-regression.cjs` — 8 verificações aprovadas.
- `tests/director-supabase-readonly-regression.cjs` — mock de Supabase confirmou leitura de catálogos, negociação real, vínculos e ausência de ações de escrita expostas à Diretoria.
- Parsing de CSS, referências locais e IDs HTML.
- Integridade do ZIP após empacotamento.

O teste de integração da Diretoria usa um Supabase simulado e dados de teste controlados. Ele comprova o fluxo de código e a normalização, mas **não substitui a validação com a conta real da Diretoria no Supabase remoto**.

## Roteiro de homologação manual

1. Extraia o pacote em uma pasta nova e abra `frontend/trade-control` no VS Code.
2. Entre com a conta real da Diretoria pelo Live Server.
3. Confira se os indicadores, gráficos, grupos, classificações, fabricantes, evolução e relatórios apresentam os mesmos registros e valores do ADM para os mesmos filtros.
4. Confirme que a Diretoria não consegue ver controles para cadastrar, editar, renovar ou alterar pagamentos.
5. Em outra sessão, altere uma negociação ou registre uma conferência pelo perfil autorizado; confirme que a Diretoria atualiza os dados após recarregar ou receber o evento Realtime.
6. Verifique o console do navegador: deve aparecer `TRADE CONTROL: negociações e vínculos múltiplos conectados ao Supabase.` com a quantidade carregada, sem aviso de integração demonstrativa.

## Fora do escopo desta etapa

- Fechamentos e exportações do ADM.
- Consulta geral de `audit_log` no ADM.
- Tela de consulta do histórico bruto da planilha antiga.
- Publicação no GitHub/Vercel e validação de domínio.

Esses itens permanecem nas etapas seguintes da finalização.
