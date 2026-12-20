# Axis Estoque

Versão 0.2.0 para piloto de britagem e usinas. Consulte [contexto, decisões, limites e plano de evolução](PLANO.md). A instalação começa vazia. Use **Simulação** para treinamento.

## Executar localmente

Node.js 24 ou posterior, sem pacotes adicionais. No PowerShell 7, abra a pasta do projeto e execute

```powershell
$env:ADMIN_PASSWORD = Read-Host 'Senha inicial com 12 a 128 caracteres' -MaskInput
node server.mjs
```

Abra http://127.0.0.1:3000 e entre com **admin**. A senha inicial só cria o primeiro usuário em banco vazio. Para rodar os testes use `node --test`. O SQLite fica em data/axis.db. Mantenha uma única instância do servidor. Use HTTPS para acesso externo.

## Simulação

1. Como administrador, abra **Simulação**. Escolha o arquivo local cenario.json e clique em **Carregar cenário**. A confirmação substitui a simulação de todos os usuários. Não afeta Operação.
2. Ajuste os volumes e as quantidades na mesma página. Para testar outro traço, crie uma versão com um nome novo. Ajuste densidades e taxas em Parâmetros. A taxa vale para turnos lançados depois do cadastro.
3. Registre um turno com código único e as paradas com início, fim e motivo. Apenas materiais com taxa positiva geram entrada. Confira a estimativa no extrato.
4. Vincule as conchadas pelo ticket da balança. Em Balança, importe o Excel exportado pela balança (pré-visualize, confira as linhas com erro e confirme) ou informe a saída direta pelo peso líquido. Em Usinas, informe o produto pelo traço e use outro documento. O consumo é calculado pelo sistema.
5. Confira os movimentos antes do inventário. A medição representa o fim do dia e bloqueia movimentos até essa data inclusive. Para corrigir um lançamento, use **Estornar** no histórico da tela (Administrador e Engenharia) e lance de novo o valor correto. O extrato exporta em Excel (.xlsx).

## Usuários e perfis

O administrador cadastra e edita usuários em **Usuários**: perfil, usinas do operador (em branco libera todas), ativo e nova senha. Desativar ou trocar a senha encerra as sessões do usuário na hora. Cada pessoa troca a própria senha em **Minha senha**. Perfis: Administrador (tudo, inclusive usuários e simulação), Engenharia (todos os lançamentos, cadastros, inventário e estornos), Apontador da britagem (turnos e conchadas), Balanceiro (balança e importação), Operador de usina (produção das usinas liberadas) e Consulta (só leitura).

Para regenerar o cenário privado com Python 3 e a planilha de partida salva com fórmulas recalculadas pelo Excel, execute localmente

```sh
python -m pip install openpyxl
python importar.py "caminho/planilha.xlsx"
```

O conversor atende ao formato inicial com sete materiais da tabela de metas, seis traços e primeira topografia como abertura. Considera apenas balança e usinas após o dia de corte. Ignora movimentações anteriores, do próprio dia, produção histórica e medições posteriores. Gera identificadores de simulação para lotes e tickets ausentes. Não substitui uma migração contábil. Revise cenario.json antes de importar. O arquivo não acompanha o Git.

## VPS Hostinger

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

## Backup e atualização

```sh
docker compose exec -T axis node backup.mjs
docker compose cp axis:/app/data/backup-NUMERO.db ./copia.db
git pull --ff-only
docker compose up -d --build
```

Substitua o nome pelo impresso no primeiro comando. Proteja a cópia fora da VPS. Para ensaiar a restauração, em uma pasta isolada com a mesma versão, copie o arquivo como data/axis.db em um diretório de dados novo, sem arquivos WAL antigos. Execute localmente com Node e confira os usuários e saldos. Não substitua uma base em uso. Automatização de backup e homologação da VPS estão pendentes.
