# Matriz de fidelidade — Morumbi (venue pack 0.3.0)

Data: 2026-12-19 (pack 0.3.0 + relevo). Este documento diz o quanto cada parte do modelo corresponde ao estádio real e de onde veio. A fonte de verdade é o venue pack: [venues/morumbi/curated.json](../../venues/morumbi/curated.json), que gera o [venue.json](../../venues/morumbi/venue.json). Este documento resume o pack e não o substitui.

## Classes de confiança

| Classe | Significado | Exemplo |
|---|---|---|
| VERIFIED | Medido ou conferido por nós contra uma referência autorizada, com erro conhecido. | — (nenhum item ainda) |
| DOCUMENTED | Afirmado por fonte identificada (oficial ou não). Não foi medido por nós. | Capacidades do alvará; telões de 20,16 × 7,68 m |
| RECONSTRUCTED | Derivado de dados geométricos abertos por método reprodutível, com erro de ajuste. | Contornos OSM ajustados por série de Fourier |
| ESTIMATED | Hipótese explícita ou leitura visual de fotos. Plausível, porém não validada. | Perfil H-PROF-1, posição dos bancos |
| SYNTHETIC | Dado fictício de teste. Proibido em venue real (o validador bloqueia). | venue `synthetic-oval` |
| UNKNOWN | Não sabemos. O produto mostra "sem dado" e não inventa valor. | Assentos numerados, rotas internas |

Classe não é porcentagem. "ESTIMATED ±8 m" quer dizer que o desvio de cerca de 8 m é plausível; não é um intervalo estatístico calibrado.

## Estrutura e geometria

| Elemento | Existência | Geometria | Fonte principal | Incerteza / observação |
|---|---|---|---|---|
| Gramado: centro, eixo e orientação | DOCUMENTED | RECONSTRUCTED | OSM way 457901486 | ±1,5 m. Medido 105,55 × 67,47 m; oficial 105 × 68 m. Até 2026-12-19 media 106,08 m por um erro de projeção (GAP-02, corrigido) |
| Anel interno e envoltória externa | DOCUMENTED | RECONSTRUCTED | OSM relação 9943539 | RMSE 0,19–0,20 m, máximo 0,54 m |
| Pista (contorno) | DOCUMENTED | RECONSTRUCTED | OSM relação 6768396 | RMSE 0,40 m (interna) e 1,39 m (externa) |
| Perfis dos 3 níveis (fileiras, degraus, alturas) | DOCUMENTED (3 níveis) | ESTIMATED | Hipótese H-PROF-1 | ±4 m. Teste de coerência: posições visuais / capacidade = 1,03 / 1,18 / 1,06. Não é validação |
| Altura da fachada | DOCUMENTED | ESTIMATED | Topo do perfil superior | ±5 m |
| Fachada (parapeito, vigas inclinadas, concourse, térreo envidraçado) | DOCUMENTED (fotos) | ESTIMATED | Fotos Commons 2007/2023 | Forma lida em fotos; recuos e alturas estimados. O letreiro e a marca não são reproduzidos |
| Setores (faixas angulares) | DOCUMENTED (nomes, 2024+) | ESTIMATED | Site comunitário não oficial + portões OSM | Limites angulares estimados |
| Portões 4/5/6/12/17 | DOCUMENTED | DOCUMENTED | Nós OSM | ±5 m |
| Demais portões | DOCUMENTED (nomes) | UNKNOWN | — | Sem posição |

## Elementos complementares (adicionados em 2026-12-19)

Nenhum destes elementos participa do cálculo de visibilidade (`occludes=false`). É uma limitação declarada: o telão e a treliça ficam atrás e acima da última fileira, então o efeito esperado sobre a visão do campo é pequeno. Mesmo assim, esse efeito não foi medido.

