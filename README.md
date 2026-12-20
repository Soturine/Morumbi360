# Morumbi360

> Conheça seu lugar. Viva o Morumbi.

Explorador 3D/2D independente e **não oficial** do Estádio Cícero Pompeu de Toledo (Morumbi/MorumBIS). Mostra a vista de cada setor, o sol e a sombra no horário do jogo e ajuda o torcedor a escolher onde sentar. O motor é genérico: o Morumbi é o primeiro estádio, não o único possível.

## Para que serve

A pergunta que o projeto responde é **"como é a vista deste lugar, e qual lugar combina comigo?"**. A ideia é responder antes de comprar o ingresso ou de chegar ao estádio.

- **Para o torcedor:**
  - ver o campo a partir de qualquer setor;
  - saber se o lugar fica ao sol ou na sombra;
  - comparar opções e achar lugares juntos para um grupo;
  - seguir para o canal oficial de venda.
- **Para quem desenvolve:** um motor de estádio reutilizável.
  - Cada estádio é um *venue pack*: dados versionados em que cada medida traz a fonte e o grau de confiança.
  - Para outro estádio, basta um novo pack; o motor não muda.

## Funcionalidades

- **Exploração 3D:**
  - órbita livre em 360° e atalhos de câmera (aérea, lados, fachada);
  - níveis térreo, intermediário e superior que podem ser ocultados;
  - elementos do estádio: telões, anel de LED, treliças de refletores medidas no LiDAR, placas de LED à beira do campo, bancos de reservas, tribunas, escudo, letreiro, pista de atletismo e raias, túneis dos jogadores, fosso, a pintura em ondas ao redor do campo e os portões de acesso;
  - entorno com ruas, prédios, casas e árvores, sobre o relevo real do terreno.
- **Planta 2D sincronizada:** a seleção feita no 3D aparece na planta, e a feita na planta aparece no 3D. A planta funciona sem WebGL.
- **Visão do lugar:**
  - câmera na altura dos olhos, sentado ou em pé, com campo de visão ajustável;
  - porcentagem do gramado visível;
  - C-value, que mede a linha de visão por cima da cabeça da fileira da frente;
  - margem de incerteza de cada medida, herdada do perfil do nível.
- **Sol e sombra** calculados para a data e a hora do jogo, com mapa de calor por assento e uma linha do tempo do seu lugar, de 30 min antes do início até o fim do jogo.
- **Recomendação explicável:**
  - você escolhe os critérios: vista, sombra, distância e preço que você anotou;
  - o app mostra por que sugeriu cada lugar e onde faltam dados;
  - também encontra grupos de lugares lado a lado.
- **Comparador** de dois lugares, com a vista de cada um lado a lado.
- **Favoritos, preços anotados, histórico opcional e links compartilháveis** que reabrem a mesma vista. Tudo fica no navegador, sem conta e sem servidor. O histórico vem desligado e pode ser apagado.
- **Ambientação:** torcida, bandeiras, jogadores, som de estádio, nuvens opcionais e jogo noturno com refletores, telões, anel de LED e placas acesos. O conteúdo das telas é genérico, sem anúncios reais. É ilustração, não simulação.
- **Fontes à vista:** um painel mostra de onde veio cada dado e o grau de confiança dele.

## Como funciona

1. **Dados:**
   - contornos e ruas vêm do OpenStreetMap;
   - relevo, perfil das arquibancadas, interior do estádio, prédios e árvores foram medidos na nuvem LiDAR de 2020 da Prefeitura de São Paulo (GeoSampa);
   - capacidades, setores, tribunas e pista vêm de documentos públicos, todos citados no pack;
   - um script (`tools/venue-build`) gera o venue pack e o contexto do entorno.
2. **Motor (`@m360/stadium-core`):**
   - transforma o pack em geometria: contornos por série de Fourier, perfis dos degraus, fileiras e posições;
   - converte coordenadas geográficas para o campo com precisão milimétrica;
   - calcula oclusão (com uma BVH própria), visibilidade, sol e recomendação.
3. **App web:** desenha o modelo com three.js e roda as análises pesadas em Web Workers, para não travar a interface.

Cada dado é classificado como VERIFIED, DOCUMENTED, RECONSTRUCTED, ESTIMATED, SYNTHETIC ou UNKNOWN, e o app nunca apresenta uma estimativa como medida real.

## Stack

| Camada | Tecnologia |
|---|---|
| Base | TypeScript, npm workspaces, Vite, Node 24 |
| Interface | React 19, zustand (estado), zod 4 (validação de dados) |
| 3D | three.js, usado diretamente; Web Workers para as análises |
| Motor | TypeScript puro, sem dependência de renderização |
| Dados | OpenStreetMap (ODbL); LiDAR MDT/MDS 2020 do GeoSampa (CC BY-SA), processado em Python (laspy, pyproj, numpy, scipy, shapely) |
| Testes | vitest + fast-check (unitários e de propriedade), Playwright (E2E), axe-core (acessibilidade WCAG A/AA) |
| Entrega | PWA estático, sem backend |

