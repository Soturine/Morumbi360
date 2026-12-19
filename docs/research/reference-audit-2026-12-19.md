# Auditoria de referências externas — 2026-12-19

- **Data de acesso:** 2026-12-19 (todas as consultas abaixo).
- **Método:** apenas metadados e leitura de manifestos/README/LICENSE via `gh api` (REST do GitHub), `npm view` e WebFetch das páginas públicas. **Nenhum código de terceiros foi clonado, instalado ou executado.** Contagens de palavras-chave (ex.: `InstancedMesh`) foram obtidas por `grep` sobre o texto-fonte baixado pela API, sem execução.
- **Conteúdo externo tratado como dado não confiável.** Instruções contidas em páginas ou repositórios foram ignoradas.
- **Convenções:**
  - "sem licença detectada" = o GitHub não encontrou arquivo LICENSE. **Sem licença = todos os direitos reservados**: não se pode copiar, modificar nem redistribuir, mesmo que o código seja público.
  - Nos sites de produto, cada recurso é marcado como **declarado** (o texto da página afirma) ou **visto** (aparece de forma observável no conteúdo obtido). Nenhum recurso foi testado de forma interativa.
  - Veredito para o Morumbi360: **estudar** (ler ideias e reimplementar do zero, sem copiar), **evitar** (pouco valor ou risco), **não reutilizar** (licença proíbe ou não concede reuso de código/assets).

---

## 1. Repositórios GitHub

### 1.1 thebuggeddev/football-stadium ("StadiView")

| Campo | Valor |
|---|---|
| Existe | sim. Homepage: football-stadium-ruddy.vercel.app |
| Branch padrão / HEAD | `main` @ `1e4387d2f919a1c2be3c0607d2e78e7fc5d90e7f` (2026-07-18T04:30:22Z) |
| Licença (SPDX GitHub) | `NOASSERTION`. O LICENSE.md é **PolyForm Noncommercial 1.0.0** e há um `COMMERCIAL-LICENSE.md` que exige acordo escrito separado para qualquer uso comercial, inclusive "ticketing platform, stadium or club deployment" |
| Assets | Não há modelos 3D importados (declarado no README). `src/assets/hero.png`, os SVGs e o código ficam sob a licença do projeto. Three.js r128 (MIT) e GSAP 3.12.5 (GreenSock "standard no charge license", que **não é MIT**) são carregados do cdnjs em tempo de execução (THIRD_PARTY_NOTICES) |
| Stars / forks / último push / linguagem | 495 / 105 / 2026-07-18 / HTML |
| Stack comprovada (package.json) | apenas `devDependencies: vite ^8.1.1`. O Three r128 e o GSAP vêm por CDN, fora do manifesto |
| Estrutura | `index.html` (~150 KB, monolito com toda a lógica), `src/` (boilerplate do Vite: `main.js`, `counter.js`, `style.css`), `public/` (ícones) |
| Abordagem (pelo texto-fonte) | estádio 100% procedural. Assentos em `InstancedMesh` (5 ocorrências, `setMatrixAt`, `InstancedBufferAttribute`). **Picking por cor na GPU**: identificadores `pickRT`, `pickScene`, `pickColor`, `pickColAttr`, `pickAt` e nenhum `Raycaster`. Constantes `SEAT_COUNT` e `SEAT_SPACING`. Nenhum LOD identificado |
| Testes | não |
| **Veredito** | **Estudar a ideia (picking por cor + instancing); não reutilizar código nem assets.** A licença é PolyForm NC, e o arquivo de licença comercial cita explicitamente estádios e clubes |

### 1.2 bobshen119/stadiview

| Campo | Valor |
|---|---|
| Existe | sim. Criado em 2026-08-21. Homepage: stadiview-oss.vercel.app. `fork=false` no GitHub, mas o README declara que é vitrine do trabalho de thebuggeddev e aponta o repositório original |
| HEAD | `main` @ `eb392612fd3fc539fb09de81be9aa487ca86147e` (2026-07-29T16:10:43Z) |
| Licença | `NOASSERTION`. O LICENSE.md é **idêntico** ao do 1.1 (PolyForm NC 1.0.0, Required Notice de thebuggeddev), e o COMMERCIAL-LICENSE.md também é idêntico |
| Assets | `public/preview.jpg` e os demais arquivos ficam sob a licença do projeto. Three r128 e GSAP vêm por CDN |
| Stars / último push / linguagem | 1 / 2026-07-29 / não detectada |
| Stack | `devDependencies: vite ^8.1.1` e `vercel.json` |
| Estrutura | `index.html` (~206 KB, variante expandida do 1.1), `public/`, `vercel.json` |
| Abordagem | a mesma do 1.1: `InstancedMesh` (14 ocorrências), `setMatrixAt` (12) e picking por cor (`pickRT`/`pickColor`). O README declara um "guided camera tour", minimapa, `reduced motion` e um "view rating" por assento |
| Testes | não |
| **Veredito** | **Não reutilizar** (mesma licença PolyForm NC). Como espelho, não acrescenta nada ao 1.1 |

