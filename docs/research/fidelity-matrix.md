# Matriz de fidelidade — Morumbi (venue pack 0.8.0)

Data: 2026-12-24 (pack 0.8.0). Este documento diz o quanto cada parte do modelo corresponde ao estádio real e de onde veio. A fonte de verdade é o venue pack: [venues/morumbi/curated.json](../../venues/morumbi/curated.json), que gera o [venue.json](../../venues/morumbi/venue.json). Este documento resume o pack e não o substitui.

## Classes de confiança

| Classe | Significado | Exemplo |
|---|---|---|
| VERIFIED | Medido ou conferido por nós contra uma referência autorizada, com erro conhecido. | — (nenhum item ainda) |
| DOCUMENTED | Afirmado por fonte identificada (oficial ou não). Não foi medido por nós. | Capacidades do alvará; telões de 20,16 × 7,68 m |
| RECONSTRUCTED | Derivado de dados geométricos abertos por método reprodutível, com erro de ajuste. | Contornos OSM ajustados por série de Fourier; perfis medidos na nuvem LiDAR |
| ESTIMATED | Hipótese explícita ou leitura visual de fotos. Plausível, porém não validada. | Perfil do anel intermediário (escondido sob o superior) |
| SYNTHETIC | Dado fictício de teste. Proibido em venue real (o validador bloqueia). | venue `synthetic-oval` |
| UNKNOWN | Não sabemos. O produto mostra "sem dado" e não inventa valor. | Assentos numerados, rotas internas |

Classe não é porcentagem. "ESTIMATED ±8 m" quer dizer que o desvio de cerca de 8 m é plausível; não é um intervalo estatístico calibrado.

## Estrutura e geometria

