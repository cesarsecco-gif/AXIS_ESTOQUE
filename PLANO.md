# Axis Estoque | Contexto e plano vivo

**Versão 0.3.0 · 21/12/2026 · piloto (Fase 1)**

Atualize este arquivo no mesmo commit de cada mudança. Documente decisão, impacto nos dados, validação feita e pendências. O README concentra os procedimentos de instalação.

## Objetivo e decisões

Acompanhar por material a britagem sem balança de correia, o consumo das usinas, as compras, as saídas diretas e os ajustes por levantamento físico. Engenharia revisa o saldo e o pessoal de campo registra o turno e a carga. O Stitch orienta a interface. Seus números são descartados. A planilha de partida fornece somente uma simulação ajustável, mantida fora do repositório público. A operação inicia vazia e não herda os parâmetros de teste.

O catálogo usa códigos posicionais fixos. Nunca reordenar a lista sem migração. A grafia dos traços de concreto e asfalto foi padronizada. Os tipos de CAP seguem os cabeçalhos dos traços. Não associar metas de CAP com especificações divergentes. Nomes de traços com diferenças apenas em maiúsculas, acentos ou espaços são tratados como iguais. A versão integra o nome do traço.

## Regras

- Saldo em toneladas = abertura + produção estimada + compras − pesagem direta − consumo dos traços + ajustes físicos. Uma primeira medição sem histórico estabelece a abertura. Ausência de medição difere de volume zero.
- Produção por material = avanço de horímetro descontado o tempo improdutivo registrado pelo horímetro × taxa do material. A configuração atual é aplicada no lançamento. Movimentos anteriores conservam os valores gravados.
- Usinas baixam a quantidade em t ou m³ × dosagem em kg por unidade ÷ 1.000. O ticket de produto acabado não deve gerar uma segunda saída direta. O documento é único por ambiente para balança e usinas.
- Conchadas e pesagens se vinculam pelo ticket. Somente a balança baixa o estoque. Cada carga vinculada mostra peso líquido dividido pela contagem.
- Correções são estornos: o lançamento original fica marcado como estornado e um registro novo, com motivo e usuário, devolve a variação. O documento estornado pode ser lançado de novo com o valor correto. Não se estorna o que já foi fechado por medição posterior; uma medição só se estorna se não houver movimento depois dela. Só Administrador e Engenharia estornam.
- A importação do Excel da balança é tudo ou nada no servidor. A pré-visualização mostra cada linha com erro (data, ticket repetido no arquivo ou na base, material não cadastrado, usinado, material fechado) e só as linhas válidas seguem. Pesos em kg são convertidos para t, com detecção automática pela mediana do líquido.
- Paradas do turno são informadas por intervalo (início, fim, motivo). A soma substitui o antigo campo de minutos em vazio; turnos antigos mantêm o valor gravado.
- Inventário fecha por material e dia. Informar o volume somado dos montes. O ajuste iguala o saldo ao volume vezes densidade. Aprovar uma taxa nova exige revisão técnica separada.
- As quantidades simuladas podem ser ajustadas enquanto não houver outra medição posterior do material. Para refazer toda a série, editar a cópia local do cenário e reimportar.

## Entregue e validado

