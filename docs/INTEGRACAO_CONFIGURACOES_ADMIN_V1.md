# TRADE CONTROL — Integração da tela Configurações do ADM

**Base:** TRADE CONTROL V6.2.1 REVISADA  
**Data:** 17/11/2026

## O que foi integrado

A estrutura visual existente da tela Configurações foi preservada. Os três blocos passaram a utilizar os serviços reais:

1. **Meu perfil:** lê o usuário autenticado, grava `profiles.full_name` e `profiles.avatar_path`, armazena a foto no bucket privado `trade-perfis` e usa URL assinada para exibição. A troca do e-mail do próprio administrador usa `auth.updateUser({ email })`; por padrão, o Supabase envia os links de confirmação ao e-mail atual e ao novo endereço, conforme a configuração de mudança segura de e-mail do projeto.
2. **Controle de acessos:** consulta e administra uma conta Financeiro e uma conta Diretoria, identificadas por seus perfis. Permite alterar e-mail, ativar/bloquear o perfil e definir uma nova senha. Senha em branco mantém a senha atual. Para criar uma conta nova, é obrigatório informar senha de pelo menos 8 caracteres.
3. **Segurança do administrador:** confirma a senha atual por novo login e, somente depois, chama `auth.updateUser({ password })` para atualizar a senha da própria conta.

## Arquivos adicionados/alterados

- `frontend/trade-control/js/admin.js` — integração dos três formulários.
- `supabase/functions/trade-admin-access/index.ts` — função segura de gerenciamento de contas de acesso.
- `supabase/migrations/202611170001_trade_profile_storage_bucket.sql` — garante a existência e configuração privada do bucket `trade-perfis`, sem apagar arquivos.
- `supabase/config.toml` — mantém a verificação JWT habilitada para a Edge Function.

## Implantação no Supabase existente

> Esta é uma atualização aditiva. Não reaplique as migrations antigas, não execute `seed.sql` novamente e não refaça a importação histórica.

### 1. Aplicar a migration do bucket de fotos

No projeto Supabase já utilizado pelo TRADE CONTROL, abra **SQL Editor > New query**, cole o conteúdo de:

`supabase/migrations/202611170001_trade_profile_storage_bucket.sql`

Execute uma vez. A migration cria ou ajusta somente o bucket privado `trade-perfis`, limitado a 5 MB e aos tipos JPEG, PNG e WebP. Não altera nem exclui fotos já armazenadas.

As policies de leitura e gravação de fotos estão na migration anterior `202611100003_trade_control_views_and_storage.sql`; esta atualização não pede para reaplicá-la.

### 2. Publicar a Edge Function

A função se chama `trade-admin-access` e exige sessão JWT válida. Ela verifica no banco se quem chamou é `trade_admin` e está ativo antes de consultar, criar ou alterar uma conta.

Com o Supabase CLI instalado e o projeto já vinculado, execute na pasta raiz do projeto:

```bash
supabase functions deploy trade-admin-access
```

Se ainda não vinculou a pasta ao projeto, use o projeto correto antes de publicar:

```bash
supabase link --project-ref mtdsdzxiizszqjwywvbq
```

A função usa as variáveis gerenciadas pelo ambiente Supabase (`SUPABASE_URL`, `SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SERVICE_ROLE_KEY`). A chave `service_role` nunca deve ser copiada para HTML, JavaScript, arquivos públicos ou Vercel como variável exposta ao navegador.

### 3. Publicar o frontend

Publique a pasta `frontend/trade-control` na Vercel, mantendo a configuração atual do site. O arquivo `js/supabase-config.js` continua usando somente a chave publicável.

## Roteiro de validação

Faça os testes com o usuário Administrador Trade e confirme cada resultado antes de considerar a etapa concluída:

1. Abra Configurações e confira se nome e e-mail atuais foram carregados.
2. Altere somente o nome, salve e atualize a página. O novo nome deve permanecer e aparecer no cabeçalho.
3. Envie uma foto JPG/PNG/WebP de até 5 MB, salve e atualize a página. A foto deve permanecer no perfil e no cabeçalho.
4. Altere o e-mail do próprio administrador. Confirme o link recebido no novo endereço; antes da confirmação, o e-mail antigo continua sendo o endereço válido.
5. Confira se os e-mails reais das contas Financeiro e Diretoria foram carregados nos respectivos cartões.
6. Teste bloquear uma conta em um horário combinado com o responsável. Após sair e tentar entrar novamente, o acesso bloqueado deve ser recusado. Depois reative a conta.
7. Altere a senha de uma conta Financeiro/Diretoria somente com autorização do responsável e teste o novo login.
8. Teste a senha do próprio administrador: senha atual incorreta deve ser recusada; senha atual correta e confirmação coincidente devem permitir a troca.

## Observações de segurança e limites atuais

- O painel foi estruturado para **uma conta Financeiro e uma conta Diretoria**, como nos dois cartões atuais. Se o banco encontrar mais de uma conta com o mesmo papel, a função interrompe o gerenciamento desse papel para evitar alterar uma conta ambígua.
- O painel não mostra nem recupera senhas existentes. Uma senha só é substituída quando uma nova senha é informada.
- A troca administrativa de e-mail nas contas Financeiro/Diretoria é aplicada diretamente pela função Auth Admin autenticada, sem fluxo de confirmação, conforme o comportamento de `updateUserById`. A troca do e-mail do próprio Administrador usa o fluxo normal de confirmação do Supabase.
- Bloquear `profiles.is_active` impede a autorização do usuário nas páginas e nas policies que verificam `has_any_role`. O usuário deverá sair e entrar novamente para refletir o novo estado visual.
- A chave `service_role` é usada somente no runtime protegido da Edge Function. Nunca a inclua no frontend.
- Não foi executada nenhuma alteração no projeto Supabase remoto por esta entrega. A migration e a função precisam ser publicadas no projeto correto antes dos testes.