| Elemento | Existência | Geometria | Fonte principal | Incerteza / observação |
|---|---|---|---|---|
| Gramado: centro, eixo e orientação | DOCUMENTED | RECONSTRUCTED | OSM way 457901486 | ±1,5 m. Medido 105,55 × 67,47 m; oficial 105 × 68 m. Até 2026-12-19 media 106,08 m por um erro de projeção (GAP-02, corrigido) |
| Anel interno e envoltória externa | DOCUMENTED | RECONSTRUCTED | OSM relação 9943539 | RMSE 0,19–0,20 m, máximo 0,54 m |
| Pista (contorno) | DOCUMENTED | RECONSTRUCTED | OSM relação 6768396 | RMSE 0,40 m (interna) e 1,39 m (externa) |
| Perfil do térreo | DOCUMENTED | RECONSTRUCTED | LiDAR MDS 2020 (cortes radiais a cada 15°) | ±1 m. Só nas laterais; primeira fileira logo após o fosso (borda interna OSM + 1,5 m), a ~0,9 m acima do gramado, quase plano (~0,15 m por fileira). Fileiras sob o intermediário não são visíveis de cima |
| Perfil do intermediário | DOCUMENTED | ESTIMATED | LiDAR MDS 2020 (restrições) + foto 2014 | ±2,5 m. Escondido sob o superior na vista de cima: borda frontal a ~5 m e folga mínima sob o superior |
| Perfil do superior | DOCUMENTED | RECONSTRUCTED | LiDAR MDS 2020 | ±1 m. Borda frontal a 4,7–7,9 m da borda interna e ~11–13 m de altura; ~0,5 m/m até ~25,4 m |
| Coerência perfil × capacidade | — | — | Validador | Posições visuais / capacidade = 1,14 / 1,20 / 1,14. Não é validação |
| Altura da fachada (parapeito) | DOCUMENTED | RECONSTRUCTED | LiDAR MDS 2020 | 27,4 m acima do gramado, ±0,5 m (antes 31,25 m estimados) |
| Fosso junto à arquibancada | DOCUMENTED | RECONSTRUCTED | LiDAR MDS 2020 | ~1,6 m de profundidade, ~4 m de largura, 1.561 m² nos trechos com térreo. Desenhado como faixa escura (o piso não é recortado) |
| Fachada (face inferior aberta, vigas radiais, anéis recuados do concourse) | DOCUMENTED (fotos) | ESTIMATED | Fotos Commons 2007/2023 | Forma lida em fotos; recuos, alturas e número de vigas estimados (ADR-035). O cálculo de sombra usa uma parede vertical no lugar das vigas. O letreiro e a marca não são reproduzidos |
| Passeio entre a última fileira e o parapeito | RECONSTRUCTED (LiDAR) | RECONSTRUCTED | LiDAR MDS 2020, 118 setores angulares | 4 m ±0,8 m (p10 2,9; p50 4,0; p90 4,4), a ~25,4 m de altura |
| Setores (faixas angulares) | DOCUMENTED (nomes, 2024+) | ESTIMATED | Site comunitário não oficial + portões OSM | Limites angulares estimados |
| Capacidade por setor (superior e cadeiras térreas, PCD) | DOCUMENTED | — | Alvará reproduzido na ficha SPFCpédia (válido até 2018) e ficha SPFC | Azul 10.000, amarelo 10.000, laranja 8.377, vermelho + visitante 9.162 (compartilhada; soma do superior 37.539, testada). Gerais térreas 2.152/2.008, PNE 211. Valores de 2018: a configuração atual pode diferir |
| Correspondência cor → lado (azul = leste, vermelho = oeste, laranja = norte, amarelo = sul) | DOCUMENTED (cores) | RECONSTRUCTED | Alvará (tribunas no vermelho, cabines de imprensa no azul) + SPFC 2025 (imprensa no leste, cabine 7A no oeste) | Inferida pelo cruzamento das duas fontes; registrada como `historicalAliases` |
| Portões 4/5/6/12/17 | DOCUMENTED | DOCUMENTED | Nós OSM; logradouro: Lance 2024 | ±5 m. O 17 é a via de serviço "Portão 17" (posição aproximada). O 12 não aparece nas tabelas de setores. Marcadores no 3D e pontos na planta |
| Portões 2, 15, 16, 18 | DOCUMENTED (nome, logradouro e setores) | UNKNOWN | Lance 2024 (logradouro), site comunitário (setores e subportões 2024) | Só a rua é conhecida: 2 na Jules Rimet, 15/16/18 na Giovanni Gronchi. A planta mostra o trecho da rua em frente ao estádio, tracejado. O LiDAR não mostra portões: na Jules Rimet o gradil é uma linha fina de pontos e as aberturas não se distinguem; na Gronchi a fachada fica a ~15 m da rua, sem esplanada visível de cima. Subportões (5-A/B, 6-A/B, 15-A/B/C, 16-A/B, 17-B) só como rótulo |
| Anel de LED do nível intermediário | DOCUMENTED (Máquina do Esporte 2023: "circunda toda a extensão do estádio"; títulos de 2023 situam no anel intermediário) | ESTIMATED | Máquina do Esporte, Arquibancada Tricolor (só título) | Altura de 1,0 m e posição na face da mureta frontal estimadas. Conteúdo ilustrativo nas cores do clube, sem anúncios. A foto de 2014 mostra uma faixa estática na borda do superior: anterior ao LED de 2023, não modelada |
| Listras de corte do gramado | Ilustrativo (não é dado) | Ilustrativo | — | 20 listras transversais alinhadas às linhas de fundo. O padrão real muda de jogo para jogo; o LiDAR 2020 não mostra período de corte |

## Elementos complementares (adicionados em 2026-12-19)

Bancos de reservas, telões, mastros, postes, anel de LED e a placa em relevo contam no cálculo de visão e de sombra ([ADR-033](../decisions/adr-log.md)). As placas de publicidade são móveis, então entram só no número de dia de jogo. Tribunas, camarotes (frente de vidro) e a treliça vazada ficam de fora.

Efeito medido em 508 posições (`tools/analysis/occluder-effect.ts`, amostras em [occluder-effect-2026-12-24.json](../quality/occluder-effect-2026-12-24.json), pack 0.7.0):

| Obstáculo | Gramado que o térreo deixa de ver, em média | Pior lugar |
|---|---|---|
| Bancos de reservas | 6,1 p.p. | 31,4 p.p. |
| Placas de publicidade | 10,8 p.p. | 33,3 p.p. |

No intermediário o efeito fica abaixo de 0,5 p.p. em média; no superior é zero.

