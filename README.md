# Morumbi360

> Conheça seu lugar. Viva o Morumbi.

Explorador 3D/2D independente e **não oficial** do Estádio Cícero Pompeu de Toledo (Morumbi/MorumBIS), com análise de linha de visão e planejamento da visita do torcedor. O motor é genérico; o Morumbi é o primeiro conjunto de dados.

**Status (2026-12-19):** protótipo funcional no branch `feat/integral-run`, ainda não integrado à `main` e **não publicado**. Repositório privado.

- **Pronto:**
  - motor geométrico próprio (`stadium-core`);
  - venue pack do Morumbi com evidência por dado;
  - app web 3D/2D;
  - testes unitários, de propriedade e E2E.
- **Limites:**
  - Fidelidade parcial: nenhum elemento é VERIFIED. Os perfis das arquibancadas, os setores e os camarotes são estimativas rotuladas. Veja a [matriz de fidelidade](docs/research/fidelity-matrix.md).
  - Os benchmarks de GPU real, de dispositivos físicos e de usabilidade não foram executados.
  - Não há disponibilidade nem preço oficial de ingressos. O app só encaminha ao canal oficial.

## O que existe

| Área | Situação | Onde |
|---|---|---|
| Geometria: contornos por série de Fourier ajustados ao OSM, perfis por nível, fileiras e posições virtuais | Implementado; perfis ESTIMATED | `packages/stadium-core/src/geometry` |
| Referenciais: WGS84 → ENU elipsoidal (ECEF) → frame do campo | Implementado; < 1 mm até 1 km contra Karney | `geometry/frames.ts` |
| Oclusão: BVH própria, visibilidade do gramado, C-value | Implementado; BVH = força bruta (B05) | `analysis/` |
| Sol e sombra (NOAA, fuso America/Sao_Paulo) | Implementado; ≤ 0,05° contra SunCalc | `environment/`, `analysis/shade.ts` |
| Recomendação explicável e grupos contíguos | Implementado; dados ausentes com intervalo (ADR-024) | `planning/` |
| Links compartilháveis versionados | Implementado | `planning/share.ts` |
| App: órbita 360°, planta 2D sincronizada, visão do lugar (sentado/em pé, FOV), comparação, heatmaps, favoritos, preços informados pelo usuário, canal oficial | Implementado | `apps/web` |
| Elementos do estádio (telões, refletores, bancos, escudo, letreiro, camarotes, pinturas) e entorno OSM com relevo | Implementado; posições ESTIMATED | `features`, `context.json` |
| Alternativa sem WebGL, PWA, CSP em produção | Implementado | `apps/web` |
| Torcida, bandeiras, jogadores e áudio | Ilustrativo (não é simulação calibrada) | `apps/web/src/engine/build/match.ts` |
| Relevo LiDAR do GeoSampa | Pipeline pronto; dado não ingerido (download manual, licença não explícita) | `tools/venue-build/lidar` |
| Editor de estádios, comunidade, segundo estádio real, VR/AR, bilheteria | Não implementado | [roadmap](docs/roadmap.md) |

## Como rodar

Requisitos: Node 24 e npm.

```sh
npm install
npm test               # unitários e propriedades (vitest); use sempre o script, não `npx vitest` (ver GAP-06)
npm run typecheck
npm run dev -w @m360/web          # app em desenvolvimento
npm run build -w @m360/web && npm run test:e2e   # E2E (Playwright, Chromium headless)
npm run venue:build    # regenera venue packs e context.json a partir das fontes salvas
npm run bench          # benchmarks do core; exige árvore limpa
```

## Documentação

**Estado atual:**
- [HANDOFF](docs/quality/HANDOFF.md): estado e próximos passos.
- [BUILD_LEDGER](docs/quality/BUILD_LEDGER.md): o que foi feito, ciclo a ciclo.
- [Resposta à auditoria de 2026-12-19](docs/quality/audit-2026-12-19-response.md).
- [Arquitetura implementada](docs/architecture/current-architecture.md).
- [Matriz de fidelidade](docs/research/fidelity-matrix.md).
- [Rastreabilidade](docs/quality/traceability.md).
- [Roadmap](docs/roadmap.md).
- [ADRs da implementação](docs/decisions/adr-log.md).
- [CHANGELOG](CHANGELOG.md).
- [Benchmarks](docs/quality/benchmarks/).

**Planejamento M0** (alvo e requisitos; não descrevem o código):
- [PRD](docs/specifications/prd.md) e [catálogo de UX](docs/specifications/ux-and-feature-catalog.md).
- [Arquitetura-alvo](docs/architecture/architecture.md), [diagramas-alvo](docs/architecture/diagrams.md) e [TDD geométrico](docs/architecture/geometry-and-contracts.md).
- [Protocolo de benchmark](docs/quality/benchmark-protocol.md) e [plano de qualidade](docs/quality/quality-plan.md).
- [Riscos e decisões candidatas](docs/decisions/decisions.md).
- [Discovery](docs/research/benchmark.md), [fontes do Morumbi](docs/research/morumbi-sources.md) e [referências verificadas](docs/research/verified-technical-references.md).

## Princípios

1. Fidelidade geométrica antes de efeitos visuais.
2. Dados reais, estimados e simulados claramente diferenciados (classes VERIFIED…UNKNOWN em cada dado).
3. Performance mobile e acessibilidade desde o início.
4. Sem venda real, reserva ou credencial de acesso sem integração autorizada.
5. Sem prometer assentos marcados em setores de livre ocupação.
6. Um repositório modular, sem backend enquanto não for necessário.

Projeto independente, não oficial, sem afiliação com o São Paulo FC ou operadores de ingresso. O escudo e o letreiro são uma representação própria e simplificada, autorizada pelo dono do projeto só para uso privado e não comercial (ADR-021). Antes de qualquer publicação é preciso revisar marca, licença de código e direitos de dados (OSM: ODbL; GeoSampa: licença não explícita). Este README não concede licença de redistribuição.