## Estrutura

```text
packages/stadium-core/   motor: contratos, geometria, análise, ambiente, planejamento
apps/web/                app React + three.js (engine, panels, map2d, workers, storage); E2E em e2e/
venues/morumbi/          venue pack: curated.json (curadoria com fontes); venue.json e context.json (gerados)
tools/venue-build/       geração dos packs; pipeline LiDAR em lidar/
tools/benchmarks/        benchmarks do motor
docs/                    pesquisa, arquitetura, decisões (ADRs) e qualidade
```

## Como rodar

Requisitos: Node 24 e npm.

```sh
npm install
npm run dev -w @m360/web                          # app em desenvolvimento
npm test                                          # unitários e de propriedade (use o script, não `npx vitest`)
npm run typecheck
npm run build -w @m360/web && npm run test:e2e    # E2E no Chromium
npm run venue:build                               # regenera os venue packs a partir das fontes salvas
npm run venue:validate -- <arquivo|pasta>         # valida qualquer venue pack (sem argumento: todos em venues/)
npm run bench                                     # benchmarks do motor (exige árvore limpa)
```

## Limites conhecidos

- A fidelidade é parcial. Contornos, pista, capacidades, relevo e os perfis dos níveis térreo e superior têm fonte ou medição LiDAR. O perfil do nível intermediário, as divisas dos setores e a posição de vários elementos continuam estimativas rotuladas. As placas junto ao campo são móveis: posição e altura são estimadas. Quatro portões (2, 15, 16, 18) só têm a rua conhecida. Veja a [matriz de fidelidade](docs/research/fidelity-matrix.md).
- Não há preço nem disponibilidade oficial de ingressos. O app só leva ao canal oficial.
- O desempenho ainda não foi medido em GPUs e celulares reais.

## Documentação

- [HANDOFF](docs/quality/HANDOFF.md): estado atual e próximos passos.
- [Arquitetura](docs/architecture/current-architecture.md).
- [Matriz de fidelidade](docs/research/fidelity-matrix.md) e [fontes do Morumbi](docs/research/morumbi-sources.md).
- [Decisões (ADRs)](docs/decisions/adr-log.md).
- [Roadmap](docs/roadmap.md) e [rastreabilidade](docs/quality/traceability.md).
- [Histórico de trabalho](docs/quality/BUILD_LEDGER.md) e [CHANGELOG](CHANGELOG.md).
- Planejamento inicial: [PRD](docs/specifications/prd.md), [UX](docs/specifications/ux-and-feature-catalog.md), [arquitetura-alvo](docs/architecture/architecture.md) e [plano de qualidade](docs/quality/quality-plan.md).

## Princípios

1. Fidelidade geométrica antes de efeitos visuais.
2. Dado real, estimado e simulado sempre diferenciados.
3. Desempenho no celular e acessibilidade desde o início.
4. Sem venda, reserva ou credencial sem integração autorizada.
5. Sem prometer assento marcado em setor de livre ocupação.

## Aviso

Projeto independente e não oficial, sem afiliação com o São Paulo FC ou com operadores de ingresso. O escudo e o letreiro são uma representação própria e simplificada, autorizada pelo dono do projeto só para uso privado e não comercial ([ADR-021](docs/decisions/adr-log.md)). Antes de qualquer publicação é preciso revisar marca, licença de código e direitos de dados (OSM: ODbL; GeoSampa: CC BY-SA, "© Produzido por SMUL-PMSP-PRODAM - CC-BY-SA", que exige compartilhar os derivados pela mesma licença). Este README não concede licença de redistribuição.

## Imagens

Capturas do app rodando no navegador (desktop, 1440×900). O escudo e o letreiro aparecem sob a autorização de uso privado da [ADR-021](docs/decisions/adr-log.md). Mapa e ruas: © OpenStreetMap contributors (ODbL). Relevo, prédios e árvores: © Produzido por SMUL-PMSP-PRODAM - CC-BY-SA (GeoSampa).

![Órbita em volta do estádio](docs/media/orbita.gif)

**Visão geral** com o entorno medido no LiDAR e a lista de setores:

![Visão geral](docs/media/01-visao-geral.png)

**Visão do lugar**, na altura dos olhos, com as métricas da posição:

![Visão do lugar](docs/media/02-visao-do-lugar.png)

**Mapa de sombra** para a data e a hora do jogo:

![Mapa de sombra](docs/media/03-mapa-de-sombra.png)

**Recomendação** explicável, com os pesos de cada critério:

![Recomendação](docs/media/04-recomendacao.png)

**Planta 2D**, que também funciona sem WebGL:

![Planta 2D](docs/media/05-planta-2d.png)

**Jogo noturno**, com refletores, telões, anel de LED e placas acesos. O conteúdo das telas é ilustrativo:

![Jogo noturno](docs/media/06-jogo-noturno.png)
