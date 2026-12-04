# Leads Maps CRM

Gerenciador de leads com kanban de acompanhamento e histórico de atendimentos. Os leads chegam pela prospecção na base de CNPJ da Receita Federal e por buscas no Google Maps feitas pelo [gosom/google-maps-scraper](https://github.com/gosom/google-maps-scraper). Não usa IA em nenhuma etapa. Projeto pessoal.

## Como está dividido

| Parte | Onde roda | O que tem | Custo |
|---|---|---|---|
| CRM online | Supabase pessoal (plano Free) + site estático (Netlify ou Cloudflare Pages) | Login, leads, kanban, histórico de atendimentos | 0 |
| Prospecção | PC com Docker | Base de CNPJ da Receita (Postgres), importador mensal, scraper do Google Maps | Só o disco do PC |

A mesma pasta `public/` serve as duas partes. No PC, o servidor local entrega a tela com as abas Prospecção e Google Maps, e o envio de empresas grava direto no Supabase, logado com o seu usuário. Na web, o site mostra Kanban, Leads e as empresas do Google Maps guardadas no CRM online. O Supabase nunca vê a base de CNPJ, só as empresas que você escolhe.

## 1. Configurar o Supabase (uma vez)

1. Crie um projeto na sua conta pessoal do Supabase.
2. Aplique a migration do CRM: cole [supabase/migrations/20261027150000_crm.sql](supabase/migrations/20261027150000_crm.sql) no SQL Editor do painel e rode (ou `supabase db push` com a CLI ligada ao projeto).
3. Em Authentication > Users, crie o seu usuário com e-mail e senha. Depois, em Authentication > Sign In / Providers, desligue o cadastro aberto ("Allow new users to sign up").
4. Copie a URL do projeto e a chave pública (Project Settings > API) para o `.env` (veja o `.env.example`). Nunca use a chave secreta: ela vai para o navegador e passa por cima da RLS. O código recusa a chave secreta se ela for colocada no lugar errado.

Depois, as migrations seguintes da mesma pasta, em ordem, e a função de cadastro de usuários ([INSTALAR.md](INSTALAR.md), "Usuários da equipe").

O que as migrations garantem no banco, testado em [test/crm-sql.test.js](test/crm-sql.test.js):

- cada empresa atendida pelo sistema (All Med, Empresa B...) é independente: quem é de uma não lê, não grava e não conta nada da outra, nem pelo Painel; cada membro é de uma empresa só, e o administrador entra em todas (tabela `empresas` e `empresa_id` em cada dado, com a separação na RLS; migration `20261116200000_varias_empresas.sql`, detalhes em [INSTALAR.md](INSTALAR.md), "Várias empresas");
- a equipe (membros ativos) de cada empresa vê e trabalha os mesmos leads e atendimentos (RLS); conta fora da equipe, membro desativado e visitante sem login não leem nada;
- cada pessoa abre só as telas que o administrador liberou (tabela `membro_telas`; as policies pedem `crm.pode('<tela>')`); o administrador abre todas; sem a tela, o banco não entrega os dados dela (migration `20261112120000_acessos.sql`, detalhes em [INSTALAR.md](INSTALAR.md), "Acessos por tela");
- só a função `usuarios`, com a chave secreta, cadastra e desativa membros, e só a pedido de um admin; o primeiro acesso (a pessoa cadastrada cria a própria senha digitando o e-mail) vale uma vez só, com tentativas limitadas ([test/usuarios.test.js](test/usuarios.test.js));
- quem criou, origem, CNPJ e datas não podem ser alterados depois de criados (permissão por coluna);
- nada é apagado de verdade: arquivar preenche `deleted_at`, e o histórico de atendimentos não se edita; só o administrador exclui um registro manual (ligação, WhatsApp, e-mail, reunião, visita, outro) pela função `public.excluir_atendimento`, que esconde o registro da ficha, do último contato e do Painel, mas o guarda no banco com quem excluiu e quando (`deleted_by`, `deleted_at`); a mudança de etapa não se exclui;
- mudança de coluna no kanban grava sozinha no histórico, e o usuário não consegue forjar esse registro;
- a mesma empresa prospectada (CNPJ ou lugar do Maps) não entra duas vezes como lead da mesma empresa do sistema, nem depois de arquivada; na All Med e na Empresa B ela pode ser lead das duas;
- a conta de quem criou um lead não pode ser apagada (o trabalho é da equipe); para tirar alguém, desativa-se;
- a equipe guarda as empresas das buscas do Google Maps e exclui uma busca (preenchendo `deleted_at`), mas não apaga de verdade nem mexe nas datas; quem está fora da equipe não grava;
- site, e-mails, CNPJ, avaliação e tamanhos de texto são validados por CHECK.

## 2. Rodar a parte do PC (Docker)

Passo a passo completo no Windows, do zero: [INSTALAR.md](INSTALAR.md). Resumo:

1. Instale o Docker (Docker Desktop no Windows ou Mac, Docker Engine no Linux).
2. Clone o repositório (`git clone https://github.com/4Him-Technology/all-med.git`), crie o `.env` a partir do `.env.example`, troque `POSTGRES_PASSWORD` e preencha as variáveis do Supabase.
3. Suba e abra `http://localhost:3000`:

```bash
docker compose up -d --build
```

4. Carregue a base da Receita. Comece por um estado para medir o tempo; sem `--ufs` vai o Brasil inteiro, que pede uns 100 GB livres:

```bash
docker compose run --rm app node importador/importar.js --ufs SP
```

5. Para usar também a aba Google Maps:

```bash
docker compose --profile maps up -d
```

Detalhes:

- A migration da base de CNPJ ([db-local/migrations/](db-local/migrations/)) roda sozinha na primeira subida, com o volume do banco vazio. Uma migration nova depois disso: `docker compose cp db-local/migrations/<arquivo>.sql db:/tmp/m.sql` e `docker compose exec db psql -U postgres -v ON_ERROR_STOP=1 -f /tmp/m.sql` (o `<` do bash não funciona no PowerShell).
- Backup: o que importa está no Supabase (faça o backup por lá). No PC ficam só a base de CNPJ, que dá para recarregar da Receita, e as buscas do Maps ainda não enviadas, no volume `crmdata`.
- Para voltar a base de CNPJ ao mês anterior: `docker compose exec db psql -U postgres -c "select cnpj_carga.reverter()"`.
- As portas ficam presas em `127.0.0.1`: a tela local não tem login próprio e não deve ser aberta na rede.

## 3. Publicar o site (Kanban e Leads na web)

No Netlify ou no Cloudflare Pages, ligue o repositório e configure:

- comando de build: `node scripts/gerar-config.js`
- pasta publicada: `public`
- variáveis: `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`; no Cloudflare, também `NODE_VERSION=24.19.0` e `SKIP_DEPENDENCY_INSTALL=1`
- opcional: `PC_URL` com o endereço do túnel até o PC ([INSTALAR.md](INSTALAR.md), passo 8), que faz Prospecção e Google Maps aparecerem no site enquanto o PC estiver ligado

O build gera `public/config.js` (com `local: false`, que esconde as abas do PC) e `public/_headers` com CSP, HSTS e os demais cabeçalhos de segurança. Depois coloque o endereço do site em `WEB_URL` no `.env` do PC para ter o atalho "CRM online".

Rollback do site: os dois hosts guardam os deploys anteriores e voltam com um clique. Rollback do banco: o script de desfazer está no topo da migration.

## Prospecção por CNPJ

Usa os [dados abertos do CNPJ](https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj) que a Receita publica todo mês (cerca de 8 GB compactados, uns 70 milhões de estabelecimentos).

| Grupo | Filtros | Como sai da base da Receita |
|---|---|---|
| Localização | vários estados, várias cidades, bairros | `uf`, `municipio` e `bairro`. Bairro compara sem acento e sem caixa, mas o nome precisa bater ("JD" e "JARDIM" contam como nomes diferentes) |
| Ramo | CNAE, com opção de incluir atividade secundária | `cnae_fiscal_principal` e `cnae_fiscal_secundaria` |
| Situação | ativa, suspensa, inapta, baixada, nula | `situacao_cadastral` |
| Perfil | porte (micro, pequeno porte, demais, não informado), Simples, MEI, matriz/filial, natureza jurídica | arquivos Empresas e Simples |
| Abertura e capital | intervalo de datas, capital mínimo e máximo | `data_inicio_atividade`, `capital_social` |
| Contato e sócios | só com telefone, só com celular, só com e-mail, ocultar e-mail de contabilidade, só com sócio fundador, faixa etária do sócio principal | ver limitações abaixo |

Limitações que vêm da própria base:

- **Celular**: a Receita não marca o tipo. É celular o número de 9 dígitos começando em 9, ou de 8 dígitos começando em 6 a 9 (cadastro antigo); fixo começa em 2 a 5.
- **E-mail de contabilidade**: é marcado assim o e-mail que aparece em 5 ou mais empresas diferentes, ou que tem "contab", "contador", "escritorio" ou "assessoria" no endereço.
- **Idade do sócio**: a Receita só informa a faixa etária, nunca a idade exata, e o CPF vem mascarado. O sócio principal é a pessoa física com cargo de gestão que entrou primeiro.
- **Sócio fundador**: sócio cuja data de entrada é igual ou anterior à data de abertura da matriz.
- **MEI e empresário individual** não têm quadro de sócios, então os filtros de sócio não os alcançam.
- Telefone e e-mail são os declarados à Receita e podem estar desatualizados.

A carga mensal ([importador/importar.js](importador/importar.js)) baixa e descompacta em streaming, faz COPY direto no Postgres, monta tudo num esquema separado e só troca no fim. Se algo falhar no meio, a base publicada continua a anterior.

Sem Docker, dá para testar a tela com `CNPJ_DEMO=1` no `.env` e `npm start`: o servidor sobe um Postgres em memória (PGlite) com cinco empresas fictícias.

## Google Maps

A aba Google Maps abre no mapa das empresas guardadas no CRM online (mais abaixo). As buscas novas pelo scraper abrem pelo botão "Nova busca pelo PC", no topo, ao lado de "Novo lead" (só no PC, ou no site quando há o túnel). O formulário abre numa janela por cima do mapa, com ramo, cidade e bairro; cada ramo vira uma busca separada. O servidor local manda a busca para o scraper, acompanha o job e guarda o resultado no PC.

Quando a busca termina, a tela de quem está logado guarda as empresas dela no CRM online, tira a busca do PC e o mapa relê as empresas ([public/buscas-mapa.js](public/buscas-mapa.js); a conversão está em `lugaresDaBusca`, em [public/lugares.js](public/lugares.js)). Isso acontece sozinho, mesmo com a pessoa em outra aba, enquanto o sistema estiver aberto. A faixa no painel do mapa mostra as buscas que estão rodando e o que entrou. Como na carga das planilhas, só entram empresas com endereço, telefone e nota, e a faixa diz quantas ficaram de fora. O botão "Buscas feitas" lista cada busca guardada (um ramo num lugar), com "Ver no mapa", que filtra o mapa por ela, e "Excluir", que pede um segundo clique e tira as empresas dela do mapa (`deleted_at`; o que já foi para o kanban continua lá). Repetir uma busca excluída traz as empresas de volta.

O site não depende de o PC estar atualizado. O PC numa versão antiga não tira a busca guardada, e ela continua aparecendo na lista dele. Mesmo assim, o site não grava a busca de novo nem anuncia outra vez, e uma busca excluída não volta. Antes de guardar, o site confere se alguma empresa daquela busca já foi gravada depois que ela terminou, mesmo que tenha sido excluída depois (`buscaJaGuardada`, em `public/crm.js`). A busca que não trouxe nenhuma empresa completa não deixa rastro no banco; para ela, cada navegador lembra o que já guardou.

Sem o CRM online (só o PC), a aba continua sendo a lista de cartões das buscas, cada uma com a lista e o mapa do que achou e o botão "Mandar para o kanban".

O scraper só roda em Docker. O `.exe` de Windows v1.18.1 falha em toda busca (issue [gosom/google-maps-scraper#322](https://github.com/gosom/google-maps-scraper/issues/322)). `npm run scraper:fake` sobe um servidor que imita a API do gosom com empresas fictícias, para mexer na tela sem raspar o Google.

### Mapa das empresas guardadas no CRM online

As empresas das buscas pelo PC e as levantadas fora do sistema (por exemplo, numa planilha) ficam na tabela `maps_lugares` do CRM online (migrations `20261110120000_maps_no_crm.sql` e `20261112110000_maps_buscas_do_pc.sql`). Só entram as que têm endereço, telefone e nota do Google.

A tela é um mapa só com todas elas ([public/mapa.js](public/mapa.js); a lógica sem tela está em [public/lugares.js](public/lugares.js), testada em [test/lugares.test.js](test/lugares.test.js)):

- O painel à esquerda tem a busca por nome, categoria ou endereço, os segmentos (a cor do pino é a do segmento) e os filtros de região, categoria do Google, nota mínima, com site, com celular e fora do kanban. O número ao lado de cada opção é quantas empresas ela traria com os outros filtros como estão.
- A lista mostra as empresas que estão na área do mapa. Ao mexer no mapa ela acompanha, e "Ver todas" volta a enquadrar o filtro inteiro.
- Pinos próximos se juntam num círculo com a contagem (leaflet.markercluster, versão fixa com SRI, como o Leaflet); clicar no círculo aproxima.
- Clicar numa linha ou num pino abre a ficha da empresa no mapa, com telefone, WhatsApp (quando o número tem formato de celular), site e a página no Google Maps.
- As marcadas vão para o kanban pela barra escura no pé do mapa. Acima de 50 de uma vez, o botão pede um segundo clique, porque lead criado não se apaga, só se arquiva um por um. O lead leva nas observações o segmento, o local da pesquisa e o serviço.

- Empresa com nome parecido com um cliente ativo continua no mapa, mas ganha a etiqueta âmbar "Parece cliente" na lista e um aviso na ficha com o nome do cliente; o painel diz quantas são. É só uma ajuda para conferir: a regra está em `parecidoCom`, em [public/clientes.js](public/clientes.js) (ver Clientes ativos).

O mapa não depende do PC, então a aba também aparece no site para quem está logado.

A equipe grava nessa tabela só pelo que a tela manda: as colunas da empresa e o `deleted_at` (sem DELETE e sem mexer nas datas), e só quem é membro ativo (RLS). A carga das planilhas roda no SQL Editor do Supabase, e cada arquivo pode rodar de novo sem duplicar, com `on conflict (empresa_id, place_id, segmento, local_busca)`. Enquanto só existir a All Med, a carga não precisa dizer a empresa; com mais de uma, cada linha leva o `empresa_id`. A quantidade de avaliações fica vazia nessa carga: na planilha de origem a coluna trazia a nota vezes 10, não a quantidade. Para tirar tudo de uma empresa: `delete from public.maps_lugares where empresa_id = '<id da empresa>';`. Para voltar atrás na tabela, veja o rollback no começo da migration. Para voltar à tela anterior (um cartão por local e segmento), reverta no git o commit do mapa das empresas.

## Clientes ativos

A aba Clientes ativos guarda quem já contrata, para não ser prospectado de novo (tabela `clientes_ativos`, migration `20261111120000_clientes_ativos.sql`). Toda a equipe cadastra e tira; tirar não apaga, preenche `deleted_at`, e o cliente volta a aparecer nas pesquisas.

Quem está na lista:

- some do mapa das empresas do Google Maps (o painel diz quantas ficaram de fora) e das buscas novas pelo PC;
- aparece na Prospecção com a etiqueta "Cliente ativo" no lugar da caixa de marcar, e a ficha não oferece mandar ao kanban. Lá ela não some porque a busca vem paginada do PC: esconder deixaria a contagem e as páginas erradas.

O reconhecimento é pelo nome, porque a lista de clientes não tem CNPJ, telefone nem endereço ([public/clientes.js](public/clientes.js), testado em [test/clientes.test.js](test/clientes.test.js)). Os nomes são comparados sem acento, caixa, pontuação, Ltda, S.A., CNPJ e a unidade depois do traço. A empresa é reconhecida quando tem as mesmas palavras do cliente, quando tem o nome do cliente inteiro, ou quando o cliente tem o nome dela inteiro com pelo menos duas palavras próprias (palavras de ramo, como "Construtora" ou "Transportes", sozinhas não bastam). Na tela, a coluna "Escondidas no mapa" mostra o que foi reconhecido para cada cliente. Quando uma filial aparece com outro nome (por exemplo, a marca seguida do bairro), cadastre o nome curto da marca: cliente de uma palavra só esconde as empresas cujo nome começa por ela.

Além de esconder quem é o cliente, o mapa avisa quem tem nome parecido ("Parece cliente"), sem esconder: a marca do cliente (a primeira palavra dele que não é de ramo nem comum, como "Posto" ou "Hotel", com 5 letras ou mais) aparece no nome da empresa, ou os dois têm duas dessas palavras em comum. Esse aviso pega o que a regra de esconder deixa passar de propósito, como a marca no meio do nome ou uma unidade com outro complemento.

A carga inicial é um arquivo SQL gerado da planilha, rodado no SQL Editor e fora do git (é a lista de clientes); pode rodar de novo sem duplicar, com `on conflict (empresa_id, lower(btrim(nome))) where deleted_at is null do nothing`. Cada empresa tem a sua lista: o mesmo cliente pode estar na da All Med e na da Empresa B. Os testes usam nomes inventados pelo mesmo motivo. Para tirar a tabela: o rollback está no começo da migration.

## Painel gerencial

A aba Painel é a primeira tela de quem entra, e abre para toda a equipe: o relatório que a gerência acompanha, na largura toda da tela, em duas colunas (uma no celular). Os números são calculados no banco pela função `public.painel_gerencial` (migrations `20261112150000_painel_gerencial.sql` e `20261112200000_painel_mais_cortes.sql`, a segunda versão com mais cortes), que devolve só totais num JSON; o navegador não baixa as linhas. A captação é feita por uma pessoa só, então o painel não separa os números por pessoa.

O que aparece, nesta ordem:

- **Os números do período** (7, 30 ou 90 dias, 12 meses ou desde o começo), sem frase em cima: contatos feitos, dias com contato, leads novos, avanços de etapa, ganhos (e perdidos), arquivados, tempo até o primeiro contato (mediana), empresas novas encontradas no Google Maps e leads parados há mais de 7 dias, cada um com a diferença para o período anterior do mesmo tamanho (menos arquivados e parados, que não têm lado bom ou ruim).
- **Ritmo dos contatos:** o primeiro gráfico, logo abaixo dos números, na largura toda: o mapa de contribuições do GitHub, em azul. Cada coluna é uma semana (de domingo a sábado) e cada quadradinho um dia, mais azul quanto mais contatos teve; cobre sempre o último ano, qualquer que seja o período escolhido (em "Desde o começo" com mais de um ano, o período todo), com o total em cima, a legenda "Menos ... Mais" embaixo e a frase com os dias com contato, a média por dia trabalhado e o dia mais forte. O clique num dia abre no meio da tela a lista do que foi feito nele, em ordem de horário: hora, tipo e lead, sem o texto do registro (o Painel abre para todo membro ativo e o texto pode ter dado pessoal). Embaixo dele, lado a lado, os tipos de contato (ligação, WhatsApp...) e a temperatura por etapa. Os dias vêm de `public.contatos_por_dia` e a lista do dia de `public.contatos_do_dia` (migration `20261202120000_calendario_contatos.sql`), com a mesma regra e o mesmo acesso do Painel.
- **Leads em cada etapa** (hoje): quantos estão em Novo, Em contato, Qualificado, Proposta, Negociação, Ganho e Perdido, a parte de cada etapa nos em andamento, a conversão de uma etapa para a seguinte (de todos os leads, desde o começo) e há quanto tempo os de cada etapa estão nela.
- **Funil do período:** dos leads que entraram no período, quantos chegaram pelo menos até cada etapa, a conversão, a taxa de ganho e a tabela por origem (Google Maps, Prospecção por CNPJ, cadastro manual) com contato, qualificados, ganhos e perdidos.
- **Tempo em cada etapa:** quanto tempo o lead fica em cada etapa antes de mudar (mediana das saídas no período) e o ciclo até o ganho (dias desde que o lead entrou e contatos até ser ganho).
- **Atividade:** contatos, leads novos e ganhos por dia, semana ou mês, com a tabela dos mesmos números.
- **Onde rende** (desde o começo): das empresas do Google Maps, quantas viraram lead, tiveram contato, chegaram a Qualificado e foram ganhas, e a matriz segmento por local da busca.
- **Precisa de atenção** (hoje): os leads em andamento por tempo sem contato (até 7, 8 a 14, 15 a 30 e mais de 30 dias) e os 10 parados há mais tempo (o nome abre a ficha).

Regras das contas, testadas em [test/crm-sql.test.js](test/crm-sql.test.js) (períodos, textos, mapas de calor e a montagem do mapa dos contatos em [public/painel.js](public/painel.js), testados em [test/painel.test.js](test/painel.test.js)):

- contato é atendimento registrado na ficha; mudar a etapa no kanban não conta;
- lead arquivado sai dos números de leads; o contato feito nele continua contando;
- as etapas por onde o lead passou vêm do histórico de mudança de etapa, que só o banco grava; quem pulou uma etapa conta nela também;
- o tempo numa etapa vai de quando o lead entrou nela (ou foi criado) até a mudança seguinte;
- ganho e perdido do período são os leads que estão hoje nessa etapa e chegaram a ela dentro do período; avanço é ir para uma etapa mais adiante (ir para Perdido não conta);
- dias, semanas, meses, dias da semana e horas no horário de Brasília; o período anterior tem o mesmo tamanho e vem logo antes; desde o começo não compara;
- tempos são medianas, que não se deixam levar por um lead esquecido por meses;
- na matriz segmento por local, a cor mais escura vem das células com 10 empresas ou mais, para uma célula de 1 empresa não virar a referência.

Quem vê: todo membro ativo da equipe (pedido do Filipe em 12/11/2026: "a tela gerencial literalmente é para todos verem"), sem precisar marcar nada em "Usuários e acessos", onde o Painel nem aparece. Cada empresa tem o seu Painel: a função recebe a empresa (`p_empresa`; sem ela, a de quem está logado), conta só os dados dela e abre para o membro ativo dela e para o administrador. Ela roda como dona das tabelas (security definer) e confere isso dentro dela, porque mostra os números de todos os leads da empresa mesmo para quem não abre o Kanban; `public.minhas_telas()` devolve `painel` para todo membro ativo, e é por ela que o site mostra as abas. Desativado e quem está fora da equipe não veem a aba e, se chamarem a função, recebem null; visitante sem login não chama. Quem abre o Painel sem Kanban e sem Leads vê o nome dos leads parados sem link, porque a ficha não abriria para ele.

## Várias empresas

O sistema atende mais de uma empresa (All Med, Empresa B e as que vierem), independentes entre si. No banco, cada dado tem a sua empresa e a separação fica na RLS (ver "Configurar o Supabase"). Na tela:

- quem é administrador escolhe a empresa depois do login, num botão por empresa, e troca pelo **Trocar** embaixo da marca, no topo; a escolha fica só naquela aba (`sessionStorage`) e some ao sair;
- o membro entra direto na empresa dele, sem escolha;
- toda leitura e gravação do site passa por `public/crm.js` com a empresa escolhida (`usarEmpresa`): o administrador lê todas as empresas pela RLS, e é esse filtro que separa a tela dele. A regra de quem escolhe e quem entra direto está em `empresaInicial`, em [public/campos.js](public/campos.js), testada em [test/campos.test.js](test/campos.test.js).

- o administrador cadastra, edita e exclui empresas na janela **Empresas** (ícone da conta, ou a tela de escolha). O cadastro tem nome fantasia (o único obrigatório), razão social, CNPJ, telefone, e-mail, endereço com cidade e UF, responsável com telefone e e-mail, e observações (migration `20261203120000_empresa_cadastro.sql`). O banco confere cada campo, inclusive os dígitos do CNPJ (`crm.cnpj_valido`, também o formato com letras), e não deixa o mesmo CNPJ em duas empresas ativas. Só o administrador grava e lê o cadastro, pela função `public.empresas_cadastro()`; o membro lê só o id, o nome e as datas da empresa dele (grants por coluna), e os dados do responsável estão marcados como dado pessoal;
- excluir só vale para a empresa aberta agora, nunca para a única ativa, e passa por uma confirmação no meio da tela (`confirmar` em `public/ui.js`, com a lista do que acontece e o nome digitado): quantos leads ela tem, quantas pessoas perdem o acesso e que nada é apagado. Excluir preenche `deleted_at`; quem é dela perde os dados e as telas na hora (`crm.pode` e `crm.membro_ativo` olham a empresa), e o site mostra só o aviso. As regras da tela estão em `exclusaoEmpresa`, `quemPerdeAcesso` e `avisoExclusaoEmpresa`, em [public/campos.js](public/campos.js);
- **Usuários e acessos** mostra a equipe da empresa escolhida e os administradores; o membro cadastrado entra nela, e a função `usuarios` confere se a empresa existe e não foi excluída ([test/usuarios.test.js](test/usuarios.test.js)). Administrador entra em todas as empresas; não existe administrador de uma empresa só.

Ainda não são por empresa as buscas do Google pelo PC (etapa 4): a busca é guardada na empresa de quem estiver com o site aberto quando ela termina. Detalhes e o passo a passo em [INSTALAR.md](INSTALAR.md), "Várias empresas".

## Segurança

- Tela local: presa em `127.0.0.1`, checagem do cabeçalho Host (contra DNS rebinding), POST só com `application/json`, CSP restrita, DOM montado sem `innerHTML`, sem stack trace nas respostas.
- CRM online: autorização toda no banco (RLS e permissão por coluna); o navegador só tem a chave pública. Esconder a aba de quem não tem a tela é só conforto: quem barra é a RLS.
- API do PC (Prospecção e buscas do Google, também pelo túnel): com o CRM online ligado, toda chamada confere o login e a tela no próprio CRM (`public.minhas_telas`): a base de CNPJ pede a tela Prospecção e as buscas pedem Google Maps. Sem essa conferência, quem perdeu a tela continuaria abrindo a base de CNPJ e disparando buscas no Google pelo túnel, porque o PC não passa pela RLS. A resposta fica guardada por 1 minuto.
- **Sessão de login**: fica no `sessionStorage` (some ao fechar a aba), não em cookie HttpOnly. Num site estático o cookie HttpOnly exige uma função no servidor intermediando o login. O risco que sobra é XSS, contido pela CSP (só o próprio site e o supabase-js em versão fixa no jsDelivr). Se quiser o cookie HttpOnly, dá para colocar essa função no Netlify ou no Cloudflare Pages.
- Tentativas de login: o Supabase Auth já limita por IP. Dá para ligar CAPTCHA no painel se o site ficar público.

## Uso responsável

Os termos do Google Maps proíbem raspagem automatizada; o risco prático é bloqueio de IP, e o jurídico é seu. Na base da Receita, nome de sócio, telefone e e-mail de empresário individual são dado pessoal pela LGPD: para prospecção a base legal costuma ser o legítimo interesse, o que exige oferecer descadastro e não usar a lista para outra finalidade. A função de detalhe não devolve o CPF, mesmo mascarado.

## Estrutura

| Caminho | Papel |
|---|---|
| `supabase/migrations/` | CRM online: tabelas, RLS, permissões, histórico automático |
| `db-local/migrations/` | Base de CNPJ no PC: esquema, montagem mensal, funções de busca |
| `importador/` | Download, descompactação e carga mensal dos arquivos da Receita |
| `src/` | Servidor local: tela, ponte para a base de CNPJ (`/api/rpc/<função>`), buscas do Maps, `config.js` |
| `public/` | Front em JS puro, usado no PC e na web (`crm.js` fala com o Supabase, `prospeccao.js` com a base local, `mapa.js` é o mapa das empresas do Google Maps, `buscas-mapa.js` leva as buscas do PC para esse mapa, `tela-clientes.js` a aba Clientes ativos, `clientes.js` o reconhecimento do cliente pelo nome, `tela-painel.js` a aba Painel e `painel.js` os períodos e textos dela) |
| `scripts/gerar-config.js` | Build do site: `config.js` e `_headers` |
| `test/` | Testes (`node:test`; PGlite roda as duas migrations de verdade), scraper falso e dados fictícios |

```bash
npm test
```
