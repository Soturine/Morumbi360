# Arquitetura implementada

Estado em 2026-12-24 (branch `feat/portfolio-evolution`). A arquitetura-alvo do M0 está em [architecture.md](architecture.md). Este documento descreve o que existe no código. As diferenças em relação ao alvo estão no fim, com a ADR de cada uma.

## Pacotes

```text
packages/stadium-core/   motor puro em TypeScript, sem React e sem three.js (roda no navegador, no worker e no Node)
  src/contracts.ts       venue pack (Zod, schema 1.1.0) com evidência por dado e validação semântica
  src/context.ts         entorno (OSM + relevo) em arquivo separado
  src/geometry/          frames (WGS84→ENU via ECEF→campo), curvas de Fourier, bowl (níveis, fileiras, posições, malha), occluders (bancos, placas, telões, mastros)
  src/analysis/          BVH, visibilidade, C-value, distâncias, sombra
  src/environment/       posição solar (NOAA) e fuso
  src/camera/            pose do olho, FOV, interpolação
  src/planning/          recomendação, grupos, links compartilháveis
apps/web/                React 19 + three.js direto (sem R3F), zustand
  src/engine/            StadiumRenderer, controles, construção de malhas (estrutura, assentos, elementos, entorno, jogo, nuvens ilustrativas)
  src/i18n/              português (chave) e inglês; teste falha se faltar tradução
  src/map2d/             planta SVG sincronizada (mesmos IDs do 3D)
  src/panels/            Explorar, Lugar, Comparar, Recomendar, Planejar, Fontes, Ajustes
  src/workers/           worker de análise (BVH, métricas, heatmaps) e cliente com cancelamento por fila (uma por lugar mostrado)
  src/storage/           favoritos e preços do usuário (localStorage versionado)
tools/venue-build/       gera venues/*/venue.json e context-{osm,surface}.json a partir de fontes salvas (OSM, DEM, curadoria);
                         validate.ts é a CLI genérica `venue:validate` (qualquer pack por caminho)
tools/venue-build/lidar/ ingestão opcional do MDT/MDS GeoSampa (Python, manual)
tools/benchmarks/        benchmarks do core (exigem árvore limpa)
tools/scripts/           run-vitest.mjs (normaliza o cwd no Windows)
venues/morumbi/          curated.json (fonte editável), venue.json e context-{osm,surface}.json (gerados, um por licença), sources/
venues/synthetic-oval/   estádio sintético para provar que o motor é genérico
```

## Fluxo de dados

```mermaid
flowchart LR
  subgraph Fontes
    OSM[OSM / Overpass<br/>ODbL]
    DEM[Terrain Tiles SRTM]
    MDT[MDT GeoSampa<br/>manual, opcional]
    CUR[curated.json<br/>fontes + estimativas rotuladas]
  end
  subgraph Build["tools/venue-build (determinístico)"]
    BM[build-morumbi.ts]
    BC[build-context.ts]
    LID[lidar/mdt_to_grid.py]
  end
  OSM --> BM
  CUR --> BM
  OSM --> BC
  DEM --> BC
  MDT --> LID --> BC
  BM --> VP[(venue.json)]
  BC --> CX[(context-osm.json e context-surface.json)]
  subgraph Core["stadium-core"]
    VAL[validateVenuePack]
    BOWL[buildBowlModel]
    MESH[buildTierMesh]
    BVH[buildBvh]
    MET[visibilidade, C-value, sombra, sol]
    PLAN[recomendação, grupos, links]
  end
  VP --> VAL --> BOWL --> MESH --> BVH --> MET
  BOWL --> PLAN
  subgraph Web["apps/web"]
    R[StadiumRenderer three.js]
    P2[Planta 2D SVG]
    W[Worker de análise]
    UI[Painéis React + zustand]
  end
  BOWL --> R
  MESH --> R
  CX --> R
  BOWL --> P2
  VP --> W
  W --> MET
  UI <--> R
  UI <--> P2
  UI <--> W
  UI --> PLAN
```

A mesma `buildTierMesh` alimenta o desenho e a oclusão. Assim, o que se vê é exatamente o que bloqueia a visão nas métricas.

## Sequência: escolher um lugar

```mermaid
sequenceDiagram
  participant U as Usuário
  participant UI as Painel/Planta/3D
  participant S as Store (zustand)
  participant C as AnalysisClient
  participant W as Worker
  U->>UI: clica no setor (2D) ou na arquibancada (3D, picking pela BVH)
  UI->>S: selectSector / selectPosition (ID estável)
  S-->>UI: 2D e 3D destacam o mesmo ID
  UI->>C: position(id, postura, horário)
  C->>C: cancela só pedidos "position" anteriores
  C->>W: {type: position, job}
  W-->>C: métricas (visibilidade, C-value, distâncias, sombra)
  C-->>UI: resolve; respostas atrasadas são ignoradas
```

## Diferenças em relação à arquitetura-alvo (M0)

| Alvo M0 | Implementado | Motivo |
|---|---|---|
| pnpm, vários pacotes (`geometry`, `renderer`, `visibility`…) | npm workspaces; um pacote core com módulos internos | ADR-010; não criar pacotes vazios |
| React Three Fiber seletivo, GSAP, Tailwind | three.js direto, interpolação própria, CSS simples | ADR-011 |
| Blender, glTF/GLB, Meshopt, KTX2 | Geometria procedural gerada em tempo de execução, sem GLB | Não há modelo licenciado; B14 NOT_APPLICABLE |
| three-mesh-bvh | BVH própria validada contra força bruta | ADR-012 |
| Venue pack em vários arquivos | `venue.json` único gerado de `curated.json` + `context-osm.json` e `context-surface.json` separados por licença | ADR-018, ADR-031 |
| IndexedDB | localStorage versionado e limitado a 64 KiB por chave | Volume pequeno (favoritos e preços) |
| Backend Django/PostgreSQL futuro | Nenhum backend | Sem requisito ainda (comunidade/M11) |