| Elemento | Existência | Geometria | Fontes | Incerteza / observação |
|---|---|---|---|---|
| 2 telões, 20,16 × 7,68 m, nas laterais leste e oeste | DOCUMENTED | RECONSTRUCTED | ESPN 2019, Lance 2019, ficha SPFC (2 placares); LiDAR MDS 2020 | ±3 m. Centro medido na nuvem: faixa de 29–38 m de altura entre z ≈ −10 e +15 m, com x ≈ 107 (leste) e −112 (oeste). Tamanho da notícia. Conteúdo exibido: placar genérico "CASA 0 × 0 VISITANTE" marcado como ilustrativo, sem times, marcas ou anúncios |
| 2 treliças de refletores sobre mastros duplos | DOCUMENTED | RECONSTRUCTED | LiDAR MDS 2020; fotos Commons 2014/2018/2022 | ±2 m. Medidas na nuvem: centradas nas laterais leste e oeste (não em diagonal), ~100 m ao longo do anel (z ≈ −46 a +54), topo a 49,5–51,9 m sobre o gramado (mediana 51 m), ~5 m de profundidade. Resolve a evidência conflitante das fotos (a aérea de 2022 sugeria diagonal). Posição dos apoios (z ≈ ±20) estimada pelo que aparece sob a treliça oeste. Luminárias por treliça (256 refletores no total, alvará): UNKNOWN por treliça |
| 24 postes na borda da fachada | RECONSTRUCTED (LiDAR) | RECONSTRUCTED | LiDAR MDS 2020 | ±1 m na posição; topo ~33,4 m sobre o gramado. A foto da fachada de 2023 (Commons) mostra luminárias no topo dos postes da borda; quantos dos 24 têm luminária e para onde apontam: UNKNOWN. No 3D eles não emitem luz |
| Placas de LED à beira do campo (dia de jogo) | DOCUMENTED (Lance 2024: contrato de placas de publicidade de arena) | ESTIMATED | Lance 2024; LiDAR MDS 2020 (ausência) | ±3 m. São móveis: o LiDAR de 2020 não mostra placas fixas (só os bancos, a oeste). Recuo de 4,5 m das linhas, altura de 0,9 m e vãos diante dos bancos e dos túneis estimados pelo Morumbi360. Conteúdo ilustrativo, sem anunciantes |
| Bancos: 2 de 22 lugares + 1 de 8 (ficha); 4 coberturas no LiDAR | DOCUMENTED | RECONSTRUCTED | Ficha SPFC; LiDAR MDS 2020 | ±0,5 m. Lado oeste, x ≈ −41 m: duas de ~16 m (z ≈ +19 e −23) e duas de ~5,3 m (z ≈ +5 e −7). Qual curta é o banco de 8 lugares: não determinado |
| Área técnica (tracejado) | DOCUMENTED (regra) | ESTIMATED | Prática de regulamento: 1 m além do banco, até 1 m da linha lateral | Ilustrativa |
| Placa do escudo em relevo | DOCUMENTED (fotos e LiDAR) | RECONSTRUCTED | LiDAR MDS 2020 (cor e relevo de ~0,3 m); Commons 2010 | ±0,6 m. Lado leste, na linha do meio-campo, na grama entre a pista e o fosso (x ≈ 54 m); ~6,5 × 7 m, topo voltado para a arquibancada. Antes estava 40 m deslocado e sobre a pista. O 3D mostra um volume neutro: o escudo não é reproduzido (ADR-030) |
| Letreiro da fachada ("SÃO PAULO FUTEBOL CLUBE / ESTÁDIO CÍCERO POMPEU DE TOLEDO") | DOCUMENTED (fotos) | ESTIMATED | Commons 2007/2023 e foto aérea 2022 | Trecho leste/nordeste (~55°, ±25°). Registrado como dado; não é desenhado no 3D (ADR-030) |
| Camarotes do intermediário e do térreo | DOCUMENTED | ESTIMATED | Ficha SPFC (camarotes por nível e cor) | ±4 m. Faixa contínua é simplificação; distribuição real UNKNOWN |
| Faixas entre a linha lateral e a pista (preta, branca, vermelha) | DOCUMENTED (fotos) | ESTIMATED (evidência conflitante) | Commons 2018/2022 | Larguras estimadas. A foto noturna de 2018 mostra as três faixas; na aérea de 2022 a faixa preta não é clara nas laterais. Pode ter mudado entre as datas |
| Tribuna de autoridades (presidencial), oeste, intermediário | DOCUMENTED | ESTIMATED | Alvará (175 lugares, setor vermelho); SPFC 2025 | 55 × 7 m, ±10 m. Cobertura de vidro e laje estimadas; altura 10,4–14,9 m |
| Tribuna de imprensa / cabines, leste, intermediário | DOCUMENTED | ESTIMATED | Alvará (185 cabines, setor azul); SPFC 2025 ("ala Leste do anel intermediário") | 40 × 6 m, ±10 m. Altura 10,9–15,4 m |
| Raias da pista: 4 contínuas e 8 na reta principal (oeste) | DOCUMENTED | RECONSTRUCTED | Alvará ("pista de 450 m com quatro raias contínuas e oito na reta principal"); OSM | Raias de 1,22 m. Conferido: perímetro interno OSM 449,9 m contra 450 m; largura da pista 9,2–11,3 m a oeste (8 raias) e 5,6–5,9 m a leste (4 raias). A reta de 8 raias sai da largura do OSM (135 m), testado |
| Rampas dos túneis de acesso ao gramado | DOCUMENTED (Lance 2017; LiDAR) | RECONSTRUCTED | LiDAR MDS 2020 | ±0,4 m. Três rampas atrás do gol norte, x ≈ −29,6 / −5,0 / +14,4 m, larguras 2,2–2,6 m, de z ≈ 62,3 m (nível do gramado) a 68,6 m (−4 m), onde o túnel segue coberto. Qual é de cada time ou da arbitragem: UNKNOWN. Uma placa baixa de ~9 × 6,7 m ao lado não foi identificada nem modelada |
| Grama e pintura em ondas (preto, branco, vermelho) entre a pista e o fosso e nas cabeceiras | DOCUMENTED (LiDAR 2020, foto 2022) | RECONSTRUCTED | LiDAR MDS 2020 (cor da nuvem) | ±0,5 m. Lida por regras de cor sobre a cor suavizada (`tools/venue-build/lidar/infield_paint.py`); objetos em relevo excluídos; manchas < 3 m² descartadas; mancha preta ou cinza < 12 m² só fica se encostar numa onda vermelha ou branca. Tons canônicos por classe (a cor aérea vem lavada). Limite: onde a sombra da arquibancada cai sobre grama no voo de 2020 (sobretudo a oeste), não dá para separar sombra de pintura preta pela cor. Resolve a evidência conflitante da "faixa preta" fora da pista: nas laterais há ondas sobre grama, não uma faixa contínua |

