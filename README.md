# Axis Estoque

Versão 0.12.0 para piloto de britagem e usinas. Consulte [contexto, decisões, limites e plano de evolução](PLANO.md). A instalação começa vazia. Todos os registros afetam a operação. Para treinamento, use outra instalação com volume próprio.

## Produção das usinas

Em **Usinas**, escolha o traço e informe a quantidade na unidade cadastrada. Confira a prévia de consumo antes de registrar. O painel abaixo do formulário mostra a produção diária em t e m³ separadamente. A tabela detalha as toneladas consumidas por insumo em cada lote e soma as colunas no rodapé. As linhas estornadas continuam visíveis e ficam fora dos totais.

Escolha uma data específica ou um período com limites inclusivos. Clique em uma barra para filtrar o dia. Combine o traço e o insumo para encontrar os lotes em que ele foi usado. O painel mostra o consumo desse insumo e o consumo de todos os componentes desses lotes. **Limpar filtros** restaura o histórico completo. Os filtros continuam ativos ao registrar um lote.

## Executar localmente

Node.js 24 ou posterior, sem pacotes adicionais. No PowerShell 7, abra a pasta do projeto e execute

```powershell
$env:ADMIN_PASSWORD = Read-Host 'Senha inicial com 12 a 128 caracteres' -MaskInput
node server.mjs
```

Abra http://127.0.0.1:3000 e entre com **admin**. A senha inicial só cria o primeiro usuário em banco vazio. Para rodar os testes use `node --test`. O SQLite fica em data/axis.db. Mantenha uma única instância do servidor. Use HTTPS para acesso externo.

## Operação

1. Confira os cadastros. Em instalações novas, registre o inventário de abertura antes dos movimentos dos dias seguintes.
2. Ajuste densidades, taxas e metas em Parâmetros. A taxa vale para turnos lançados depois do cadastro. Todo material pode ter meta: nos produzidos na britagem ela avança com os turnos e nos adquiridos de terceiros, com as compras lançadas em Insumos.
3. Registre um turno com código único e as paradas com início, fim e motivo. Apenas materiais com taxa positiva geram entrada. Confira a estimativa no extrato. Se a pá contou as viagens da bica da correia para o monte, use **Conchadas da bica**: por material, conchadas, t por concha e, se houver, o horímetro da correia. O material contado entra como conchadas × t por concha no lugar da taxa × horas; os demais seguem pela taxa. A t por concha é sugerida pela média das cargas já pesadas na balança (Carga por conchadas), quando houver.
4. Vincule as conchadas pelo ticket da balança. Em Balança, importe o Excel exportado pela balança (pré-visualize, confira as linhas com erro e confirme) ou informe a saída direta pelo peso líquido. Em Usinas, informe o produto pelo traço e use outro documento. O consumo é calculado pelo sistema.
5. Confira os movimentos antes do inventário. A medição representa o fim do dia e bloqueia movimentos até essa data inclusive. Para corrigir um lançamento, use **Estornar** no histórico da tela (Administrador e Engenharia) e lance de novo o valor correto. O extrato exporta em Excel (.xlsx).

## Demanda da obra

Em **Demanda da obra** (Administrador e Engenharia) cadastre cada serviço com o traço, a quantidade a executar e a data de início da contagem. Cadastre antes os traços em Novo traço. O sistema mostra:

- **Falta executar**: demanda menos o que foi lançado em Usinas com aquele traço desde a data de início.
- **Necessidade** de cada material: falta executar × traço, somando os serviços.
- **Falta britar ou comprar**: necessidade menos o estoque atual.

Nos materiais com demanda, o painel usa a necessidade calculada no lugar da meta digitada em Parâmetros. Se o traço mudar, edite o serviço, escolha a versão nova e marque a anterior em "Outros traços que também abatem este serviço". Para material aplicado sem passar por usina, escolha o próprio material: a demanda é abatida pelas saídas da Balança, filtradas pelo destino, se informado.

Para o TSD, cadastre o traço em kg por m² com a usina **Aplicação em pista** e lance a área executada em Usinas. Se a brita passar pela balança, marque "Agregados passam pela balança" no traço: a baixa vem só do ticket.

## Cadastros

Em **Cadastros** (Administrador e Engenharia) inclua frentes e destinos, equipamentos, fornecedores e materiais novos. Itens ativos passam a aparecer como lista nos lançamentos (destino na balança e nas usinas, britador no turno, pá nas conchadas, fornecedor nas compras); enquanto um cadastro estiver vazio, o campo continua como texto livre. Nada é apagado: use **Desativar** e **Reativar**. Material novo entra no fim da lista e precisa de densidade em **Parâmetros**, com meta opcional, e também de taxa se for produzido na britagem. Nas compras, o preço unitário (R$/t) é opcional.

## Relatórios

