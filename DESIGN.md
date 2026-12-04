---
name: Leads Maps
description: CRM de leads de uma pessoa só, com prospecção por CNPJ e Google Maps
colors:
  bege-fundo: "#ece8e5"
  branco-cartao: "#ffffff"
  bege-fundo-2: "#e3ded9"
  bege-topo: "#f6f3f1"
  marinho-texto: "#0b1238"
  ardosia-apoio: "#545b78"
  borda-areia: "#d8d1cb"
  borda-areia-forte: "#c4bcb5"
  petroleo-destaque: "#4e90a7"
  petroleo-suave: "#dbeaf0"
  petroleo-acao: "#2f6b80"
  vermelho-perigo: "#b3261e"
  etapa-novo: "#5b6478"
  etapa-qualificado: "#4b4f9e"
  etapa-proposta: "#9a6a12"
  etapa-negociacao: "#b4541f"
  etapa-ganho: "#2e7d5b"
  segmento-laranja: "#c2571a"
  segmento-azul: "#2a6fb0"
  segmento-rosa: "#a8508c"
  segmento-roxo: "#6b3f8f"
  segmento-turquesa: "#12808f"
  segmento-ardosia: "#3d4663"
typography:
  marca:
    fontFamily: "Montserrat, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  titulo:
    fontFamily: "Montserrat, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  corpo:
    fontFamily: "Montserrat, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  tabela:
    fontFamily: "Montserrat, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  rotulo-coluna:
    fontFamily: "Montserrat, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.06em"
rounded:
  pequeno: "8px"
  cartao: "12px"
  pilula: "99px"
spacing:
  gutter: "28px"
  cartao: "16px"
  linha-tabela: "12px 16px"
components:
  botao-primario:
    backgroundColor: "{colors.petroleo-acao}"
    textColor: "{colors.branco-cartao}"
    rounded: "{rounded.pequeno}"
    padding: "8px 16px"
  botao-primario-hover:
    backgroundColor: "{colors.marinho-texto}"
  botao:
    backgroundColor: "{colors.branco-cartao}"
    textColor: "{colors.marinho-texto}"
    rounded: "{rounded.pequeno}"
    padding: "8px 16px"
  grupo-filtro-aberto:
    backgroundColor: "{colors.petroleo-suave}"
    textColor: "{colors.marinho-texto}"
    rounded: "{rounded.pequeno}"
  etiqueta-filtro:
    backgroundColor: "{colors.petroleo-suave}"
    textColor: "{colors.marinho-texto}"
    rounded: "{rounded.pilula}"
  botao-segmento:
    backgroundColor: "{colors.branco-cartao}"
    textColor: "{colors.marinho-texto}"
    rounded: "{rounded.pilula}"
    padding: "3px 10px 3px 9px"
  botao-segmento-ligado:
    backgroundColor: "{colors.petroleo-suave}"
    textColor: "{colors.marinho-texto}"
    rounded: "{rounded.pilula}"
  barra-lote:
    backgroundColor: "{colors.marinho-texto}"
    textColor: "{colors.branco-cartao}"
    rounded: "{rounded.cartao}"
    padding: "10px 10px 10px 20px"
  cartao:
    backgroundColor: "{colors.branco-cartao}"
    rounded: "{rounded.cartao}"
---

# Design System: Leads Maps

## Overview

**Creative North Star: "A mesa de trabalho de quem prospecta sozinho"**

Um sistema de trabalho, não uma vitrine. Cada tela serve para achar empresas, escolher várias de uma vez e agir, sem janela por cima da lista. O mundo visual vem de clínica de saúde ocupacional: bege claro de fundo, azul-marinho no texto e azul-petróleo como única cor de ação, sempre em tema claro.

A densidade é de planilha arrumada: tabelas de 14px, cartões brancos com sombra fina sobre o bege, e cor reservada para estado (etapa do lead, situação da empresa, tipo de telefone). O movimento só aparece quando algo muda de estado.

**Key Characteristics:**
- Tema claro fixo, sem modo escuro.
- Uma cor de ação (petróleo); o resto da cor diz estado.
- Ações em lote numa barra escura fixa embaixo.
- No Google Maps o mapa é a tela: um mapa só com todas as empresas, e a lista ao lado mostra o que está na área dele.
- A palavra Supabase não aparece em lugar nenhum da interface.