## Relevo

| Elemento | Classe | Fonte | Observação |
|---|---|---|---|
| Nível do gramado | RECONSTRUCTED | MDT 2020 (GeoSampa) | 741,67 m (mediana de 442 pontos). É o nível 0 do modelo. O gramado é abaulado (~0,15 m mais alto no centro) e fica ~0,3–0,4 m acima da pista nas laterais (detalhe não modelado) |
| Relevo do entorno (±600 m) | DOCUMENTED | MDT 2020 (GeoSampa, CC BY-SA), SRTM só fora da cobertura (3%) | Pontos-chave de terreno (~2 pts/m², altitude ortométrica), grade de 2 m reamostrada a 4 m; lacunas sob prédios interpoladas a partir do chão vizinho. Em relação ao gramado: norte ~−3 m, sul ~+3,7 m, leste +5 a +8 m, oeste ~+14 m junto à fachada (o estádio é encaixado na encosta). O terreno encosta na fachada onde é mais alto; onde é mais baixo, desce em rampa de 50 m |
| Câmera de órbita | — | — | Nunca fica abaixo do terreno (folga de 3 m) |

O SRTM ficou 5,9 m acima do MDT na área (mediana): ele mede o topo de árvores e prédios, não o chão.

## Entorno

| Elemento | Classe | Fonte | Observação |
|---|---|---|---|
| Ruas, praças, clube social, piscinas, estacionamentos, quadras | DOCUMENTED | OSM (ODbL), extrato de 2026-12-19 | Raio de 520 m. Ruas com largura típica por categoria, sobre o relevo |
| Edificações | RECONSTRUCTED | MDS 2020 (nuvem LiDAR classificada, CC BY-SA) | 1.467 contornos medidos (classe 6), separados onde a altura salta > 2,5 m; altura = p75 do topo − solo; cor média do telhado. Casas geminadas de mesma altura saem como um bloco. Prédios posteriores a 2020 não aparecem: os do OSM não são misturados, por causa da licença (ADR-031). Seis contornos encostam na fachada (oeste, sudoeste e norte): 95–100% da área de cada um fica fora do estádio, então são estruturas vizinhas reais (até 22 m), não restos da fachada; a sobreposição de 1–2 m vem da grade de 0,25 m |
| Árvores | RECONSTRUCTED | MDS 2020 (classes 4 e 5) | 2.380 copas: máximos locais da altura da vegetação; raio pela área da copa; altura e cor medidas |