### 1.3 thebuggeddev/football-stadium-kimi

| Campo | Valor |
|---|---|
| Existe | sim (criado em 2026-07-20). "developed using kimi k3" |
| HEAD | `main` @ `9934146c0ac65d5f104e0f7d89d9c688d83c47ea` (2026-07-21T05:21:31Z) |
| Licença | `NOASSERTION`. O LICENSE.md é idêntico ao do 1.1 (**PolyForm NC 1.0.0**). O COMMERCIAL-LICENSE.md é quase idêntico e cita "club, stadium, venue, league, sponsor" |
| Assets | os atlas de torcida `public/crowd.png`, `crowd_atlas.png` e `crowd_back_atlas.png` são **declarados como cobertos pela licença do projeto** (THIRD-PARTY-NOTICES). Fonte Inter carregada do Google Fonts (OFL 1.1) |
| Stars / último push / linguagem | 59 / 2026-07-21 / TypeScript |
| Stack (package.json) | `three ^0.185.1`, `@types/three ^0.185.1`, `react ^19.2.0`, `react-dom ^19.2.0`, `gsap ^3.15.0`, `zod ^4.3.5`, `react-router ^7.6.1`, `recharts ^2.15.4`, cerca de 30 pacotes `@radix-ui/*` (shadcn). Dev: `vite ^7.2.4`, `typescript ~5.9.3`, `tailwindcss ^3.4.19`, `eslint ^9.39.1`, `puppeteer-core ^24.43.1`, `kimi-plugin-inspect-react` |
| Estrutura | `src/three/` (`engine.ts`, `stadium.ts`, `seats.ts`, `match.ts`, `config.ts`, `store.ts`), `src/components/` (TopNav, BottomBar, Minimap, SeatCard, Tooltip, LeftPanels, `ui/` shadcn), `src/pages/Home.tsx` |
| Abordagem | o README declara uma tigela elíptica de 3 anéis com ~50.000 assentos gerada por config, `vomitoria`, ciclo Dia/Pôr do sol/Noite, "view score", preço, minimapa 2D, câmera bezier, "adaptive quality" e as flags de URL `?lite` e `?nopick`. No código: `InstancedMesh` em `seats.ts` e `Raycaster` em `engine.ts` (picking por raycast) |
| Testes | não |
| **Veredito** | **Estudar a organização de módulos (engine/stadium/seats/config separados); não reutilizar** código nem atlas (PolyForm NC) |

### 1.4 minhtuluc/Stadium3D ("Meridian Arena")