| Elemento | Existência | Geometria | Fontes | Incerteza / observação |
|---|---|---|---|---|
| 2 telões, 20,16 × 7,68 m, nas laterais leste e oeste | DOCUMENTED | ESTIMATED | ESPN 2019, Lance 2019, ficha SPFC (2 placares), foto aérea 2022 | ±12 m. Centrados na lateral, sobre a borda traseira do superior |
| 2 treliças de refletores sobre mastros duplos | DOCUMENTED | ESTIMATED | Fotos Commons 2014/2018/2022; Wikipédia (80 m, trecho não verificado literalmente) | ±15 m. Altura e balanço estimados. Quantidade de luminárias por treliça: UNKNOWN |
| 2 bancos de reservas (22 lugares) + 1 auxiliar (8) | DOCUMENTED | ESTIMATED | Ficha SPFC (cópia SPFCpédia), fotos, relato de torcedor | ±8 m. Lado oeste |
| Área técnica (tracejado) | DOCUMENTED (regra) | ESTIMATED | Prática de regulamento: 1 m além do banco, até 1 m da linha lateral | Ilustrativa |
| Placa do escudo em relevo junto à pista | DOCUMENTED (fotos) | ESTIMATED | Commons 2010 e foto aérea 2022 | ±8 m. Lado leste, perto da curva sul. Arte: desenho próprio simplificado (ADR-021), não oficial |
| Letreiro da fachada ("SÃO PAULO FUTEBOL CLUBE / ESTÁDIO CÍCERO POMPEU DE TOLEDO") | DOCUMENTED (fotos) | ESTIMATED | Commons 2007/2023 e foto aérea 2022 | Trecho leste/nordeste (~55°, ±25°). Tipografia aproximada (ADR-021) |
| Camarotes do intermediário e do térreo | DOCUMENTED | ESTIMATED | Ficha SPFC (camarotes por nível e cor) | ±4 m. Faixa contínua é simplificação; distribuição real UNKNOWN |
| Faixas entre pista e gramado (preta, branca, vermelha) | DOCUMENTED (fotos) | ESTIMATED | Commons 2018/2022 | Larguras estimadas |
| Pintura atrás dos gols (preto, branco e vermelho em camadas) | DOCUMENTED (fotos) | ESTIMATED | Foto aérea 2022 | Áreas onduladas que acompanham a pista e não invadem a área de jogo (teste). Forma aproximada |

## Relevo

| Elemento | Classe | Fonte | Observação |
|---|---|---|---|
| Relevo do entorno (±600 m) | ESTIMATED | Terrain Tiles / SRTM (~30 m) | Varia de −17,6 a +59,1 m em relação ao nível do estádio. O nível 0 é a mediana do terreno a 15–45 m da fachada (753,8 m). O modelo de superfície inclui árvores e prédios, com erro vertical de alguns metros |
| Relevo com MDT LiDAR 2017 (GeoSampa) | BLOCKED (aguarda download manual) | GeoSampa, Prefeitura de SP | Pipeline pronto: `tools/venue-build/lidar/mdt_to_grid.py` lê LAZ/ZIP em EPSG:31983 e o build passa a usar o LiDAR onde há cobertura, com SRTM deslocado pela mediana da diferença no resto (evidência vira DOCUMENTED, incerteza 1 m com cobertura >95%). Bloqueios: o portal de download exige CAPTCHA (não contornado) e não há licença explícita dos dados |
| Nível do gramado em relação às ruas | UNKNOWN | — | Assumido igual ao entorno imediato. O DEM sugere o centro ~5 m abaixo, mas esse valor é contaminado pela estrutura |

Uma fonte melhor seria o MDT da Prefeitura (GeoSampa), derivado de LiDAR. A licença e o acesso ainda precisam ser verificados.

## Entorno

| Elemento | Classe | Fonte | Observação |
|---|---|---|---|
| Ruas, praças, clube social, piscinas, estacionamentos, quadras, prédios | DOCUMENTED | OSM (ODbL), extrato de 2026-12-19 | Raio de 520 m. Ruas com largura típica por categoria. Prédios sem altura no OSM recebem 6 m (estimado) |

A orientação foi conferida de forma independente: a Av. Jules Rimet passa a 118 m do centro, no lado leste, e as piscinas do clube ficam a 155 m ao sul. Isso confirma a leitura da foto aérea, que foi feita do lado leste.

## Atualidade

Notícias de 2026 indicam que as reformas estruturais (WTorre, Live Nation) seguem em projeto. Desde 2019 houve troca de gramado, drenagem e pintura, mas nenhuma mudança na estrutura. As fotos de 2018 a 2023 continuam representativas. Se uma reforma começar, o layout precisa de uma nova versão com validade temporal (`validFrom`/`validTo`).

## O que não existe no modelo

- Assentos numerados e mapa oficial de assentos (UNKNOWN; nunca inventar).
- Corredores e vomitórios reais. As aberturas visuais são espaçamentos regulares, um artefato visual.
- Distribuição de PCD, cativas e camarotes por posição.
- Rotas internas, bares e banheiros por localização.
- Cobertura: o estádio real não tem cobertura sobre as arquibancadas, e o modelo também não.