## Colors

Bege quente de fundo, cartões brancos, texto azul-marinho e um petróleo para ação e foco. Todas as combinações de texto passam no contraste AA (4,5:1).

### Primary
- **Petróleo de ação** (#2f6b80): botão principal, link, pino marcado no mapa das buscas do PC, seta da coluna ordenada.
- **Petróleo de destaque** (#4e90a7): borda do topo, sublinhado da aba atual, borda do grupo de filtro aberto. Não é usado em texto pequeno.
- **Petróleo suave** (#dbeaf0): fundo do grupo de filtro aberto, das etiquetas de filtro e da aba atual.

### Neutral
- **Bege de fundo** (#ece8e5): fundo da página.
- **Branco de cartão** (#ffffff): cartões, tabelas, painéis, ficha.
- **Bege do topo** (#f6f3f1): topo fixo, cabeçalho de tabela, rodapé de cartão.
- **Marinho** (#0b1238): texto, e fundo da barra de lote e do aviso flutuante.
- **Ardósia** (#545b78): texto de apoio, rótulos de coluna.
- **Areia** (#d8d1cb / #c4bcb5): bordas e divisórias.

### Cores de estado
- **Etapas do lead**: novo #5b6478, contato #2f6b80, qualificado #4b4f9e, proposta #9a6a12, negociação #b4541f, ganho #2e7d5b, perdido #b3261e. A pílula usa a cor no texto e a mesma cor a 13% no fundo.
- **Já no kanban**: ganho #2e7d5b, no texto "No kanban" e no pino do mapa (pino cheio nas buscas do PC; aro verde com miolo branco no mapa das empresas). O mesmo verde marca "Cliente ativo" na Prospecção.
- **Marcada no mapa das empresas**: anel marinho #0b1238 em volta do pino ou do círculo do grupo.

### Cores de segmento (mapa das empresas)
No mapa das empresas a cor do pino diz o segmento, na ordem alfabética dos segmentos: laranja #c2571a, azul #2a6fb0, rosa #a8508c, roxo #6b3f8f, turquesa #12808f e, se houver mais segmentos, ocre #9a6a12 e ardósia #3d4663. A mesma cor aparece na bolinha do botão do segmento, da linha da lista e da ficha, que servem de legenda. O verde fica de fora da lista porque no mapa já quer dizer "no kanban", e a ardósia fica por último porque, na borda de um círculo, se parece com o anel marinho de "marcada".

### Cores de dado (Painel)
Cada gráfico do Painel tem uma série só, então não tem legenda: o título diz o que está desenhado. A barra de dado é petróleo de destaque #4e90a7 (3,6:1 sobre o branco) e a coluna apontada ou com foco fica petróleo de ação #2f6b80. Nos medidores, o trilho é o petróleo suave #dbeaf0. No funil, que é uma sequência, todas as etapas têm o mesmo tom e só a barra de Ganho fica verde #2e7d5b: as cores das etapas do kanban, lado a lado, ficam parecidas demais para servir de barra (o validador da skill dataviz reprovou: vizinhas com ΔE 5, abaixo do piso de 15). Os mapas de calor (mapa dos contatos, temperatura por etapa, segmento por local) usam cinco tons de petróleo, do mais claro ao mais escuro: #8cbacb, #6aa3b8, #4e90a7, #38788e, #255a6c (validados como escala ordinal; o mais claro tem 2,1:1 sobre o branco). Número dentro da célula: marinho nos três claros e branco nos dois escuros, todos acima de 4,5:1; célula vazia em areia. A comparação com o período anterior usa o verde de ganho com a seta para cima e o vermelho de perigo com a seta para baixo, sempre com o texto ("12 a mais"); igual fica em ardósia.

### Named Rules
**A regra da cor que diz estado.** Fora o petróleo de ação, toda cor na tela significa um estado (etapa, situação, tipo de telefone, já enviado), no mapa das empresas o segmento, e no Painel o dado de uma série só. Cor decorativa não entra.

## Typography

**Fonte única:** Montserrat (com system-ui de reserva), pesos 400, 500, 600 e 700.

**Character:** geométrica e limpa; a hierarquia vem de peso e tamanho, nunca de outra família.

### Hierarchy
- **Marca** (700, 21px, -0.02em): "Leads Maps" no topo, com "Maps" em petróleo de destaque e peso 500.
- **Título** (600, 21px, 1.25): nome do lead ou da empresa na ficha.
- **Corpo** (400, 15px, 1.5): texto geral.
- **Tabela** (400, 14px): linhas de lista; nome da empresa em 600.
- **Rótulo de coluna** (600, 11px, 0.06em, maiúsculas): cabeçalho das tabelas e títulos de seção da ficha.

## Layout

Página com margem de 28px (16px no celular), topo fixo com a marca, as abas e a conta. Listas ocupam a largura toda; quando há algo para ler ao lado (ficha do lead, mapa da busca) a tela vira duas colunas: lista flexível e painel fixo de 470px (ficha) ou 440px (mapa). Na Prospecção, os filtros ficam num menu de 300px à esquerda da lista. No Google Maps a tela é o mapa: ele ocupa a altura que sobra abaixo do topo, sem rolar a página, com um painel de 360 a 460px à esquerda (busca, segmentos, filtros e lista, que rola por dentro).

Abaixo de 1280px as abas descem para uma segunda linha do topo (numa linha só, marca, seis abas e os três botões não cabem) e o mapa das empresas encolhe o mesmo tanto; abaixo de 1100px a ficha do lead abre na gaveta e o e-mail da conta sai do topo; abaixo de 900px o mapa das buscas do PC desce para baixo da lista e o mapa das empresas sobe para cima do painel (e quem rola passa a ser a página); abaixo de 720px tudo vira uma coluna, botões e campos ganham 44px de altura e os segmentos ficam numa linha que rola para o lado. Tabelas largas rolam para o lado dentro do próprio cartão, nunca a página.

## Elevation & Depth

Profundidade por sombra em camadas, sempre suave e azulada (rgb 11 18 56), sem borda nos cartões.

### Shadow Vocabulary
- **Fina** (`0 0 0 1px rgb(11 18 56 / .06), 0 1px 2px -1px rgb(11 18 56 / .08), 0 2px 4px rgb(11 18 56 / .04)`): cartões, tabelas, menu de filtros, ficha ao lado.
- **Média** (`0 6px 18px rgb(11 18 56 / .1)`): lista de sugestões dos campos de busca.
- **Alta** (`0 18px 48px rgb(11 18 56 / .18)`): o que flutua por cima (barra de lote, gaveta, aviso).

## Shapes

Cantos de 12px em cartões e painéis, 8px em botões e campos, pílula (99px) em etiquetas de filtro, pílulas de etapa e pinos do mapa. Sem bordas grossas nem cantos retos.

## Components

### Botões
- **Forma:** 8px, altura mínima 38px (44px no celular), aperta para 0,97 ao clicar.
- **Primário:** fundo petróleo #2f6b80, texto branco 600; no hover fica marinho.
- **Padrão:** fundo branco, borda areia forte; no hover fundo bege e borda petróleo.
- **Em andamento:** desabilitado com ícone girando e o texto da ação ("Mandando…").

### Menu de filtros (Prospecção)
- Menu lateral de 300px à esquerda, fixo ao rolar a página e com rolagem própria. Cada grupo é uma seção que abre e fecha, com a contagem dos filtros ligados e a seta; Localização e Ramo começam abertos, e vários podem ficar abertos juntos.
- O Buscar fica preso no pé do menu, com o aviso de erro logo acima dele.
- Na coluna da lista, o total da busca e uma etiqueta por filtro ligado; o x tira o filtro e refaz a busca na hora.
- Abaixo de 900px o menu sobe para cima da lista, sem ficar fixo.

### Mapa das empresas (Google Maps)
- **Painel:** busca por nome, categoria ou endereço; um botão em pílula por segmento, com a bolinha da cor e a contagem (ligado fica petróleo suave); três botões de filtro (Região, Categoria, Mais filtros) que abrem um painel por cima da lista, um por vez, e fecham com Esc ou clique fora; etiquetas com x para o que está ligado e "Limpar filtros".
- **Lista:** total do filtro ou "N de M empresas nesta área do mapa" com "Ver todas"; "Marcar todas" e a ordem (por nome ou maior nota). Cada linha tem a caixa de marcar, o nome com a bolinha do segmento, a nota e, embaixo, categoria e telefone. As linhas entram de 60 em 60 ao rolar.
- **Mapa:** pino redondo de 16px na cor do segmento; pinos próximos viram um círculo branco com a contagem e a borda na cor do segmento (cinza quando mistura segmentos, verde quando todas já estão no kanban); clicar no círculo aproxima. A linha apontada na lista ganha um anel marinho no mapa.
- **Ficha:** abre no mapa, no lugar da empresa, ao clicar na linha ou no pino: nome, segmento e categoria, nota, endereço, telefone com o tipo deduzido, WhatsApp, Site, Google Maps e o botão Marcar para o kanban. Com o clique, o anel chega fechando sobre o lugar em 220ms; pelo teclado não anima, o foco entra na ficha e o Esc o devolve à linha.
- **Envio:** a barra de lote fica no pé do mapa (presa embaixo da janela no celular). Acima de 50 empresas o botão vira "Confirmar: mandar N para o kanban" e só manda no segundo clique.
- **Nova busca pelo PC:** botão branco no topo, à esquerda de Novo lead, só onde há o PC e com login; de qualquer aba, abre a aba Google Maps com a janela da nova busca por cima do mapa. No celular fica só o ícone de busca.
- **Faixa das buscas:** entre os filtros e o resumo do painel. Cada busca rodando no PC é uma linha bege com a barra de andamento; a que entrou no mapa é uma linha verde suave com o que entrou, o que ficou de fora, "Ver no mapa" e o x para fechar; a que parou com erro é vermelha suave, com "Tirar". Cada linha entra surgindo (220ms) só quando muda; a conferência a cada 5s não refaz nada que não mudou. Embaixo, o botão "Buscas feitas".
- **Buscas feitas:** popup largo com a tabela Busca (segmento e, embaixo, o local), Empresas (e quantas no kanban), Guardada em e os botões Ver no mapa e Excluir. Excluir pede um segundo clique ("Confirmar" em vermelho) e o foco segue para a próxima busca. No celular cada busca vira um bloco, com os dois botões lado a lado embaixo.
- **Parece cliente:** etiqueta âmbar (a cor de "Aguardando", porque é um aviso inferido, não um fato) na segunda linha da empresa; na ficha, uma caixa âmbar com o nome do cliente e "Confira antes de mandar ao kanban". O painel diz quantas são.

### Nova busca (janela "Nova busca pelo PC")
- Popup largo com o título, a explicação de que as empresas entram no mapa sozinhas e o formulário sem cartão em volta: Ramo (vários separados por vírgula), Cidade, Bairro opcional e o botão Iniciar busca, na mesma linha. Cada ramo vira uma busca "ramo em bairro, cidade" para o scraper, e no mapa um segmento.
- Sem o CRM online (só o PC), o mesmo formulário fica no alto da aba, acima dos cartões das buscas.

### Clientes ativos
- Cartão branco com o cadastro numa linha (campo "Cadastrar cliente" e botão primário) e a explicação de como o cliente é reconhecido; embaixo, o total e a busca na lista, e a tabela com Cliente, Escondidas no mapa (o que a regra reconheceu, ou "Nenhuma" em cinza) e o botão Tirar.
- Tirar pede um segundo clique: o botão vira "Confirmar" em vermelho e volta ao normal quando perde o foco.
- Nas pesquisas, o cliente reconhecido some do mapa e das buscas do PC; na Prospecção leva a etiqueta "Cliente ativo" em verde (o mesmo de "No kanban": já é ganho) no lugar da caixa de marcar.
- Largura máxima de 1100px, alinhada à esquerda.

### Kanban
- Uma coluna por etapa, com a contagem no topo; o cartão tem o nome, a categoria, a etiqueta de temperatura, a nota e o último contato. Arrastar muda a etapa; pelo teclado, Enter abre a ficha e as setas para os lados movem o lead de coluna.
- **Filtro de temperatura** (pedido do Filipe em 02/12/2026): acima das colunas, o rótulo "Temperatura" e três botões em pílula, Quentes, Mornos e Frios, com a bolinha na cor da etiqueta do cartão. São os mesmos botões dos segmentos do Google Maps: ligado fica petróleo suave, com aria-pressed. Um ligado por vez; clicar de novo no ligado mostra todos. O filtro vale até recarregar a página.
- O filtro vai na consulta ao CRM online, não só nos 1000 leads já carregados, e as contagens das colunas contam só a temperatura escolhida. A linha cinza acima das colunas diz quantos ele mostra e como voltar ("Mostrando 12 leads quentes. Clique de novo em Quentes para ver todos."). Sem lead da temperatura, o bloco de estado "Nenhum lead quente no kanban" diz para marcar a temperatura na ficha ou clicar de novo no botão, e as colunas vazias continuam embaixo.
- Trocar de filtro depressa não deixa a resposta antiga desenhar a temperatura errada. No celular os botões têm 44px de altura e cabem numa linha.

### Painel
- Primeira aba de quem entra, para todo membro ativo (o Painel não está na lista de acessos). Usa a largura toda da tela numa grade de duas colunas (uma abaixo de 1.100px): quadros largos (os números do período, leads em cada etapa, atividade, onde rende, precisa de atenção) ocupam as duas, e os outros vão em pares. O primeiro gráfico é o mapa dos contatos, logo abaixo dos números, na largura toda e com os contatos por hora do dia ao lado, com tipos de contato e temperatura lado a lado embaixo dele (quando o mapa só mostra o aviso de erro ou de nenhum contato, ele fica na meia largura e os dois empilham ao lado); depois funil ao lado de tempo em cada etapa. Nenhum cartão dentro de outro; as tabelas de dentro levam só o contorno de areia.
- **Período:** uma linha acima de tudo, com cinco botões num grupo branco (7 dias, 30 dias, 90 dias, 12 meses, Desde o começo); o escolhido fica petróleo suave, com aria-pressed, e o navegador lembra a escolha. À direita, "Atualizado às 14:38". O período vale para os números do topo, o funil, o tempo em cada etapa e a atividade; o mapa dos contatos mostra sempre o último ano (só "Desde o começo" com mais de um ano o estende), e Leads em cada etapa, Onde rende e Precisa de atenção são de hoje ou desde o começo; cada um diz isso na nota cinza.
- **Os números do período:** só os números, sem frase em cima (a frase repetia os números e saiu a pedido do Filipe); o título do quadro existe só para o leitor de tela. A primeira linha, quando há comparação, é "Setas: comparação com os 30 dias anteriores."; embaixo, nove números em grade que se ajusta à largura: rótulo de 13px, valor de 26px em 600 sem algarismos tabulares, e a diferença curta embaixo (Arquivados e Parados há mais de 7 dias não levam seta: não têm lado bom ou ruim).
- **Leads em cada etapa:** uma coluna por etapa, separadas por um fio de areia (duas por linha no celular): a pílula da etapa, o número de hoje em 30px, um trilho de 6px com a parte da maior etapa (Ganho em verde, Perdido em vermelho, o resto em petróleo de destaque), a parte nos em andamento, a conversão da etapa anterior e há quanto tempo os leads estão nela.
- **Gráfico de colunas:** uma coluna por dia (até 31 dias), semana (até uns 6 meses) ou mês; barra de no máximo 24px com a ponta de 4px arredondada, 2px de vão entre colunas e uma linha de base de areia forte. A coluna inteira é o alvo do ponteiro e ganha um fundo de petróleo a 9%. O valor aparece na linha do título ("4 em 01/11"), no lugar do total; sem o ponteiro, o título mostra o total e o dia mais alto. O gráfico é uma parada de Tab só, e as setas, Home e End andam entre as colunas. Três gráficos lado a lado (contatos, leads novos, ganhos), um embaixo do outro abaixo de 900px. Embaixo, "Ver os números em tabela" abre a mesma série numa tabela.
- **Mapa dos contatos (ritmo):** o mapa de contribuições do GitHub, com o azul do projeto no lugar do verde (pedido do Filipe em 03/12/2026, no lugar das folhas por mês). Uma grade só: cada coluna é uma semana e cada linha um dia, de domingo (em cima) a sábado; à esquerda, só Seg, Qua e Sex; em cima, o mês abreviado (jan, fev...) na coluna da semana em que ele começa, menos na última coluna, onde não cabe. Cobre sempre o último ano, qualquer que seja o período escolhido: 53 semanas terminando hoje, e os dias depois de hoje não aparecem; em "Desde o começo" com mais de um ano, cobre o período todo. Quadradinhos de 11px, 3px de vão e cantos de 2px, sem número dentro; vazio em areia, o resto nos cinco tons de petróleo (ver Cores de dado). Em cima, à esquerda, o total em 16px ("1.123 contatos no último ano"); a grade e o rodapé ficam num contorno de areia do tamanho da grade, com cantos de 6px; no rodapé, à esquerda, a linha de leitura e, à direita, a legenda "Menos", o vazio e os cinco tons, "Mais". Embaixo do contorno, a frase com os dias com contato, a média por dia trabalhado e o dia mais forte com a data, e "Ver os números em tabela", com os dias com contato; o dia na tabela também abre a janela do dia, um alvo maior que o quadradinho. O quadro ocupa a largura toda do Painel; numa tela mais estreita que a grade (celular, ou "Desde o começo" longo), a grade rola para o lado dentro do contorno, nunca a página, e abre mostrando as semanas mais recentes. Cada dia é um botão com a data inteira e quantos contatos teve no aria-label; o ponteiro contorna o quadradinho em marinho, e o ponteiro ou o foco escreve na linha de leitura "4 contatos em quarta-feira, 2 de dezembro de 2026" (ou "Nenhum contato em ..."); sem eles, a linha diz "Clique num dia para ver o que foi feito.". A grade é uma parada de Tab só (hoje, ou o último dia aberto): para cima e para baixo anda um dia, para os lados uma semana, e Home e End vão ao primeiro e ao último dia.
- **Contatos por hora do dia:** no mesmo quadro do mapa, ao lado dele, para não sobrar branco na tela larga (pedido do Filipe em 03/12/2026); quando os dois não cabem lado a lado (abaixo de uns 1.260px de tela, ou "Desde o começo" longo), desce para baixo do mapa. Segue o período escolhido em cima, ao contrário do mapa, e a nota do quadro diz isso. Em cima, em 16px, o total ("71 contatos nos últimos 30 dias, por hora do dia"); embaixo, um contorno de areia da mesma altura do contorno do mapa, com 24 colunas, de 0h a 23h, no desenho do gráfico de colunas da Atividade, rótulo a cada 6 horas e a linha de leitura no pé. A barra é petróleo de destaque #4e90a7; a hora mais forte (no empate, a primeira) fica no petróleo mais escuro #255a6c, com o número em cima, e é a parada de Tab do gráfico. Embaixo do contorno, a frase com a hora mais forte, quantos contatos e a parte do período, e "Ver os números em tabela" com as 24 horas. Sem contato no período, o estado vazio no lugar do gráfico.
- **Janela do dia:** o clique (ou Enter) num dia abre uma janela no meio da tela, com a data por extenso no título, "4 contatos, no horário de Brasília" embaixo e o x à direita; o foco começa no x. O corpo é a tabela do dia em ordem de horário (Hora, Tipo, Lead), sem o texto do registro, e rola por dentro quando passa da altura da tela. Enquanto a lista chega, esqueleto; dia sem contato diz "Nenhum contato neste dia" sem ir ao banco; erro no bloco de estado com "Tentar de novo". Fecha com o x, Esc ou clique fora, e o foco volta ao dia.
- **Matrizes** (temperatura por etapa, segmento por local da busca): tabela de verdade, com o número em cada célula e o fundo no tom da escala; zero vira "–" em cinza; a coluna Total em bege do topo. Temperatura tem as etapas nas linhas, para caber na meia largura.
- **Medidores** (tipos de contato, tempo em cada etapa): nome, trilho de 8px e o número numa coluna de largura fixa, para os trilhos terem o mesmo tamanho em todas as linhas; no celular a barra desce para baixo do nome.
- **Funil:** barra de 20px que nasce da esquerda, com o número e a conversão da etapa anterior ao lado ("21 · 58% de Novo"); embaixo, a taxa de ganho, perdidos e em aberto, e a tabela por origem (a porcentagem desce para baixo do número). O caminho do Google Maps até o ganho (Encontradas, Viraram lead, Tiveram contato, Qualificado ou mais, Ganhas) usa o mesmo desenho.
- **Precisa de atenção:** as quatro faixas de tempo sem contato em números e a tabela dos 10 parados há mais tempo (o nome abre a ficha do lead na gaveta).
- **Estados:** esqueleto com o desenho da grade na primeira carga; ao trocar o período, o painel anterior fica a 55% até o novo chegar, sem pular a tela; erro e "sem acesso" no bloco de estado com "Tentar de novo"; sem dado, cada quadro diz o que falta em vez de mostrar zero desenhado; com a função antiga no banco, um aviso no topo e só os quadros que ela alimenta. O único movimento é a chegada dos números da primeira vez (aparecer, 220ms) e a janela do dia, que entra e sai como as outras janelas; o mapa dos contatos que não carregou avisa com "Tentar de novo" e o resto do Painel abre normal.

### Barra de lote
- Barra marinho fixa no centro de baixo, com a contagem, "Limpar" e o botão branco "Mandar N para o kanban". Aparece com a primeira empresa marcada, entra subindo 12px em 220ms. Enquanto está na tela o aviso flutuante sobe para não ficar por baixo.

### Tabelas
- Cabeçalho bege do topo com rótulo de coluna; linha marcada com petróleo a 10%; "No kanban" em verde no lugar da caixa de marcar.
- Leads: o título da coluna ordena; a coluna ordenada mostra a seta em petróleo e aria-sort.

### Conta e usuários
- Ícone de usuário redondo no canto direito do topo. Abre um menu (popover nativo, fecha com Esc e clique fora) com nome e e-mail, Empresas e Usuários e acessos (só admin), Trocar senha e Sair.
- Usuários e acessos é um popup largo (1120px): formulário de uma linha (Nome, E-mail, Papel, Cadastrar) e a lista com Pessoa (nome e, embaixo, o e-mail), Papel, a situação em pílula (Ativo verde, Aguardando primeiro acesso âmbar, Desativado vermelho), uma coluna por tela com a caixa de marcar no meio e o botão Desativar ou Reativar.
- As colunas de tela são as abas do topo, com o mesmo nome; aba nova entra sozinha, menos o Painel, que abre para todos (a nota do formulário diz isso). Na linha do administrador, as caixas dão lugar a "Abre todas as empresas e todas as telas". A lista é da empresa em que a pessoa está (a nota do formulário diz o nome dela), mais os administradores. Marcar grava na hora, com o aviso "Bruno agora abre Leads"; se o banco recusar, a caixa volta e o aviso diz o erro. Pelo teclado, o foco fica na caixa.
- A aba e o botão (Novo lead, Nova busca pelo PC) de tela não liberada somem do topo. Sem nenhuma tela, fica só o aviso para pedir acesso ao administrador.
- Janela Empresas (só admin), um pouco mais larga que o popup comum (640px): em cima a nota e o botão Nova empresa; embaixo um cartão branco por empresa ativa, em ordem de nome, com o nome em 600 (e a pílula "Aberta agora" na empresa em que o administrador está), a razão social e o CNPJ formatado numa linha, a cidade/UF e o responsável na outra (ou "Só o nome cadastrado"), e o botão Editar à direita. Nova empresa e Editar trocam o conteúdo da janela pelo cadastro: blocos Empresa, Contato, Endereço e Responsável com o título em 15px marinho, dois campos por linha (um no celular), Observações em texto livre, e Voltar e Criar empresa ou Salvar no pé. Só o nome é obrigatório; o CNPJ errado é avisado no próprio campo antes de enviar. Ao voltar, o foco fica no Editar da empresa de onde veio.
- Excluir empresa (pedido do Filipe em 17/11/2026) fica no fim da edição, abaixo de uma linha: título "Excluir empresa" em vermelho, a explicação e o botão "Excluir <nome>…" só na empresa aberta e se ela não for a única ativa; nas outras, a frase de como chegar lá. A confirmação no meio da tela lista o que acontece (quantos leads, quantas pessoas perdem o acesso, nada é apagado) e o botão vermelho só liga com o nome da empresa digitado igual; o foco começa no campo e o Enter confirma. Ao excluir, a página volta para a escolha de empresas. No celular, o botão Editar desce para baixo do nome. Ao fechar a janela depois de mudar alguma coisa, a página carrega de novo.
- Login com dois cartões que se alternam: Entrar e Primeiro acesso (o e-mail digitado passa de um para o outro).
- Escolha da empresa (só o administrador, depois do login): o mesmo cartão do login, com a pergunta "Em qual empresa você vai trabalhar?" e um botão largo por empresa (48px de altura, nome à esquerda e a seta à direita), em ordem de nome; o foco começa no primeiro. Embaixo dos botões, o link "Cadastrar e editar empresas" abre a janela Empresas. O topo fica só com a marca e o ícone da conta.
- Empresa no topo: o nome dela numa segunda linha embaixo de Leads Maps (12px, marinho, semibold), com "Trocar" ao lado só para o administrador. As duas linhas cabem na altura dos botões do topo, então o topo não cresce no computador; nome longo sai com reticências. O título da aba do navegador começa pelo nome da empresa.

### Ficha ao lado (Leads)
- Painel branco fixo de 470px que entra deslizando, rola por dentro e fecha no x ou com Esc. É o mesmo conteúdo da gaveta do kanban.
- **Excluir registro do histórico:** só para o administrador, um botão pequeno "Excluir" ao lado da data de cada registro manual (a mudança de status não tem). O clique abre a confirmação no meio da tela (abaixo), com o tipo, a data e o texto do registro. "Excluir registro" exclui, avisa "Registro excluído do histórico." e devolve o foco ao título do histórico; Cancelar, Esc ou clique fora não mudam nada e devolvem o foco ao botão.

### Confirmação no meio da tela
- Popup de 460px, centralizado, por cima de tudo (inclusive da gaveta do lead), para o que não volta pela tela. Ícone de alerta em círculo vermelho suave, título em pergunta, uma frase do que acontece e, quando há, o texto do item numa caixa bege com borda à esquerda.
- Dois botões à direita: Cancelar (branco, com o foco ao abrir, o caminho seguro) e a ação em vermelho cheio com letra branca. No celular os dois dividem a largura, com 44px de altura. Esc e clique fora cancelam.
- Hoje é usada só na exclusão de registro do histórico (`confirmar`, em `public/ui.js`).

### Cartão de busca do PC (Google Maps, só sem o CRM online)
- Título com seta, nome, status e resumo; a busca rodando mostra uma barra de andamento que só indica atividade (o scraper não informa porcentagem).
- Aberto, mostra a lista com número e o mapa com pinos do mesmo número: branco não marcado, petróleo marcado, verde já no kanban. Clicar no pino marca a empresa. O mapa é em tons de cinza (OpenStreetMap com filtro) para os pinos aparecerem.

## Do's and Don'ts

### Do:
- **Do** usar o petróleo #2f6b80 só para ação, foco e o que está marcado.
- **Do** mandar várias de uma vez pela barra de lote em toda lista de empresas.
- **Do** manter o kanban como está; telas novas não mexem nele (a única mudança pedida foi o filtro de temperatura, em 02/12/2026).
- **Do** animar só mudança de estado, de 140 a 220ms com ease-out, e nada quando a ação vem do teclado.

### Don't:
- **Don't** escrever "Supabase" em nenhum texto da interface; use "CRM online".
- **Don't** abrir janela por cima da lista para ver um item quando há espaço para o painel ao lado.
- **Don't** usar modo escuro nem trocar a Montserrat por outra família.
- **Don't** inventar número de andamento, total ou métrica que o sistema não tem.
