<div align="center">

[Português](README.md) · **English**

# 🏟️ Morumbi360

### Know your seat before you buy the ticket.

**See the pitch from any sector of São Paulo's Morumbi stadium, check whether your seat gets sun or shade at kick-off, and choose where to sit.**

### [▶️ Open the live demo](https://soturine.github.io/Morumbi360/)

[![CI](https://github.com/Soturine/Morumbi360/actions/workflows/ci.yml/badge.svg)](https://github.com/Soturine/Morumbi360/actions/workflows/ci.yml)

<img src="docs/media/orbita.gif" alt="360° orbit around the Morumbi stadium, with surroundings measured from LiDAR" width="100%">

<img src="docs/media/02-visao-do-lugar.png" alt="The pitch seen from the west upper tier, row 17, with the seat's metrics alongside" width="49%"> <img src="docs/media/07-comparar.png" alt="Two seats side by side: view, visible pitch, uncertainty band and distances" width="49%">

<sub>Left: the view from a seat. Right: comparing two seats. Screenshots show the Portuguese interface.</sub>

</div>

Morumbi360 is an independent, unofficial web app. It runs entirely in the browser: no account, no backend, no tracking. The interface is available in Portuguese and English.

## What it does

- **3D stadium and surroundings.** Orbit freely, jump to preset cameras, hide tiers. Terrain, 1,467 buildings and 2,380 trees come from the city's 2020 LiDAR survey.
- **The view from a seat.** Eye-level camera, seated or standing, with the share of the pitch you can see. Dugouts and advertising boards count as obstructions, and the number comes with its uncertainty band.
- **Sun and shade.** Computed for the date and time of the match, as a heat map and as a timeline for your seat.
- **Explainable recommendation.** Weigh view, distance, shade and price; the app says why each sector ranks where it does and whether first place survives a change of weights.
- **Compare and share.** Two seats side by side, in a link anyone can open.
- **Accessible by design.** Every task works by keyboard and without WebGL, through a sector list and a 2D plan. Automated WCAG A/AA checks run on every tab in light and dark themes.

## Honest about what it knows

Every value in the model carries its source and a confidence class: `VERIFIED`, `DOCUMENTED`, `RECONSTRUCTED`, `ESTIMATED`, `SYNTHETIC` or `UNKNOWN`. Nothing here is `VERIFIED` yet. The middle tier profile and the sector boundaries are still estimates, and the app labels them as such. It has no numbered seats, official prices or availability, because no public source provides them.

## How it is built

| Part | What it is |
|---|---|
| `packages/stadium-core` | Pure TypeScript engine: geometry, ray casting on its own BVH, visibility, sun position, recommendation. No rendering dependency. |
| `apps/web` | React 19 and three.js, with heavy analysis in Web Workers. Installable and offline-capable. |
| `venues/` | One versioned data pack per stadium. A new stadium needs a new pack, not engine changes. |
| `tools/` | Pipelines that turn LiDAR and OpenStreetMap into packs, a pack validator, and benchmarks. |

```sh
npm install
npm run dev -w @m360/web
npm run check                                     # types, unit tests, pack validation
npm run build -w @m360/web && npm run test:e2e    # end-to-end in Chromium
```

Requires Node 24. The [case study](docs/case-study.en.md) covers the decisions and the mistakes. The remaining documentation is in Portuguese; start with the [architecture](docs/architecture/current-architecture.md) and the [decision log](docs/decisions/adr-log.md).

## Rights

Not affiliated with São Paulo FC or any ticket seller. The club crest and lettering are not reproduced. Map data © OpenStreetMap contributors (ODbL 1.0). Terrain, buildings and trees © Produzido por SMUL-PMSP-PRODAM - CC-BY-SA (GeoSampa, CC BY-SA 4.0). See [DATA_LICENSES.md](DATA_LICENSES.md). The code is released under the [MIT licence](LICENSE), which does not cover the data in `venues/`.