| Campo | Valor |
|---|---|
| Existe | sim (criado em 2026-10-03) |
| HEAD | `main` @ `b040c079da88ce97ca69539dfb20f83631be9e3c` (2026-10-03T10:49:18Z) |
| Licença | **sem licença detectada**, ou seja, todos os direitos reservados |
| Assets | `public/assets/` está vazio. O README declara que o estádio é **fictício e procedural**, sem relação com CAD/BIM. A procedência é marcada como `stadium.provenance = "procedural-prototype"` no manifesto |
| Stars / último push / linguagem | 1 / 2026-10-03 / TypeScript |
| Stack (package.json) | `next 16.2.6`, `react 19.2.6`, `react-dom 19.2.6`, `three ^0.186.0`, `@types/three ^0.186.0`, `meshoptimizer ^1.2.0`, `drizzle-orm 0.45.2`, `pg 8.20.0`, `dotenv 17.3.1`, `tsx ^4.23.15`. Dev: `typescript 5.9.3`, `tailwindcss 4.1.17`, `eslint 9.39.4`, `drizzle-kit 0.31.10` |
| Estrutura | `src/core/` (TicketResolver, SeatRepository, AssetManifest), `src/data/` (stadiumConfig, bowlRing, seatGeometry: matemática pura e determinística, sem Three), `src/loaders/` (GLTF + Meshopt + KTX2 com fallback procedural), `src/viewer/` (StadiumViewer, proceduralStadium, LightingManager, DisplaySystem, QualityManager), `src/controls/` (POVController, ViewerControls), `src/app/api/tickets/*`, `tools/` (pipeline do Blender, `validate-glb.mjs`, `seat-report.ts`), `docs/architecture.md`, `docs/blender-model-pipeline.md` |
| Abordagem | IDs de assento parseáveis (`EAST-204-H-12`). O olho do torcedor é `seatTransform.position + R(seatQuat·quatOffset)·eyeOffsetLocal`. Limites de yaw/pitch/FOV por assento. Assentos em `InstancedMesh`. `QualityManager` ajusta pixel ratio e densidade da torcida (não é LOD geométrico). Unidades em metros, origem no centro do gramado, +Y para cima |
| Testes | sim: `tests/seatGeometry.test.ts` com `node:assert/strict` via `tsx`, **sem framework** |
| **Veredito** | **Estudar** a separação "geometria de assento pura e isomórfica", o `SeatRecord` versionado e o manifesto de assets com procedência. **Não reutilizar código** (sem licença) |

### 1.5 joaocdsantos/genssc-stadium

| Campo | Valor |
|---|---|
| Existe | sim (criado em 2024-08-16). Homepage: genssc-stadium.vercel.app |
| HEAD | `master` @ `72d145d3e006bdbde90ef531358c25b661a5f04e` (2026-08-24T15:29:10Z) |
| Licença | **sem licença detectada**. O README mostra um badge e a linha "MIT © 2025", mas não há arquivo LICENSE. Juridicamente é ambíguo; tratar como todos os direitos reservados até haver esclarecimento |
| Assets | `src/assets/data.json` contém **nomes de pessoas reais associados a assentos** (dados pessoais). Há também logos (`gsc_logo_vector.png`, `genssc-logo.svg`) |
| Stars / último push / linguagem | 1 / 2026-08-24 / JavaScript |
| Stack | `three ^0.167.1`, `vue ^3.5.13`. Dev: `vite ^6.0.1`, `@vitejs/plugin-vue ^5.2.1`. Há Dockerfile e nginx |
| Estrutura | `src/services/ThreeService.js` (orquestra a cena), `src/factories/ThreeFactories.js` (geometria, material, luz), `src/models/SeatModel.js`, `src/constants/`, componentes Vue |
| Abordagem | procedural (degraus, paredes, pilares, cobertura). `Raycaster` para cadeiras clicáveis. Nenhum instancing identificado no `ThreeService.js` |
| Testes | não |
| **Veredito** | **Evitar.** Escala de arquibancada pequena, sem instancing, licença ambígua e dados pessoais no repositório |

### 1.6 botonddombi/seat-maps-threejs

| Campo | Valor |
|---|---|
| Existe | sim. "A Figma-like editor for designing venue seat maps" |
| HEAD | `main` @ `ecad27d84fdef1ed028785ddc71faeba6ab7aa45` (2026-02-05T20:34:23Z) |
| Licença | **sem licença detectada**. O README diz apenas "MIT", sem arquivo LICENSE. Ambíguo |
| Stars / último push / linguagem | 0 / 2026-02-05 / TypeScript |
| Stack | `three ^0.182.0`, `react ^19.2.0`, `react-dom ^19.2.0`, `radix-ui ^1.4.3`, `tailwindcss ^4.1.18`, `lucide-react`. Dev: `vite ^7.2.4`, `typescript ~5.9.3`, `husky`, `commitlint` |
| Estrutura | `src/engine/` (SeatMapEngine, CameraController, GridRenderer, RulerRenderer, InputManager, WorkspaceRenderer, CursorManager), `src/components/` (Toolbar, CommandPalette, StatusBar) |
| Abordagem | editor 2D em canvas infinito (grid, réguas, formas de sala). O README marca os recursos de assento como "TBA". Não há instancing nem picking 3D de assentos |
| Testes | não (só um workflow de deploy) |
| **Veredito** | **Evitar** para o 3D. Na melhor das hipóteses, pode inspirar a UX de um editor futuro |

