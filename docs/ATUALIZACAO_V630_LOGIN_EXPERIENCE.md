# TRADE CONTROL V6.3.0 — Login Experience

## Objetivo

Atualizar a experiência de entrada do TRADE CONTROL com uma apresentação institucional mais marcante, aproveitando a linguagem visual e o ritmo de transição da Agenda Comprador Revisão 49, sem copiar a identidade visual, o logotipo ou os ativos de outro projeto.

## Identidade visual

- Verde profundo e verde institucional como base.
- Dourado como detalhe de destaque e moldura visual.
- Superfícies creme e claras no cartão de acesso.
- Tipografia Manrope, alinhada ao frontend existente.
- Imagem `assets/leao-login-green.jpg` do próprio TRADE CONTROL no painel de entrada e na transição.
- Mensagens institucionais: Precisão, Transparência e Gestão.

## Fluxo e segurança

1. O usuário informa e-mail e senha.
2. `js/auth.js` chama `supabase.auth.signInWithPassword`.
3. O sistema consulta o registro próprio em `public.profiles`.
4. O acesso só continua se `is_active === true` e o papel tiver rota conhecida: `trade_admin`, `finance` ou `director`.
5. A camada visual mostra o ambiente correspondente ao papel retornado pelo banco.
6. O navegador segue para `admin.html`, `financeiro.html` ou `diretoria.html`, conforme a autorização existente.
7. A página de destino valida novamente Auth + perfil com `page-boot.js`, inicializa o ambiente e então libera a camada de chegada.

A escolha de ambiente não é feita pelo formulário nem pelo usuário. O visual não substitui autenticação, autorização ou RLS. Contas pendentes/inativas continuam sem acesso e não iniciam a transição.

## Arquivos alterados/adicionados

Alterados:
- `login.html`
- `css/login.css`
- `js/auth.js`
- `admin.html`
- `financeiro.html`
- `diretoria.html`
- `js/page-boot.js`
- `README.md`

Adicionados:
- `js/login-experience.js`
- `css/entrada-painel.css`
- `js/entrada-painel.js`
- `docs/ATUALIZACAO_V630_LOGIN_EXPERIENCE.md`

## Backend e dados

- Nenhuma tabela, view, função, policy, bucket, migration ou seed foi alterado.
- Nenhuma chave Supabase foi adicionada ou modificada.
- Nenhum dado comercial, negociação ou registro financeiro foi alterado.
- O fluxo de redefinição de senha continua usando `resetPasswordForEmail` e `nova-senha.html`.

## Validação desta entrega

- `node --check` nos arquivos JavaScript alterados e nos scripts de entrada.
- Parsing das folhas CSS sem erros.
- Verificação estrutural do HTML, IDs únicos e referências locais de CSS/JS/imagens.
- Verificação estática de que o login continua usando Supabase Auth e a validação de perfil/atividade antes de iniciar a transição.
- Integridade do ZIP verificada após empacotamento.

**Limitação:** a abertura automatizada do Chromium local foi bloqueada pela política de execução do ambiente (`ERR_BLOCKED_BY_ADMINISTRATOR`). Portanto, a validação visual completa e o teste interativo com uma sessão Supabase real ainda precisam ser feitos pelo usuário no Live Server, com suas contas de teste.

## Como testar localmente

1. Extraia o ZIP em uma pasta própria.
2. Abra a pasta `frontend/trade-control` no VS Code.
3. Inicie o Live Server por `index.html`.
4. Entre com uma conta ativa de teste de cada papel, validando ADM, Financeiro e Diretoria separadamente.
5. Confira a transição, a mensagem de ambiente, a abertura do painel e o comportamento em desktop e celular.
6. Teste `prefers-reduced-motion` e também a recuperação de senha.

Não é necessário executar SQL para esta revisão. Não publicar antes da validação local.