- 0.3.0 — Backup da base pelo app. Tela **Backup** só para Administrador: gerar e baixar cópia agora, lista das cópias guardadas no servidor com download, e restauração por envio do `.db` (confirmação digitando RESTAURAR). Backup automático no volume (`DATA_DIR/backups`), padrão a cada 24 h, 14 cópias por tipo (`BACKUP_HOURS`, `BACKUP_KEEP`). A cópia usa a API de backup do SQLite (consistente com a base em uso). A restauração confere integridade, tabelas e administrador ativo, grava antes uma cópia `axis-restauracao-…`, troca usuários e estados numa transação e encerra todas as sessões; bases 0.1.0 sem `active`/`plants` são aceitas. Rotas `/backups`, `/backup` e `/restore` (esta recebe `application/octet-stream`, até 500 MB). `backup.mjs` virou módulo e continua como comando, agora gravando em `backups/`. Impacto nos dados: nenhum no esquema; cria a pasta `backups` no volume. Testes: `node --test` em Node 24 (10 passaram, 2 novos: download, lista, permissões, restauração com arquivo inválido e válido, retenção, base antiga, comando) e roteiro no Chromium (backup automático no início, download, restauração e volta ao login). Sem ensaio no Coolify.
- 0.2.2 — Identidade visual AXIS, a mesma do Axis Orça: azul-marinho #062237 e bronze #d9c8b4/#978a7c do logotipo, Manrope nos títulos, Inter no texto e JetBrains Mono nos rótulos (sem fontes externas, a CSP segue `self`; cai para Segoe UI/system-ui quando a fonte não está instalada). Menu lateral azul com o logotipo AXIS + "Estoque", item ativo com filete bronze. Entrada no padrão do Orça: painel da marca com curvas de nível e estacas à esquerda e formulário à direita; no celular o painel vira faixa no topo. Logotipo e favicons em public/marca, servidos pela lista fixa do server.mjs (PNG sem charset). Sem impacto nos dados. Testes: `node --test` (8 passaram) e capturas no Chromium da entrada, painel e formulário em 1400 px e 390 px.
- 0.2.1 — Implantação pelo Coolify (build pack Dockerfile, proxy do Coolify, volume em /app/data). HEALTHCHECK no Dockerfile com Node. Variável opcional `TRUST_PROXY=1`: o limite de login usa o último IP de X-Forwarded-For, que o proxy acrescenta; sem ela segue o IP do socket. Sem impacto nos dados. Testes: `node --test` (8 passaram) e limite de login por IP com X-Forwarded-For conferido localmente. Build da imagem e Coolify real sem ensaio.
- 0.2.0 — Completa a Fase 1 do contexto sobre a 0.1.0. Perfis Administrador, Engenharia, Apontador da britagem (chave `campo`), Balanceiro, Operador de usina e Consulta. Operador de usina limitado às usinas marcadas no usuário; traços passam a ter usina (asfalto, solos, concreto), inferida pelo nome nos cenários antigos. Tela de usuários com edição de perfil, usinas, desativação e redefinição de senha, com revogação imediata das sessões; troca da própria senha. Importação do Excel/CSV da balança com conferência, placa, bruto e tara. Estornos auditáveis. Paradas por intervalo. Extrato exportado em .xlsx (leitor e gravador próprios, sem dependências). Painel com dias de estoque (saídas dos últimos 14 dias), topografia atrasada após 7 dias e alertas.
- Testes 0.2.0: `node --test` (8 testes: núcleo, estornos, paradas, cobertura, Excel ida e volta, importação com erros e duplicados, API com perfis, usinas, lote tudo ou nada, troca de senha e desativação). Conferência no navegador com Chromium: turno com parada, importação de .xlsx, estorno, cadastro de operador de usina, painel, exportação aberta com openpyxl e tela de celular. Sem ensaio na VPS.

- 0.1.0 — Node.js e SQLite em uma instância, interface responsiva, autenticação, painel, parâmetros, britagem, carregamentos, balança manual, usinas, compras, cadastro de traços, inventário, extrato CSV e simulação isolada. Perfis admin, campo, balanca, usina e consulta. Todos leem os movimentos dos dois ambientes. A função limita gravações.
- Testes locais do balanço e da API, importação do cenário de partida pelo núcleo de cálculo, login, painel e carregamento no navegador. Docker Compose e Caddy preparados, sem ensaio na VPS.
- Limites do piloto — estado completo carregado por ambiente, conexão necessária, atualização manual e sem cadastro de montes individuais. O avanço da meta conta produção registrada desde a abertura, excluindo estoque inicial. A data do extrato em Excel sai como texto dd/mm/aaaa. O mapeamento de colunas da balança é automático pelos nomes do cabeçalho e ainda não foi conferido com um arquivo real exportado pela balança da obra.

## Próximas entregas em ordem

1. Homologar VPS, HTTPS, ensaio de restauração no Coolify e separação por obra. Avaliar cópia automática para fora da VPS (e-mail, nuvem). Impedir perda de alterações concorrentes em uso de campo.
2. Conferir a importação com um arquivo real da balança e ajustar nomes de colunas e materiais. Identificação de equipamentos. Conferir um dia de ponta a ponta.
3. Adicionar montes, transferências e taxas por configuração e vigência. Cobrir pilhas zeradas e medições parciais com testes.
4. Calibrar por período entre inventários. Investigar diferenças de densidade e tickets antes de alterar taxas. Comparar dois fechamentos em paralelo com o controle atual antes de substituir a planilha.
5. Criar fila offline com prevenção de reenvio, validar no celular de campo, incluir cobertura em dias, metas por frente e alertas de atraso. Migrar para tabelas de movimentos normalizadas antes de ampliar escala.
6. Avaliar fotogrametria de celular em separado, comparando com topografia na mesma data e base.

## Histórico

| Versão | Decisão | Impacto | Verificação |
|---|---|---|---|
| 0.1.0 | Separar simulação de operação e publicar só código e documentação | Banco novo sem dados de obra | Testes locais e conferência visual parcial |
| 0.2.2 | Adotar a identidade visual do Axis Orça | Só interface e arquivos estáticos | `node --test` e capturas no Chromium |
| 0.3.0 | Backup automático, download e restauração pelo app | Pasta `backups` no volume; esquema inalterado | `node --test` e roteiro no Chromium |
| 0.2.0 | Completar Fase 1: perfis do contexto, usuários, balança por Excel, estornos, paradas, Excel no extrato, alertas | Tabela users ganha `active` e `plants` (migração automática); eventos ganham `reversedBy`, `stops`, `plate`, `gross`, `tare`; traços ganham `plant`. Bases 0.1.0 seguem válidas | `node --test` e roteiro no Chromium |
