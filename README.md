<div align="center">

**Português** · [English](README.en.md)

# 🏟️ Morumbi360

### Conheça seu lugar. Viva o Morumbi.

**Veja o campo de qualquer setor, descubra se o seu lugar pega sol ou sombra no horário do jogo e escolha onde sentar, antes de comprar o ingresso.**

### [▶️ Abrir a demonstração](https://soturine.github.io/Morumbi360/)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![three.js](https://img.shields.io/badge/three.js-000000?logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest_+_fast--check-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright_E2E-2EAD33?logo=playwright&logoColor=white)
![Dados](https://img.shields.io/badge/dados-LiDAR_GeoSampa_+_OSM-c8102e)
[![CI](https://github.com/Soturine/Morumbi360/actions/workflows/ci.yml/badge.svg)](https://github.com/Soturine/Morumbi360/actions/workflows/ci.yml)
![Não oficial](https://img.shields.io/badge/projeto-independente_e_n%C3%A3o_oficial-555)

<img src="docs/media/orbita.gif" alt="Órbita de 360° em volta do Morumbi, com o entorno medido no LiDAR" width="100%">

<sub>Órbita em volta do estádio no app rodando no navegador. Relevo, prédios e árvores medidos na nuvem LiDAR 2020 da Prefeitura de São Paulo.</sub>

</div>

---

## 📸 Por dentro do app

<table>
  <tr>
    <td width="50%"><img src="docs/media/06-jogo-noturno.png" alt="Estádio à noite com refletores, telões e anel de LED acesos"><br><b>🌙 Jogo noturno</b>: refletores, telões, anel de LED e placas acesos.</td>
    <td width="50%"><img src="docs/media/02-visao-do-lugar.png" alt="Campo visto da Arquibancada Oeste, fileira 17, com as métricas do lugar ao lado"><br><b>👀 Visão do lugar</b>: a vista na altura dos olhos, com as métricas da posição.</td>
  </tr>
  <tr>
    <td><img src="docs/media/03-mapa-de-sombra.png" alt="Arquibancadas coloridas por sol e sombra às 16h"><br><b>☀️ Sol e sombra</b>: mapa de calor por assento para a data e a hora do jogo.</td>
    <td><img src="docs/media/04-recomendacao.png" alt="Critérios com pesos e a lista de setores recomendados"><br><b>🎯 Recomendação</b>: você escolhe os critérios, e o app explica cada sugestão.</td>
  </tr>
  <tr>
    <td><img src="docs/media/01-visao-geral.png" alt="Estádio em 3D visto de cima, com o bairro em volta e a lista de setores"><br><b>🗺️ Visão geral</b>: estádio, entorno e lista de setores.</td>
    <td><img src="docs/media/05-planta-2d.png" alt="Planta 2D dos setores do nível superior"><br><b>📐 Planta 2D</b>: sincronizada com o 3D; funciona até sem WebGL.</td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/media/07-comparar.png" alt="Dois lugares lado a lado: vista, campo visível, faixa de incerteza e distâncias" width="100%"><br><b>⚖️ Comparar</b>: dois lugares com a vista e os números lado a lado, num link que dá para mandar.</td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%"><img src="docs/media/08-celular-lugar.png" alt="Celular: painel do lugar com o corte do estádio e a linha de visão"><br><b>📱 Lugar</b></td>
    <td width="33%"><img src="docs/media/09-celular-visao.png" alt="Celular: vista do campo a partir da Arquibancada Oeste"><br><b>📱 Vista do lugar</b></td>
    <td width="33%"><img src="docs/media/10-celular-escuro.png" alt="Celular no tema escuro, com um setor aberto na lista"><br><b>📱 Tema escuro</b></td>
  </tr>
</table>

<sub>Capturas do app em desktop (1440×900) e em celular emulado (Pixel 7). O conteúdo das telas é ilustrativo, sem anúncios reais. O escudo e o letreiro do clube não são reproduzidos. Mapa e ruas: © OpenStreetMap contributors (ODbL). Relevo, prédios e árvores: © Produzido por SMUL-PMSP-PRODAM - CC-BY-SA (GeoSampa).</sub>

---

## ⚡ O que dá para fazer

| | |
|---|---|
| 🏟️ **Explorar em 3D** | Órbita livre em 360°, atalhos de câmera (aérea, lados, fachada) e níveis térreo, intermediário e superior que podem ser ocultados. Inclui telões, anel de LED, treliças de refletores, placas de LED, bancos, tribunas, pista e raias, túneis, fosso e portões. |
| 👀 **Sentar no lugar** | Câmera na altura dos olhos, sentado ou em pé, com campo de visão ajustável. Mostra quanto do gramado se vê, contando bancos de reservas e placas de publicidade, a faixa de incerteza desse número e um corte do estádio com a linha de visão. |
| ☀️ **Sol e sombra** | Calculados para a data e a hora do jogo, com mapa de calor por assento e uma linha do tempo do seu lugar, de 30 min antes do início até o fim do jogo. |
| 🎯 **Recomendação explicável** | Você pesa vista, sombra, distância e preço anotado. O app diz por que sugeriu cada lugar, onde faltam dados e se o 1º lugar muda quando os pesos mudam. Também encontra lugares lado a lado para um grupo. |
| ⚖️ **Comparar** | Dois lugares com as vistas e os números lado a lado, num link que dá para mandar. |
| 🔗 **Guardar e compartilhar** | Favoritos, preços anotados, histórico opcional e links que reabrem a mesma vista. Tudo fica no navegador, sem conta e sem servidor. |
| 🌙 **Ambientação** | Torcida, bandeiras, jogadores, som de estádio, nuvens opcionais e jogo noturno com tudo aceso. É ilustração, não simulação. |
| 🌐 **Português e inglês** | Segue o idioma do navegador, com tema claro e escuro. |
| 📚 **Fontes à vista** | Um painel mostra de onde veio cada dado e o grau de confiança dele. |

---

## 🎯 Para que serve

A pergunta que o projeto responde é **"como é a vista deste lugar, e qual lugar combina comigo?"**, antes de comprar o ingresso ou de chegar ao estádio.

- **Para o torcedor:**
  - ver o campo de qualquer setor;
  - saber se o lugar pega sol;
  - comparar opções e achar lugares juntos para o grupo;
  - seguir para o canal oficial de venda.
- **Para quem desenvolve:** um motor de estádio reutilizável.
  - Cada estádio é um *venue pack*: dados versionados em que cada medida traz a fonte e o grau de confiança.
  - Para outro estádio, basta um novo pack; o motor não muda.

## 🧭 Fiel ao estádio, sem inventar

Cada dado é classificado como `VERIFIED`, `DOCUMENTED`, `RECONSTRUCTED`, `ESTIMATED`, `SYNTHETIC` ou `UNKNOWN`, e o app nunca apresenta uma estimativa como medida real.

- **Relevo, perfis das arquibancadas, interior, treliças, telões, prédios e árvores:** medidos na nuvem LiDAR 2020 do GeoSampa.
- **Contornos, gramado e ruas:** OpenStreetMap (erro de ajuste de ~0,2 m).
- **Capacidades, setores, tribunas e pista:** documentos públicos, todos citados no pack.
- **O que ainda é estimado aparece rotulado:** o perfil do nível intermediário, as divisas dos setores e as placas móveis da beira do campo. Veja a [matriz de fidelidade](docs/research/fidelity-matrix.md).

## 📏 O que foi medido

| Pergunta | Resultado |
|---|---|
| Quanto os bancos de reservas escondem do térreo? | 6,1 pontos percentuais do gramado em média; 31,4 no pior lugar ([dados](docs/quality/occluder-effect-2026-12-24.json)) |
| Roda liso? | Numa Radeon integrada de notebook, 60 quadros por segundo na qualidade média, a padrão na maioria dos computadores; na alta, cerca de 55. Numa RTX 3050, quadro de até 6 ms em qualquer qualidade (95% dos quadros, 1080p) ([dados](docs/quality/benchmark-protocol.md)) |
| A posição do sol está certa? | Até 0,05° de diferença para a biblioteca SunCalc, testado |
| O contorno do estádio bate com o mapa? | Erro médio (RMSE) de 0,2 m contra o OpenStreetMap |

Mais sobre as decisões e os erros do caminho no [estudo de caso](docs/case-study.md).

## ⚙️ Como funciona

```mermaid
flowchart LR
  L[LiDAR 2020<br>GeoSampa] --> V[tools/venue-build]
  O[OpenStreetMap] --> V
  D[Documentos<br>com fonte] --> V
  V --> P[(venue pack<br>+ entorno)]
  P --> C[stadium-core<br>geometria, visão, sol]
  C --> R[Cena 3D<br>three.js]
  C --> W[Web Worker<br>métricas e mapas de calor]
  R --> U[Interface<br>React]
  W --> U
```

1. **Dados:** `tools/venue-build` junta OpenStreetMap, LiDAR e documentos públicos num venue pack, com fonte e margem em cada medida.
2. **Motor (`@m360/stadium-core`):** transforma o pack em arquibancadas, fileiras e lugares. Calcula a visão com raios contra a mesma malha do 3D, a posição do sol e a recomendação.
3. **App web:** desenha o modelo com three.js e roda as análises pesadas em Web Workers, para a tela não travar.

## 🛠️ Stack

| Camada | Tecnologia |
|---|---|
| Base | TypeScript, npm workspaces, Vite, Node 24 |
| Interface | React 19, zustand (estado), zod 4 (validação de dados) |
| 3D | three.js, usado diretamente; Web Workers para as análises |
| Motor | TypeScript puro, sem dependência de renderização |
| Dados | OpenStreetMap (ODbL); LiDAR MDT/MDS 2020 do GeoSampa (CC BY-SA), processado em Python (laspy, pyproj, numpy, scipy, shapely) |
| Testes | vitest + fast-check (unitários e de propriedade), Playwright (E2E em desktop e celular), axe-core (acessibilidade WCAG A/AA) |
| Entrega | PWA estático, sem backend |

## 🚀 Como rodar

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
npm run bench:browser -- --gpu discrete           # benchmarks do app na GPU (depois do build)
```

<details>
<summary><b>📁 Estrutura do repositório</b></summary>

```text
packages/stadium-core/   motor: contratos, geometria, análise, ambiente, planejamento
apps/web/                app React + three.js (engine, panels, map2d, workers, storage); E2E em e2e/
venues/morumbi/          venue pack: curated.json (curadoria com fontes); venue.json e context-*.json (gerados, um por licença)
tools/venue-build/       geração dos packs; pipeline LiDAR em lidar/
tools/benchmarks/        benchmarks do motor
docs/                    pesquisa, arquitetura, decisões (ADRs) e qualidade
```

</details>

## 🚧 Limites conhecidos

- **Fidelidade parcial:** o que não tem fonte nem medição continua estimativa rotulada. Quatro portões (2, 15, 16, 18) só têm a rua conhecida.
- **Ingressos:** não há preço nem disponibilidade oficial. O app só leva ao canal oficial.
- **Desempenho:** medido em um notebook ([resultados](docs/quality/benchmarks/)); falta medir em celulares reais.
- **Uma medida de fora:** a vista calculada ainda não foi comparada com fotos calibradas do estádio.

## 📖 Documentação

- [HANDOFF](docs/quality/HANDOFF.md): estado atual e próximos passos.
- [Arquitetura](docs/architecture/current-architecture.md) e [decisões (ADRs)](docs/decisions/adr-log.md).
- [Matriz de fidelidade](docs/research/fidelity-matrix.md) e [fontes do Morumbi](docs/research/morumbi-sources.md).
- [Roadmap](docs/roadmap.md), [rastreabilidade](docs/quality/traceability.md) e [revisão de segurança das entradas](docs/quality/security-review-inputs-2026-12-20.md).
- [Histórico de trabalho](docs/quality/BUILD_LEDGER.md) e [CHANGELOG](CHANGELOG.md).
- Planejamento inicial: [PRD](docs/specifications/prd.md), [UX](docs/specifications/ux-and-feature-catalog.md), [arquitetura-alvo](docs/architecture/architecture.md) e [plano de qualidade](docs/quality/quality-plan.md).

## 🧱 Princípios

1. Fidelidade geométrica antes de efeitos visuais.
2. Dado real, estimado e simulado sempre diferenciados.
3. Desempenho no celular e acessibilidade desde o início.
4. Sem venda, reserva ou credencial sem integração autorizada.
5. Sem prometer assento marcado em setor de livre ocupação.

## ⚠️ Aviso

Projeto independente e **não oficial**, sem afiliação com o São Paulo FC ou com operadores de ingresso.

- **Marca:** o escudo e o letreiro do clube não são reproduzidos ([ADR-030](docs/decisions/adr-log.md)).
- **Dados:** cada arquivo tem uma licença só. OpenStreetMap: ODbL 1.0. GeoSampa: CC BY-SA 4.0, "© Produzido por SMUL-PMSP-PRODAM - CC-BY-SA". Detalhes em [DATA_LICENSES.md](DATA_LICENSES.md).
- **Código:** [licença MIT](LICENSE). Ela não cobre os dados em `venues/`, que seguem o [DATA_LICENSES.md](DATA_LICENSES.md).