### 1.7 alisaitteke/seatmap-canvas

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `master` @ `2d5ca474b9d2d296fac81b0209e4b979cd7633a0` (2026-09-07T22:16:56Z). Último push em 2026-12-01. Release v2.7.6 em 2026-04-26 |
| Licença | **MIT** (SPDX detectado). O README declara: "Canvas v1 is no longer developed… remains MIT"; a plataforma mantida (WebGL2) é **comercial**, em seatmap.io |
| Stars / linguagem | 164 / TypeScript |
| Stack | pacote `@alisaitteke/seatmap-canvas 2.7.6`, sem `dependencies`. Dev: `d3 ^7.9.0`, `rxjs ^6.3.3`, `rollup ^4.9.1`, `typescript ^4.7.4`, `sass`. Peers: `react ^18`, `vue ^3.3`, `@angular/core >=14`, `next >=13`, `rxjs ^7` |
| Estrutura | `src/lib` (núcleo), `src/react`, `src/vue`, `src/angular`, `src/nextjs`, `docs-site/`, `examples/` |
| Abordagem | mapa 2D em SVG/d3 com blocos, assentos e categorias. Sem 3D |
| Testes | não identificados na árvore |
| **Veredito** | **Estudar** o modelo de dados de bloco/assento (o MIT permite reuso com aviso). Não é base para o 3D e está descontinuado |

### 1.8 hsmithslalom/stadium-creator

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `master` @ `538116838778f9b07a04517e08bea9598a71b1a0` (2026-03-13T22:15:14Z) |
| Licença | **sem licença detectada** |
| Stars / último push / linguagem | 0 / 2026-03-13 / HTML |
| Stack | sem manifesto. `index.html` (idêntico a `stadium-creator.html`, ~37 KB) carrega Three r128 do CDN |
| Abordagem | jogo de construção por blocos (12 tipos) com modo de exploração em primeira pessoa (WASD). Usa `Raycaster`. Sem mapeamento de assentos reais |
| Testes | não |
| **Veredito** | **Evitar** (brinquedo com blocos, sem licença) |

### 1.9 acherm/fifacher

| Campo | Valor |
|---|---|
| Existe | sim. "Broadcast-presentation football game in Three.js — everything procedural" |
| HEAD | `main` @ `e82344ae1b18e7aeed7eed0bb7ca7230d04e72f5` (2026-07-31T16:26:41Z) |
| Licença | **sem licença detectada**. Só `vendor/three/LICENSE` é MIT (cópia vendorizada do three.js). O README declara que os escudos são desenhos originais e que gravações protegidas não foram incluídas |
| Stars / último push / linguagem | 4 / 2026-07-31 / JavaScript |
| Stack | `three ^0.166.1` (também vendorizado em `vendor/three/`) e `puppeteer-core ^22.15.0` |
| Estrutura | `src/stadium.js` (arquibancadas, coberturas, placas), `crowd.js` (~27k espectadores instanciados em 1 draw call, conforme declarado), `lighting.js`, `pitch.js`, `players.js`, `cameraRig.js`, `postfx.js`, `util.js` (`STANDS`/`TIERS`/`forEachSeat()`), `tools/` (cerca de 20 scripts headless de checagem, screenshot e perf) |
| Abordagem | a arquibancada e a torcida derivam da **mesma** iteração `forEachSeat()`. RNG semeado (`?seed=`), sem `Math.random()`. Campo de 105×68 m centrado na origem. No máximo 3 luzes com sombra. `InstancedMesh` (8 ocorrências em `stadium.js`) |
| Testes | sem framework de unidade. Há scripts Puppeteer de verificação visual e de performance em `tools/` |
| **Veredito** | **Estudar** as convenções (fonte única de verdade para degraus e assentos, determinismo, orçamento de sombras, ferramentas de screenshot). **Não reutilizar código** (sem licença) |

