> **Nota para a atualização V6:** este arquivo descreve o plano histórico da instalação inicial. Como o TRADE CONTROL já possui Supabase integrado, não reaplique as migrations iniciais, o seed ou a importação da planilha. Para a atualização atual, faça backup e siga exclusivamente `ATUALIZACAO_V6_MULTIGRUPOS_RENOVACAO.md`, aplicando a migração V6 aditiva após revisão.

# Plano de implantação — VS Code + GitHub + Supabase + Vercel

## Antes de começar

Este pacote não está ligado a um projeto Supabase remoto. Antes de aplicar SQL, confirme que o projeto de destino pertence ao TRADE CONTROL. Não reutilize o projeto da Copa nem outro projeto existente sem revisar o que já está nele.

## 1. Abrir no VS Code e organizar o repositório

1. Extraia `TRADE_CONTROL_BACKEND_V1.zip`.
2. Abra a pasta extraída no VS Code.
3. A pasta `frontend/trade-control/` contém as páginas do site recebido. Foi acrescentado um `index.html` simples para direcionar a rota raiz a `admin.html`; os arquivos originais de página, CSS, JS e assets foram preservados.
4. A pasta `supabase/` contém o banco versionado em migrations.
5. Faça o primeiro commit no GitHub antes de aplicar o SQL remoto, para manter o histórico do que será instalado.

O frontend continua HTML/CSS/JS puro. Não precisa de Node.js para abrir as páginas estáticas. O Supabase CLI é opcional para executar o fluxo de migrations; se preferirmos, podemos aplicar os arquivos SQL pelo SQL Editor do Supabase com acompanhamento passo a passo.

## 2. Criar/confirmar o projeto Supabase

No Supabase, confirme o projeto dedicado do TRADE CONTROL. Guarde o Project URL e a chave pública (`anon`/publishable key) para a integração posterior.

**Nunca cole no frontend ou no Vercel uma chave `service_role`/secret key.** Essa chave ignora as proteções RLS.

## 3. Aplicar as migrations na ordem

Aplicar nesta ordem:

1. `supabase/migrations/202611100001_trade_control_core.sql`
2. `supabase/migrations/202611100002_trade_control_security.sql`
3. `supabase/migrations/202611100003_trade_control_views_and_storage.sql`

A alternativa de trabalho versionado recomendada é usar Supabase CLI, `supabase/migrations` e `supabase db push` no projeto vinculado depois de revisar a saída. A documentação oficial recomenda registrar alterações em arquivos de migration e evitar mudanças manuais no banco remoto depois que esse fluxo estiver estabelecido.

## 4. Criar os buckets privados

Antes do upload de arquivos, crie no Storage:

| Bucket | Acesso | Tipos recomendados | Limite recomendado |
|---|---|---|---:|
| `trade-comprovantes` | Privado | PDF, JPEG, PNG | 15 MB |
| `trade-perfis` | Privado | JPEG, PNG, WebP | 5 MB |

As políticas dos comprovantes e fotos estão no arquivo de migration 3. O XLSX original permanece preservado na pasta `data/`; nesta primeira fase não é necessário armazená-lo novamente no Supabase.

## 5. Criar o primeiro administrador

1. Em Authentication > Users, convide/crie a conta do administrador.
2. O trigger cria um perfil `pending` e inativo.
3. Copie o UUID do usuário recém-criado.
4. Substitua `COLOQUE-AQUI-O-UUID-DO-USUARIO` em `supabase/bootstrap_first_admin.sql` e execute uma única vez.
5. Confira se o perfil ficou `trade_admin` e `is_active = true`.

Depois, o Trade Admin poderá autorizar perfis Financeiro e Diretoria pela função administrativa que será chamada pela interface.

## 6. Inserir catálogos oficiais

Execute `supabase/seed.sql`. Ele cadastra os três grupos aprovados, as 13 classificações oficiais, oito tipos iniciais de ação e o lote de origem do Excel.

Não existe uma carga automática de fornecedores, porque os rótulos da planilha não formam um cadastro mestre limpo.

## 7. Importar o arquivo histórico bruto

A tabela `legacy_import_batches` terá um registro preparado pelo `seed.sql`.

Importe `data/historical_import_rows.csv` na tabela `public.legacy_import_rows`, mapeando as seis colunas pelo cabeçalho. A coluna `raw_cells` e `raw_formulas` contém arrays JSON; os valores vazios entre células são preservados como `null`, a aba e a linha original ficam em colunas próprias.

Depois da importação, confira:

```sql
select count(*) as linhas_importadas
from public.legacy_import_rows
where batch_id = 'd2f18b6a-1f45-4f7c-9055-202611100001';

select source_sheet, count(*) as linhas
from public.legacy_import_rows
where batch_id = 'd2f18b6a-1f45-4f7c-9055-202611100001'
group by source_sheet
order by source_sheet;
```

O total esperado para a carga bruta é **1.406 linhas**. Não importe esse CSV em `negotiations`, `financial_validations` ou `suppliers`.

## 8. Integração do frontend (próxima etapa)

O frontend atual contém dados de demonstração e ainda não chama o Supabase. Na integração:

- carregaremos o SDK `@supabase/supabase-js` v2 pelo navegador, sem exigir Vite/React;
- criaremos um arquivo de configuração contendo apenas Project URL e chave pública;
- substituiremos os arrays de demonstração pelas consultas/views Supabase;
- protegeremos páginas por sessão e perfil;
- conectaremos CRUD de Trade, função de validação financeira, notificações, perfil e Storage;
- corrigiremos o formulário Financeiro para remover valor parcial/data do pagamento;
- manteremos RLS como segurança real, não apenas bloqueios visuais no menu.

## 9. GitHub e Vercel

- GitHub será o repositório central do frontend e das migrations.
- Vercel publicará `frontend/trade-control/` como site estático. A pasta contém `index.html` como entrada e redirecionamento inicial para `admin.html`. Configure `frontend/trade-control` como Root Directory do projeto Vercel, selecione o preset **Other** e deixe o Build Command vazio (sem build).
- Os arquivos de migration permanecem no mesmo repositório, mas são aplicados ao Supabase pelo fluxo de banco, não pelo deploy estático do Vercel.
- Quando o Supabase estiver conectado, o frontend usa somente a chave pública com RLS. Segredos de servidor ficam fora do código e fora do navegador.