O relatório de conchadas atribui o peso ao período da pesagem e as pendências ao período do carregamento. A cobertura usa os 14 dias até a data final e só descarta frações ao exibir dias completos.

Em **Relatórios** escolha o relatório e o período; a tela atualiza na hora. **Exportar Excel** baixa o mesmo conteúdo em .xlsx e **Imprimir ou salvar PDF** abre a impressão do navegador em A4 paisagem (escolha "Salvar como PDF" no destino). Relatórios: Boletim diário, Resumo de movimentação, Fechamento entre inventários (calculado × medido e a taxa que fecharia a conta), Paradas e disponibilidade, Avanço das metas e Estornos e lançamentos, Saídas por frente, Saídas por placa, Conchadas por pá, Compras por fornecedor (custo médio) e Cobertura de estoque. Os relatórios por frente, pá e fornecedor agrupam pelo item do cadastro; lançamentos feitos com texto livre aparecem com "(sem cadastro)". Todos os perfis acessam.

## Usuários e perfis

O administrador cadastra e edita usuários em **Usuários**: perfil, usinas do operador (em branco libera todas), ativo e nova senha. Desativar ou trocar a senha encerra as sessões do usuário na hora. O login dura 12 horas e continua valendo depois de reinício ou redeploy. Várias pessoas podem lançar ao mesmo tempo; o servidor confere ticket repetido e material fechado no momento da gravação. Cada pessoa troca a própria senha em **Minha senha**. Perfis: Administrador (tudo, inclusive usuários e reset), Engenharia (todos os lançamentos, cadastros, inventário e estornos), Apontador da britagem (turnos e conchadas), Balanceiro (balança e importação), Operador de usina (produção das usinas liberadas) e Consulta (só leitura).

## Coolify

Use esta opção quando a VPS já tem o Coolify (ele ocupa as portas 80 e 443 com o proxy próprio). Não use o compose.yaml nem o Caddy aqui; o Coolify cuida do domínio e do HTTPS.

1. Aponte um registro A do domínio (por exemplo estoque.seudominio.com) para o IP da VPS.
2. No Coolify, **Projects → + Add → Production → + New → Public Repository**. Cole `https://github.com/cesarsecco-gif/axis_estoque`, branch `main`, e escolha o build pack **Dockerfile** (Base Directory `/`).
3. Em **General**: Domains `https://estoque.seudominio.com` e Ports Exposes `3000`. Deixe Ports Mappings vazio para não expor a porta 3000 direto na internet.
4. Em **Environment Variables**: `ADMIN_PASSWORD` com 12 a 128 caracteres (gere com `openssl rand -hex 24` e guarde num gerenciador de senhas) e `TRUST_PROXY=1`, para o limite de tentativas de login contar o IP real de cada pessoa em vez do IP do proxy. `HOST`, `PORT` e `SECURE=1` já vêm do Dockerfile.
5. Em **Persistent Storage → + Add → Volume Mount**: nome `axis-dados`, Destination Path `/app/data`. Sem esse volume o banco some a cada deploy.
6. Deixe o Health Check do Coolify desligado; a imagem já traz HEALTHCHECK em `/health` com Node (a imagem slim não tem curl). Clique em **Deploy** e acompanhe os logs até aparecer `AXIS iniciado na porta 3000`.
7. Confira `https://SEU-DOMINIO/health`, entre com **admin** e a senha, grave um lançamento de teste, clique em **Restart** e confirme que o lançamento continua lá.

Atualização: clique em **Redeploy** depois do merge em `main` (ou ligue **Auto Deploy** instalando o GitHub App do Coolify). Mantenha uma única instância; não aumente réplicas. Backup: o próprio app grava uma cópia automática por dia em /app/data/backups (no volume) e o administrador baixa ou restaura pela tela **Backup**. Veja a seção Backup e restauração. Não é preciso configurar Scheduled Tasks.

## VPS Hostinger sem Coolify

Pré-requisitos sugeridos para uma VPS Linux dedicada com Docker Engine e plugin Compose. Aponte um domínio para o IP da VPS e libere 80 e 443. Se já existir proxy usando essas portas, integre o serviço axis na rede privada desse proxy e encaminhe HTTPS para a porta interna 3000 em vez de subir o serviço web deste exemplo.

```sh
git clone https://github.com/cesarsecco-gif/AXIS_ESTOQUE.git
cd AXIS_ESTOQUE
umask 077
printf 'DOMAIN=%s\nADMIN_PASSWORD=%s\n' 'estoque.seudominio.com' "$(openssl rand -hex 24)" > .env
nano .env
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail=40 axis web
```

No editor, ajuste DOMAIN para o domínio real sem protocolo e guarde a senha gerada em um gerenciador. Crie o .env apenas na primeira instalação. Caddy solicita certificado automaticamente. Verifique `https://SEU-DOMINIO/health`, login, gravação de teste e persistência após `docker compose restart axis`. O volume dados persiste entre versões. Não use `down -v`.