### 1.10 gkjohnson/three-mesh-bvh

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `master` @ `37ea8d772c9260e73df9f9731a4935d6b015836d` (2026-12-16T23:22:52Z). Release v0.10.1 em 2026-12-09 |
| Licença | **MIT** |
| Stars / linguagem | 3664 / JavaScript |
| Stack | sem `dependencies`. Peer: `three >= 0.159.0`. Dev: `three ^0.185.0`, `vitest ^4.0.14`, `@vitest/browser ^4.0.14`, `vite ^8.0.16`, `typescript ^5.9.2`, `rollup ^3.28.1`, `puppeteer ^25.1.0`, `jsdom ^26.0.0` |
| Estrutura | `src/` (core, math, objects, utils, webgl, webgpu, workers), `test/` (MeshBVH, ObjectBVH, ShapeCasts, RandomRaycasts, Workers, WebGPU…), `benchmark/`, `example/` |
| Abordagem | BVH para raycast acelerado (`acceleratedRaycast`, `computeBoundsTree`). Suporte a `BatchedMesh` e um `ObjectBVH` para raycast de cena, conforme o README. Tem caminhos WebGPU |
| Testes | sim, **Vitest** (+ browser) |
| **Veredito** | **Estudar e pode ser usado como dependência** (MIT) se o raycast da geometria do estádio ficar caro. Para o picking de assentos instanciados, comparar com picking por cor ou pela matemática dos IDs antes de adotar |

### 1.11 pretix/pretix

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `master` @ `2d9659cccd3ebff49feb9ddd7f1011733ec2dcd5` (2026-12-18T15:30:16Z). Último push em 2026-12-19 |
| Licença | `NOASSERTION`. O LICENSE é **AGPLv3 com termos adicionais** (seção 7): proíbe, entre outros, oferecer como SaaS sem cumprir a seção 13, e exige atribuição "powered by pretix". Exceções em **Apache-2.0**: `src/pretix/static/` (exceto terceiros), `src/pretix/locale/`, `doc/` e `deployment/` |
| Stars / linguagem | 2599 / Python |
| Stack (pyproject) | `requires-python >=3.11`, `Django[argon2]==5.2.*`, `celery==5.6.*`, `django-bootstrap3==26.3`, `pytest*` |
| Estrutura | `src/pretix/{base,control,presale,api,plugins,static,…}`, `src/tests/`, `doc/` |
| Abordagem (assentos) | `base/models/seating.py`: `SeatingPlan.layout` em JSON validado por `static/seating/seating-plan.schema.json`. O esquema (em `static/`, portanto Apache-2.0) define `zones → rows → seats (seat_guid, seat_number, position{x,y}, category)`, `areas` (polígono, retângulo, elipse, texto), `categories` e `size`. É 2D, sem 3D |
| Testes | sim, **pytest** |
| **Veredito** | **Estudar** o esquema de layout como referência de modelo de dados (o esquema em si é Apache-2.0). **Não reutilizar o código Python** (AGPL + termos adicionais) |

### 1.12 Omarelheni/pretix-seating

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `main` @ `390a34651a3c3eb49e9ae31e65385f920bfde73b` (2022-10-28T22:01:46Z). **Inativo desde 2022** |
| Licença | `NOASSERTION` no GitHub. O LICENSE é o texto de **Apache-2.0** ("Copyright 2022 Evey") e o `setup.py` declara `license="Apache"` |
| Stars / linguagem | 9 / Python |
| Stack | plugin Django para pretix, `install_requires=[]` |
| Estrutura | `seating_plan/` (views, signals, `get_grouped_items.py`, templates, `static/.../display_seats.js`), `tests/test_main.py` (72 bytes) |
| Abordagem | plano 2D interativo em template/JS. Sem 3D |
| Testes | pytest com um arquivo trivial |
| **Veredito** | **Evitar** (antigo, 2D, preso ao pretix) |

### 1.13 seatlayer (organização)

| Campo | Valor |
|---|---|
| Existe | sim. Organização criada em 2026-07-09, 18 repositórios públicos, blog seatlayer.io |
| Repositórios | `seatlayer-sdk` (96★, TS, MIT, HEAD `a2f27492641a0a1b6206d46829636f7537d0b6d8` de 2026-12-19T05:36:37Z), `seatlayer-flutter` (41★), `seatlayer-performance` (33★), `seatlayer-android` (32★), `seatlayer-ios` (30★), `seatlayer-node` (18★), SDKs Python/PHP/Java/Go/Ruby/.NET, `seatlayer-wordpress`, `seatlayer-react-native`, `seatlayer-ai-toolkit`, exemplos React/Next.js e `.github`. Todos MIT, exceto `.github` (sem licença) |
| Licença real do runtime | o README do `seatlayer-sdk` diz: "The React, Vue and Angular wrapper source in this repository is MIT licensed. The SeatLayer runtime it loads (`@seatlayer/js`, `@seatlayer/core`) is distributed under its own licence." No npm, `@seatlayer/js` 1.7.5 e `@seatlayer/core` 1.7.5 têm licença "SEE LICENSE IN LICENSE", ou seja, **proprietária**. Só os wrappers são MIT |
| Stack (`seatlayer-sdk`) | monorepo pnpm com `packages/{react,vue,angular}` 1.7.5, que dependem de `@seatlayer/core` e `@seatlayer/js` 1.7.5. Dev: `vitest ~4.1.10`, `jsdom ^26.1.0`, `typescript ^5.9.0` |
| Abordagem | declarado: um único chart alimenta o mapa 2D, o venue 3D e a vista do assento. 3D até 60.000 assentos (é um "SDK default, not a measured result", segundo o `seatlayer-performance`). O mapa 2D foi benchmarkado com 200.000 assentos |
| Testes | Vitest no SDK |
| **Veredito** | **Estudar** a UX e o protocolo de benchmark publicado. **Não reutilizar o runtime** (proprietário). Os wrappers MIT não têm valor sem o runtime |

