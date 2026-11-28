# Diagnóstico da planilha e do frontend recebidos

## 1. Arquivos inspecionados

- Frontend: `TRADE_CONTROL_FRONTEND.zip`.
- Planilha: `RECEBIMENTOS DE TRADE 2025-2026(2).xlsx`.
- SHA-256 da planilha: `181105f4fba3e0e514eb2462206519906f79d0d71e52a52cce4741f270a77423`.

## 2. Estrutura da planilha

A planilha possui **26 abas**, cobrindo os meses de 2025 e janeiro a outubro de 2026, além de abas próprias de marketing e corridas/eventos.

Na inspeção, foram encontrados:

- **1.406 linhas não vazias** exportadas para o arquivo de preservação bruta;
- **141 linhas de cabeçalho repetidas** com identificadores como `FORNECEDOR`/`FORNECERDO`;
- **121 células com fórmulas** (em 121 linhas com fórmula);
- **1.601 linhas físicas** somadas nas faixas usadas das 26 abas.

As faixas originais estão em `data/workbook_sheet_manifest.csv`. Os nomes das abas foram preservados exatamente, inclusive `JULHO26 ` (espaço no final) e `SETEMBRO.26` (ponto no nome).

### Estruturas encontradas

- Janeiro a abril de 2025 usam uma estrutura mais larga, com colunas espaçadoras: `A:I`.
- Maio a dezembro de 2025 e os meses de 2026 usam predominantemente `A:E`.
- Os cabeçalhos reaparecem dentro de cada aba para separar blocos de lançamentos.
- Em algumas abas há seções de `DINHEIRO EM CONTA`, `DESCONTO EM BOLETO` e `A RECEBER`.
- `AÇÕES MARKETING 2025` registra ações/recebimentos em uma estrutura própria.
- `CORRIDA 2025`, `CORRIDA OUTUBRO2025` e `CORRIDA 9 ANOS2026` possuem estrutura de evento, com fornecedor, valor a receber, tipo de negociação, status e, em uma das abas, data de pagamento.

### Colunas não são semanticamente uniformes

Mesmo quando o cabeçalho parece igual, a posição muda conforme a aba. Nas abas antigas, por exemplo, `NEGOCIADO`, `PERIODO`, `RECEBIDO` e `DATA` aparecem nas colunas D, F, H e I; em abas posteriores aparecem em B, C, D e E.

Também há situações em que:

- `NEGOCIADO` contém texto livre, percentual, descrição de campanha ou forma de investimento — não necessariamente valor monetário;
- `PERIODO` contém datas seriais do Excel, meses, intervalos textuais ou está vazio;
- `DATA` contém número serial de data ou texto como `AGUARDANDO PAGAMENTO` / `PAGAMENTO EM ABRIL`;
- o bloco usa `RECEBIDO` ou `A RECEBER`, dependendo da seção;
- status aparecem como texto livre, incluindo `PAGO`, `AGUARDANDO PAGAMENTO`, `PAGO 1/3` e a grafia original `PEDENTE`;
- há linhas de total/formuladas que não devem ser tratadas como lançamentos individuais.

A planilha, portanto, **não é uma única tabela relacional com cabeçalho padronizado**. A extração bruta mantém a posição e o conteúdo de cada linha para que a interpretação seja feita sem perda.

## 3. O que não existe como cadastro confiável na planilha

Não foi encontrada uma aba mestre confiável e padronizada de fornecedores, marcas, PIX, grupos, classificações e tipos de ação. Os nomes de fornecedores aparecem em texto livre, com variações, abreviações, erros de digitação e, às vezes, mais de uma empresa ou marca dentro do mesmo texto.

Também há referências a grupos misturadas no nome do fornecedor — por exemplo, rótulos com `T. Z&T`, `TRIANGULO E ZANOL`, `CELLA`, `FÊNIX` ou `ZANOL`. Isso não autoriza converter automaticamente o texto para ZTT, CELLA ou FENIX. O texto original fica preservado até validação humana.

As abas mensais não informam de modo uniforme grupo, classificação e marca em colunas dedicadas. Não serão preenchidos por inferência.

## 4. O que foi encontrado no frontend

O frontend recebido é um site estático com páginas separadas para Trade, Financeiro e Diretoria:

- `admin.html`
- `financeiro.html`
- `diretoria.html`
- `js/core.js`, `js/admin.js`, `js/financeiro.js`, `js/diretoria.js`
- `css/style.css` e pasta `assets/`.

A camada atual ainda é uma demonstração em memória:

- `js/core.js` declara arrays locais como `NEG`, `FAB`, `LOG`, `MARCAS` e `PERFIS`;
- existem 16 negociações de demonstração e uma lista de fornecedores/identificações demonstrativa;
- não foi identificada chamada ao Supabase nem persistência em `localStorage` nos arquivos JavaScript recebidos;
- ações de cadastro e alteração mudam os arrays enquanto a página está aberta, mas ainda não são operações persistentes de banco.

### Divergência importante com a regra financeira aprovada

A página Financeiro atual permite informar `valor recebido nesta conferência`, `data real do recebimento`, receber parcialmente e calcular diferença. Isso diverge da regra já aprovada para o sistema novo:

1. Trade cadastra o valor integral da negociação.
2. Financeiro apenas verifica se o pagamento integral aconteceu.
3. O resultado é `confirmado` ou `não localizado`.
4. Não existe valor recebido parcial nem data do pagamento no formulário de validação.
5. Data/hora da validação serve apenas para auditoria.

O backend foi desenhado para a regra aprovada. A página Financeiro precisará de uma pequena adequação funcional antes da integração, para não oferecer campos que o banco não aceita.

## 5. Decisão de migração

A planilha será importada primeiro como **arquivo bruto por linha**, em `legacy_import_rows`, com:

- lote e hash do arquivo;
- nome original da aba;
- número original da linha;
- vetor de valores de todas as colunas usadas, mantendo `null` nos espaços vazios;
- vetor de fórmulas originais separado dos valores calculados.

O arquivo original também acompanha este pacote. Nenhuma linha histórica é inserida como negociação nova, fornecedor mestre ou validação financeira atual. A interpretação histórica será feita em segunda etapa, registro por registro ou por regras explicitamente aprovadas.