## Backup e restauração

**Zerar a base.** Somente o administrador pode usar **Backup e reset → Zerar banco de dados**. Confira os lançamentos, informe a senha atual, digite `ZERAR BASE` e confirme. A ação remove todos os movimentos, inventários, parâmetros, traços, cadastros personalizados e dados antigos de simulação. Os materiais voltam ao catálogo inicial. Usuários e senhas permanecem. Todos precisam entrar novamente.

O servidor cria um backup `axis-reset-…` antes da limpeza. Se a cópia falhar ou a revisão exibida estiver desatualizada, a limpeza é cancelada. Para desfazer, baixe a cópia identificada como **Antes de zerar a base** e restaure o arquivo. As cópias seguem a retenção por tipo. A atualização do app por si só preserva os dados existentes e deixa antigos cenários inacessíveis.

**Automático.** O servidor grava uma cópia da base em `DATA_DIR/backups` (no Coolify e no Compose, `/app/data/backups`, dentro do volume) 10 segundos depois de iniciar, se a última cópia automática tiver mais de um dia, e depois a cada 24 h. Guarda as 14 mais recentes de cada tipo (automático, manual e antes da restauração). Variáveis opcionais: `BACKUP_HOURS` (intervalo em horas; `0` desliga) e `BACKUP_KEEP` (quantas cópias de cada tipo manter).

**Baixar.** Entre como administrador e abra **Backup e reset**. **Gerar e baixar backup agora** grava uma cópia nova e baixa o arquivo `.db`; a lista mostra as cópias guardadas no servidor, cada uma com **Baixar**. As cópias do servidor ficam no mesmo disco da base, então baixe uma com frequência e guarde fora da VPS, em local restrito: o arquivo contém a operação, possíveis registros históricos de versões anteriores e os usuários (senhas protegidas por hash).

**Restaurar.** Em **Backup e reset → Restaurar a partir de um backup**, escolha o `.db`, clique em **Restaurar base** e digite `RESTAURAR`. O servidor confere o arquivo (integridade do SQLite, tabelas do Axis e ao menos um administrador ativo), grava antes uma cópia `axis-restauracao-…` da base atual e substitui usuários e estados salvos numa única transação. Todas as sessões são encerradas. Backups de versões anteriores (0.1.0 em diante) são aceitos. Para desfazer, restaure a cópia `axis-restauracao-…`.

**Linha de comando.** `node backup.mjs` (no Coolify, aba **Terminal**) grava uma cópia manual e imprime o caminho. Com Compose:

```sh
docker compose exec -T axis node backup.mjs
docker compose cp axis:/app/data/backups/NOME-IMPRESSO.db ./copia.db
git pull --ff-only
docker compose up -d --build
```

## Painel e reposição

Em **Parâmetros**, Administração e Engenharia podem salvar o estoque mínimo por material, em toneladas. Zero desliga esse limite. Um saldo igual ou inferior ao mínimo positivo gera aviso no painel, inclusive sem consumo recente. Confira o inventário antes de solicitar reposição. Materiais desativados deixam de gerar avisos por mínimo.

A autonomia usa as saídas diretas e o consumo das usinas dos últimos 14 dias. Menos de 3 dias indica situação crítica, de 3 até antes de 7 indica atenção e a partir de 7 indica situação normal. Sem consumo a autonomia fica indeterminada. Os gráficos usam a mesma escala e mostram hoje e os seis dias anteriores, excluindo lançamentos estornados. Clique em Atualizar para consultar novos movimentos.

## Conciliação e inventário

Em **Relatórios → Conciliação de tickets**, confira cargas sem pesagem e pesagens sem contagem. Compare os documentos com o extrato. A pesagem define o período do par. Cargas ainda sem peso aparecem pela data de carregamento. Uma pesagem posterior pode resolver a pendência de um mês anterior.

Em **Relatórios → Faltas e sobras no inventário**, compare o peso medido com o calculado, por material e data de fechamento. A primeira medição é a abertura. Investigue as diferenças antes de atribuí-las a perdas. O fechamento já ajustou o estoque. Ambos os relatórios são apenas para consulta e exportação.

## Custos da britagem

Em **Turno da britagem**, registre o custo total do turno em reais. Deixe em branco quando desconhecido. Zero indica que não houve custo. Use o mesmo critério de composição de custos nos turnos comparados. O valor fica visível aos perfis que consultam os relatórios.

Em **Relatórios → Custos e produtividade da britagem**, confira os totais por britador, o detalhe de cada turno e a produção por correia (conchadas, t por concha média, horas de correia e t/h da correia). A produtividade divide a produção estimada pelas horas produtivas. O custo médio por tonelada usa apenas turnos com valor informado, inclusive zero. Por exemplo, R$ 250,50 em 50 t estimadas equivalem a R$ 5,01/t. Turnos estornados ficam fora dos cálculos.