### 1.14 nerfstudio-project/nerfstudio

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `main` @ `50e0e3c70c775e89333256213363badbf074f29d` (2025-07-29T02:28:48Z). Release v1.1.5 em 2024-11-11. Sem push desde 2025-07-29 |
| Licença | **Apache-2.0** |
| Stars / linguagem | 12372 / Python |
| Stack (pyproject) | `torch>=1.13.1`, `torchvision>=0.14.1`, `gsplat==1.4.0`, `nerfacc==0.5.2`, `viser==1.0.0`, `open3d>=0.16.0`, `opencv-python-headless==4.10.0.84`, `trimesh>=3.20.2`, `pytest==7.1.2`. `requires-python >=3.8` |
| Estrutura | `nerfstudio/` (cameras, data, models, pipelines, exporter, process_data, viewer), `tests/`, `docs/`, `colab/` |
| Abordagem | treina NeRF/3DGS a partir de fotos/vídeo com poses SfM. Não trata de assentos |
| Testes | sim, **pytest** |
| **Veredito** | **Estudar só como trilha futura** (captura fotorreal licenciada). Exige GPU CUDA e **fotos próprias ou licenciadas do Morumbi**. Fora do escopo do MVP |

### 1.15 TheRuKa7/splat-studio

| Campo | Valor |
|---|---|
| Existe | sim |
| HEAD | `main` @ `3995f8653aa795f6d8ce77a702b06b5668172891` (2026-04-22T02:54:20Z) |
| Licença | **MIT** |
| Stars / linguagem | 0 / TypeScript |
| Stack | `viewer/package.json`: `next ^15.0.0`, `react ^19.0.0`, `three ^0.170.0`, `@react-three/fiber ^8.17.0`, `@react-three/drei ^9.114.0`, `@mkkellogg/gaussian-splats-3d ^0.4.0`, `zustand ^5.0.0`. `training/pyproject.toml`: `numpy`, `typer`, `pydantic`, `ffmpeg-python`, `pytest>=8.3` (dev) |
| Estrutura | `capture/` (Expo), `training/` (CLI), `viewer/` (Next), `docs/` (PRD, RFC, PLAN…) |
| Situação real | **esqueleto.** Os comandos `train` e `preflight` imprimem "stub". O `viewer/page.tsx` mostra "Viewer ships in P2–P3". O README cita `docs/BENCHMARKS.md`, que **não existe** na árvore, e um bucket `example.r2.dev`, que é placeholder |
| Testes | `test_smoke.py` trivial (só confere a versão) |
| **Veredito** | **Evitar.** As afirmações do README não são sustentadas pelo código |

---

## 2. Sites de produto