A orientação foi conferida de forma independente: a Av. Jules Rimet passa a 118 m do centro, no lado leste, e as piscinas do clube ficam a 155 m ao sul. Isso confirma a leitura da foto aérea, que foi feita do lado leste.

## Atualidade

Notícias de 2026 indicam que as reformas estruturais (WTorre, Live Nation) seguem em projeto. Desde 2019 houve troca de gramado, drenagem e pintura, mas nenhuma mudança na estrutura. As fotos de 2018 a 2023 continuam representativas. Se uma reforma começar, o layout precisa de uma nova versão com validade temporal (`validFrom`/`validTo`).

## Medição por LiDAR (ciclo 8)

As 16 folhas do MDS 2020 (nuvem classificada com cor, ~15 pts/m²) foram rasterizadas no frame do campo, com cor e altura do ponto mais alto por célula de 0,25 m. Isso deu uma planta georreferenciada do interior do estádio, onde se mediram escudo, bancos, rampas dos túneis, fosso, pintura e perfis. Ferramentas: `tools/venue-build/lidar/` (`mdt_to_grid.py`, `mds_extract.py`, `infield_paint.py`, `export-infield-clip.ts`), todas com autoteste sintético. Tudo é de 2020; mudanças posteriores, como pintura nova ou placas, não aparecem.

## O que não existe no modelo

- Assentos numerados e mapa oficial de assentos (UNKNOWN; nunca inventar).
- Placas de publicidade ao redor do campo: modeladas no ciclo 10 com geometria ESTIMATED (ver tabela). Posição real em cada jogo não é conhecida.
- Nuvens e jogo noturno: só ambiente ("Ilustrativo"). As nuvens são ruído procedural, desligadas por padrão, e não entram no cálculo de sol e sombra; à noite, refletores, telões, anel de LED e placas acendem com conteúdo ilustrativo. A distribuição real da luz dos refletores não é modelada.
- Corredores e vomitórios reais. As aberturas visuais são espaçamentos regulares, um artefato visual.
- Distribuição de PCD, cativas e camarotes por posição.
- Rotas internas, bares e banheiros por localização.
- Cobertura: o estádio real não tem cobertura sobre as arquibancadas, e o modelo também não.

## Orientação do modelo 3D (corrigida no ciclo 7)

Até o ciclo 6, a cena 3D era a **imagem espelhada** do estádio. O frame do campo (X = leste, Y = cima, Z = norte) é canhoto em termos físicos, mas o three.js é destro. Por isso, vendo do leste, o sul aparecia à direita, quando na foto aérea de 2022 as piscinas do clube (ao sul) aparecem à esquerda.

- As métricas (distâncias, visibilidade, sol) não foram afetadas, e a planta 2D já estava certa.
- Correção ([ADR-026](../decisions/adr-log.md)): o conteúdo 3D fica num grupo espelhado em Z. Câmera, cliques e luzes convertem entre o campo e o mundo.
- Teste de regressão: `apps/web/src/engine/frame.test.ts` (sul à esquerda vendo do leste, leste à direita com o norte para cima).
- Comparação visual: a captura `como-foto-2022` agora reproduz a disposição da foto aérea, com as piscinas à esquerda e a Av. Jules Rimet em primeiro plano.
