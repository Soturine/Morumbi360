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