| Site | Status | Conteúdo (todo **declarado**, salvo indicação) |
|---|---|---|
| https://3ddigitalvenue.com/ | OK | 2D/3D Mapping, "3D Seat View Visualization", "360º panoramic seat views", "true-to-scale 3D digital twins", "DVM (Digital Venue Maps) API", tecnologia proprietária. Números declarados: +650 venues 3D, +5600 twins/charts, "+1 Billion" seat views, 20 países. Parceiro nomeado: Tickets.com (**visto** como alt de logo). Sem preços nem licença |
| https://fromrow.com/ | **BLOCKED** (DNS `ENOTFOUND` no domínio sem `www`). **OK via https://www.fromrow.com/** | Vistas 3D por setor/fila/assento com distância, ângulo e altura em metros. Mapa completo do venue. Simulação de torcida. Fotos "openly licensed" e de fãs. Layouts de show e de jogo. Reviews moderadas ("checked by AI and people"). Widget embutível. Modelado a partir de "published seating plans, building documents and photos" e avisa que a visão real pode diferir. 558 arenas em 58 países, com **Maracanã** citado. Grátis, financiado por anúncios e afiliados |
| https://seatvp.com/ | OK | "Seat Viewpoint". 3D de estádios, arenas e shows. Altura do olho em cm, sentado ou em pé, Dia/Noite, zoom de celular (1×–10×) e de binóculo (6×–16×), comparação A/B de assentos, 12 idiomas. Modelos "calibrated from satellite measurements, architectural stand heights, rake angles". 276+ venues em 46 países. Grátis e sem login. Afiliado Amazon |
| https://aviewfrommyseat.com/ | **BLOCKED** (HTTP 403 para cliente automatizado) | — |
| https://docs.seats.io/ | **PARCIAL**. A página retornou só o título "Seats.io", provavelmente renderizada no cliente (SPA). `/docs/intro` deu HTTP 404 | nada além do nome |
| https://seatlayer.io/3d-seat-map/ | OK | 3D "derived from the chart you already publish" ("rows and tiers become the bowl"). A vista do assento é "Drawn live from the published chart", **não é foto nem sightline certificada**. Limites: 60.000 assentos (30.000 em celular ou com pouca memória), fallback 2D sem WebGL2. Lazy-load dos assets 3D. API `setBuyerView("venue3d")` e `flyToSeatId`. "Respects reduced motion". "0 extra credits to open 3D", em todos os planos. O motor de render não é nomeado |
| https://stadiview.com/ | OK | "an independent project". "100% procedural 3D bowl". Foco em MetLife Stadium (diz cobrir 11 venues da NFL). "View score" por distância, alinhamento com o meio-campo e altura. Minimapa. Múltiplos assentos. Assentos ocupados sombreados. Vistas "modelled, not photographed". Grátis, com anúncios e afiliados (Ticketmaster, TickPick, ParkWhiz). Autor e licença **não declarados**; a relação com thebuggeddev **não foi confirmada** |
| https://tricolorvirtualexperience.net/ | OK | Declara ser "plataforma oficial de tours virtuais interativos em 360 graus" dos bastidores do São Paulo FC (**Estádio do Morumbis** e CFA Cotia), "Powered by Virtual Fans". Fotos e vídeos esféricos 360°, navegador e óculos VR. Áreas citadas: vestiário, capela, hotel de concentração, sala de troféus. Preços: tours a R$ 9,50 e foto "Vista o manto" a R$ 24,90. **Não há vista de assento, lista de setores nem capacidade.** O conteúdo 360° é do clube/operador e **não pode ser reutilizado** |
| LinkedIn `urn:li:activity:7532637378407198720` | **PARCIAL**. Redireciona (307) para pt.linkedin.com/posts/…; a visão de visitante mostra o corpo truncado e os comentários exigem login | O post declara um app de simulação de compra de ingresso que coloca o usuário dentro de **La Bombonera**, feito "em ~10 prompts e 25 minutos". Não há código, demo nem ferramenta citada. Cerca de 3.900 reações e 135 comentários. Nada verificável tecnicamente |

---

## 3. Bibliotecas candidatas (`npm view`, 2026-12-19)

| Pacote | Última versão | Licença (npm) | Observação |
|---|---|---|---|
| three | 0.187.0 | MIT | modificado em 2026-10-30 |
| @types/three | 0.187.0 | MIT | alinhado ao three 0.187 |
| three-mesh-bvh | 0.10.1 | MIT | peer `three >= 0.159.0` |
| suncalc | 2.1.4 | *(campo vazio no npm)* | o repositório mourner/suncalc tem **BSD-2-Clause** (SPDX do GitHub). O package.json 2.1.4 não tem o campo `license` e é `type: module` |
| zod | 4.6.7 | MIT | |
| zustand | 5.1.0 | MIT | |
| react | 19.3.1 | MIT | publicado em 2026-12-18 |
| react-dom | 19.3.1 | MIT | |
| vite | 8.4.4 | MIT | |
| vitest | 5.1.2 | MIT | |
| @playwright/test | 1.66.1 | Apache-2.0 | |
| typescript | 7.1.2 | Apache-2.0 | **major 7.** Validar a compatibilidade da toolchain (typescript-eslint, vite-plugin) antes de fixar a versão |

