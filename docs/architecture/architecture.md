# Arquitetura proposta

> **Estado (2026-12-19):** arquitetura PROPOSTA no M0. O código seguiu outro caminho em vários pontos (npm, three.js direto, BVH própria, geometria procedural sem GLB). Veja a [arquitetura implementada](current-architecture.md).

## Decisão
Monorepo TypeScript/pnpm, React + Vite + Three.js, R3F seletivo, GSAP, Tailwind, Zustand, Zod, Web Workers, Blender, glTF/GLB, Meshopt e KTX2. PWA/IndexedDB, hospedagem estática inicialmente; Capacitor opcional; Django/PostgreSQL quando comunidade/dados dinâmicos justificarem. Redis somente por requisito medido (ex. holds); não copiar stack Kizua por moda.

Alternativas: Babylon.js engine web completa; Unity/Godot editores maduros mas overhead de integração web; Unreal excessivo para MVP; WebGL puro trabalho baixo nível; WebGPU futuro após compatibilidade. Flutter+Three.js bom para app nativo mas integração indireta e instalação; web/PWA facilita link e distribuição. Registrar spikes e ADRs antes de congelar versões.

## Camadas
UI (explorador, 2D, comparador, recomendador, simulação, planejamento) → contratos/core (sem dependência React/renderer) → geometria/assentos/câmeras/visibilidade/ambiente/recomendação/navegação/simulação → adaptadores render e persistência → registry de venues/layouts. Estado e IDs lógicos únicos compartilhados pelo 2D e 3D. Cálculos puros em SI; transformação para renderer explicitada e testada. Não criar todos os módulos vazios.

```text
apps/web/
apps/venue-editor/ # futuro
packages/stadium-core/
packages/geometry/
packages/renderer/
packages/seat-mapping/
packages/camera/
packages/visibility/
packages/simulation/
packages/environment/
packages/recommendation/
packages/navigation/
packages/data-contracts/
packages/ui/
venues/morumbi/
venues/synthetic-test-venue/
tools/blender/
tools/asset-pipeline/
tools/geometry-validation/
tools/benchmarks/
tests/{unit,integration,e2e,visual,performance,accessibility}/
docs/{research,specifications,architecture,decisions,quality}/
```

## Contratos candidatos
Venue(id, name, coordinateSystem, origin, units, orientation, sourceRefs); Layout(id, venueId, version, validFrom/To, eventType); Section/Block/Row com limites e policy numbered/generalAdmission; Seat(id, venueId, layoutId, sectionId, blockId, row, number?, position, rotation, eyePosition, category, accessible?, sourceRefs). Position virtual não é assento comercial. ViewMetrics(pitchVisibility, distanceToCenter, near/farGoalDistance, horizontalAngle, verticalAngle, clearanceCm?, obstructionTypes, methodology, uncertainty). Price(eventId, sectionId, amountMinor, currency, category, source, observedAt); disponibilidade separada, estado unknown por padrão. SourceRef(url, observedAt, license, method, classification, uncertainty). Gate/POI/Route com acessibilidade e fonte. Versionar schemas, validar entradas, migrations e links.

Venue pack: stadium.json, geometry.json, sections.json, seats.json (ou compactado procedural), gates.json, accessibility.json, sources.json, layouts/, assets/. Manifest/hash de assets, origem e unidade. Não guardar fotos sem autorização.

## Algoritmos
- Geometria paramétrica: perfis por nível, curvas/arcos, degraus, fileiras e espaçamento; casos especiais explicitados, geração determinística.
- Câmeras: pose do olho no assento, orientação para alvo, FOV, clipping, colisão e transição; separar altura do observador de perspectiva artística.
- Visibilidade: amostragem do campo ponderada por área, segmentos de raio com BVH, distinguir obstrução física e campo fora de FOV. C-value conforme metodologia documentada e coordenadas corretas, não equivalente a percentual visível. Testar casos analíticos e convergência; declarar erro e hipóteses.
- Sol: azimute/elevação por latitude/longitude, data, fuso e orientação; sombras geométricas, sem previsão de nuvens.
- Grupos: sequência contígua por fileira sem cruzar corredores, filtros de restrições e alternativas; sem garantia em ocupação livre.
- Recomendador: restrições duras antes do score, normalização, pesos por usuário, empates determinísticos, ausência de dados explícita.
- Navegação: grafo de caminhos verificados, sem inventar rotas acessíveis.
- Simulação: seeds, posições, sprites/instancing, áudio opt-in, tempo virtual e níveis de qualidade.

## Performance
InstancedMesh por material e setor, LOD, frustum culling, BVH, Web Workers, lazy loading, render on demand, resolução adaptativa, texturas KTX2, Meshopt, caching com versões, descarte GPU, assets progressivos. Não renderizar dezenas de milhares de componentes React. Medir no aparelho real e separar CPU/GPU/rede. [Three.js InstancedMesh](https://threejs.org/docs/#api/en/objects/InstancedMesh), [BVH](https://github.com/gkjohnson/three-mesh-bvh).

## Modos de operação
Independente: dados estáticos/favoritos locais/canal oficial. Sandbox isolado: inventário fictício, reserva temporária, concorrência/idempotência e QR demo. Integrado: somente contrato e API autorizada, autenticação, segurança, auditoria, regras biométricas do operador; não coletar biometria. Sem backend no MVP. Comunidade futura exige storage, moderação, LGPD, controle de acesso e backup.
