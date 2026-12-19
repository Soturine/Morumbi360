# Adaptive engineering and evaluation review — Morumbi360

2026-12-15 | Documentary review / PROPOSED / tests NOT_RUN. Scope: README and available quality guidance, open PR metadata, not full source/runtime audit.

## Observed baseline
README: M0 de visualização 3D/360 de estádio com geometria e proveniência.

## Method selection and rationale
Prototipagem, human-centered design, validação geométrica por referências permitidas e experimentação de performance. Contratos/propriedades para coordenadas, seleção e representação 2D; avaliar novas técnicas de rendering conforme dispositivo.

## Candidate qualification scenarios
Comparar linha de visão estimada com referência autorizada; diferenciar medida, inferência e conteúdo ilustrativo. Testar navegação 2D acessível, carregamento em dispositivo de menor capacidade e ausência de geometria.

## Boundaries and next evidence
Não alegar visão oficial, disponibilidade ou preço de assento; sem reprodução não autorizada de ativos. Não afirmar viewer implementado ou calibrado.

## Adaptive lifecycle decision
Before material changes inspect actual code, requirements, tests, decisions and risk. Compare current approach, alternatives (including new ones), hybrid and simplification/no change. Research current primary sources when material; record date/version, evidence, fit, cost and limits. No fixed registry, mandatory TDD or indiscriminate removal of deterministic checks. Audit capability versus essential contract; accept alternate valid solutions; preserve approved criteria/frozen regressions, test benign and negative controls, distinguish actual evidence from mock, qualify the grader. Reassess when evidence changes. Use smallest sufficient process; no new dependencies or universal gate. All scenarios NOT_RUN.

## Research leads (recheck at adoption)
- https://www.w3.org/WAI/test-evaluate/
- https://sigsim.acm.org/conf/pads/2026/blog/artifact-evaluation/

## Worked geometry and navigation qualification (NOT_RUN)

Use only authorized scene/venue references and documented coordinate, projection and viewpoint assumptions. Define an independently known synthetic scene with landmark positions, camera pose and one occluded region; compare rendered viewpoint/geometry and navigation against that reference, reporting errors/tolerance, not claiming an official seat view. Distinguish missing geometry or uncertain viewpoint from confirmed visual access. Compare baseline and candidate at same scene/resolution/device budget; record latency, memory and navigation accessibility separately from geometric fidelity. A visually plausible render is not proof of metric accuracy or actual stadium sightline. Alternative renderer may pass if the intended task and contracts hold. Record reference provenance, permission, fixture and measurement limits; no deployment or actual venue certification. [W3C WAI](https://www.w3.org/WAI/test-evaluate/).

### Auditoria do protocolo de benchmark e validação de geometria (2026-12-15)

Baseline `2dc4f821d109c81a0bf2181f6339ed535dbcb8dc`, 16 blobs, sem runtime identificado. [docs/quality/benchmark-protocol.md](https://github.com/Soturine/Morumbi360/blob/2dc4f821d109c81a0bf2181f6339ed535dbcb8dc/docs/quality/benchmark-protocol.md) já especifica B01–B14, todos NOT RUN, variáveis de ambiente, warmup/repetições, P95/P99, evidência raw, comparação de técnicas isoladas e metas candidatas; geometria usa controle/validação independentes e distingue erro em pixel de dimensão SI. Protocolo prevê UX 2D/3D contrabalançada e proíbe inferir conversão sem estudo. Não duplicar o plano nem transformar metas em gates validados.

**Decisão adaptativa:** antes do primeiro render, fatia pequena de setor sintético com IDs e coordenadas conhecidas; verificar seleção, projeção e transforms com referência analítica, propriedade de consistência 2D/3D e estado após mudança de câmera. Duas estratégias de rendering podem ser equivalentes semanticamente apesar de pixels diferentes; exigir fidelidade geométrica quando medida, não screenshot literal em GPU diferente. Para dados do estádio, preservar proveniência, licença, data, versão e incerteza; não afirmar assento/medida real sem fonte. Comparar instancing, LOD, BVH, compressão e render on demand isoladamente no protocolo já existente; critérios de desempenho e orçamento dependem da baseline medida e qualidade visual, nunca otimizar apenas FPS. Testes de integração/UX para fallback e recuperação; medição em dispositivo real com segurança térmica; nenhum sandbox transacional futuro equivale a compra real. Pesquisar práticas atuais de WebGL/WebGPU, acessibilidade e geometria somente conforme decisão, sem escolher stack fixo. Nenhum benchmark, modelagem, pesquisa de campo ou teste executado; NOT_RUN.

## Adendo de integração (2026-12-19)

Auditoria feita antes da integração à `main`. O documento acima descreve o baseline `2dc4f82`, quando ainda não havia runtime. Esse baseline ficou para trás com a branch `feat/integral-run`. Desde então existem `packages/stadium-core` (contratos Zod, geometria, BVH, métricas e solar), o venue pack do Morumbi derivado do OSM, um venue sintético e `apps/web`.

Como as diretrizes deste documento foram aplicadas, sem mudar seu conteúdo:

| Diretriz | Aplicação concreta | Estado |
|---|---|---|
| Fatia sintética com IDs/coordenadas conhecidos antes do render | `venues/synthetic-oval` + testes de geometria analítica (`packages/stadium-core/test/*`) | executado (vitest) |
| Consistência 2D/3D por propriedade | polígonos da planta e malha 3D derivam da mesma curva/perfil; teste E2E de seleção compartilhada | executado parcialmente |
| Testes diferenciais | BVH própria × força bruta; solar NOAA × suncalc (oráculo só de teste) | executado |
| Distinguir medida, inferência e ilustração | classes de confiança no contrato; perfis das arquibancadas são hipótese H-PROF-1 (ESTIMATED) | aplicado |
| Não otimizar só FPS | benchmarks B01–B14 seguem `docs/quality/benchmark-protocol.md`; medições headless com renderizador por software são rotuladas INCONCLUSIVE | em andamento |

Permanecem válidas as fronteiras de não alegar visão oficial, preço ou disponibilidade e de não usar ativos sem direitos. Os cenários deste documento que não foram executados continuam NOT_RUN. O rastro de evidências fica em `docs/quality/BUILD_LEDGER.md` (branch de implementação).