---

## 4. Tabela-resumo

| Referência | Licença efetiva | Reuso de código permitido para o Morumbi360? | Testes | Veredito |
|---|---|---|---|---|
| thebuggeddev/football-stadium | PolyForm NC 1.0.0 + licença comercial separada | **Não** (para uso comercial, estádio ou clube) | não | estudar ideias / não reutilizar |
| bobshen119/stadiview | PolyForm NC 1.0.0 (cópia) | **Não** | não | não reutilizar |
| thebuggeddev/football-stadium-kimi | PolyForm NC 1.0.0 (inclui os atlas de torcida) | **Não** | não | estudar a estrutura / não reutilizar |
| minhtuluc/Stadium3D | sem licença | **Não** | sim (assert/tsx) | estudar a arquitetura |
| joaocdsantos/genssc-stadium | sem LICENSE (README diz MIT) | não, sem esclarecimento | não | evitar |
| botonddombi/seat-maps-threejs | sem LICENSE (README diz MIT) | não, sem esclarecimento | não | evitar |
| alisaitteke/seatmap-canvas | MIT | sim, com aviso | não | estudar o modelo 2D |
| hsmithslalom/stadium-creator | sem licença | **Não** | não | evitar |
| acherm/fifacher | sem licença (three vendorizado MIT) | **Não** | scripts Puppeteer | estudar as convenções |
| gkjohnson/three-mesh-bvh | MIT | sim (dependência) | Vitest | estudar / candidato |
| pretix/pretix | AGPLv3 + termos 7; esquema de assentos em Apache-2.0 | código não; esquema sim (Apache) | pytest | estudar o esquema |
| Omarelheni/pretix-seating | Apache-2.0 (texto) | sim, mas sem valor | trivial | evitar |
| seatlayer (org) | wrappers MIT; runtime `@seatlayer/js`/`core` proprietário | runtime **não** | Vitest | estudar a UX e o benchmark |
| nerfstudio | Apache-2.0 | sim | pytest | trilha futura (fotos licenciadas) |
| TheRuKa7/splat-studio | MIT | sim, mas é esqueleto | trivial | evitar |
| 3ddigitalvenue.com | proprietário | — | — | benchmark de produto (declarado) |
| fromrow.com (www) | proprietário | — | — | benchmark (declarado; cita o Maracanã) |
| seatvp.com | proprietário | — | — | benchmark (altura do olho, zoom, A/B) |
| aviewfrommyseat.com | — | — | — | BLOCKED (403) |
| docs.seats.io | — | — | — | PARCIAL (SPA) |
| seatlayer.io/3d-seat-map | proprietário | — | — | benchmark (3D derivado do chart) |
| stadiview.com | não declarada | — | — | benchmark (view score) |
| tricolorvirtualexperience.net | conteúdo do clube/operador | **Não** (mídia 360°) | — | contexto: não traz dados de setores |
| LinkedIn (post sobre La Bombonera) | — | — | — | PARCIAL / sem dados técnicos |

### Conclusões para decisão

1. **Nenhum dos três repositórios "StadiView" (football-stadium, stadiview, football-stadium-kimi) pode ser reutilizado.** A licença PolyForm Noncommercial e a licença comercial separada citam explicitamente estádios, clubes e plataformas de ingressos. Deles só se estudam as técnicas (picking por cor na GPU, `InstancedMesh`, voo de câmera) para reimplementar do zero.
2. Repositórios sem LICENSE (Stadium3D, fifacher, hsmith) ou só com "MIT" no README (genssc, botond) são todos os direitos reservados. Servem para estudar ideias, não para copiar.
3. Dá para reusar com segurança: three-mesh-bvh (MIT), seatmap-canvas (MIT, descontinuado), o esquema de layout do pretix (Apache-2.0), nerfstudio (Apache-2.0) e as bibliotecas da seção 3.
4. Nenhuma fonte auditada traz dados do Morumbi. A única fonte ligada ao estádio (tricolorvirtualexperience) é um tour 360° de bastidores, sem setores, capacidade nem vista de assento, e essa mídia não pode ser reutilizada. A fidelidade deve continuar vindo das fontes de `docs/research/morumbi-sources.md`.
