# Matriz de rastreabilidade

Estado em 2026-12-19, commit `28dcbc8` (branch `feat/integral-run`). Os requisitos vêm do [PRD](../specifications/prd.md).

Valores de "Situação":
- **PASS:** há teste automatizado que passou neste commit e cobre o critério.
- **PARCIAL:** cobre só parte do critério.
- **NOT_RUN:** não foi executado.
- **BLOCKED:** depende de algo externo.
- **N/A:** fora do escopo atual.

"Unit" = `npm test` (124 aprovados) e "E2E" = Playwright (20 funcionais e 2 de acessibilidade aprovados; 2 pulados no celular por cobertura equivalente). Os números são das execuções registradas no [BUILD_LEDGER](BUILD_LEDGER.md), ciclo 6.

| Requisito | Caso | Evidência (arquivo › teste) | Situação | Lacuna |
|---|---|---|---|---|
| RF01 exterior/interior e fontes | TC-GEO-01 | `bowl.test.ts` (fileiras monotônicas, posições dentro da envoltória), `frames.test.ts` (projeção vs Karney), `features-context.test.ts`, matriz de fidelidade | PARCIAL | Perfis ESTIMATED; B11 BLOCKED (sem medidas ou fotos calibradas) |
| RF02 órbita, zoom, teclado, toque, níveis | TC-UI-01 | `app.spec.ts` › carrega sem erros; clique no 3D escolhe posição | PARCIAL | Gestos de toque e teclado na órbita sem E2E dedicado |
| RF03 planta 2D sincronizada, sem WebGL | TC-UI-02 | `app.spec.ts` › lista e planta 2D compartilham a seleção; sem WebGL: planta 2D funcional | PASS | — |
| RF04 / RN01–03 IDs, ocupação livre | TC-SEAT-01 | `bowl.test.ts` › ID virtual ida e volta; ID independe de setor/GPU; `app.spec.ts` › Morumbi: grupos só região | PASS (posições virtuais) | Sem numeração real de assentos (não há fonte) |
| RF05 primeira pessoa, FOV, postura | TC-CAM-01 | `analysis.test.ts` › câmera (pose, FOV, postura); `app.spec.ts` › modo assento e Esc | PASS | Comparação com foto real do lugar: NOT_RUN |
| RF06 comparador e métricas | TC-COMP-01 | `analysis.test.ts` › distâncias e ângulos; `app.spec.ts` › link abre a mesma posição (compara) | PARCIAL | Incerteza por métrica ainda não exibida por posição |
| RF07 / RN08 BVH, obstrução, C-value, heatmaps | TC-VIS-01 | `analysis.test.ts` › C-value com oráculo, visibilidade com oráculos; `audit-gaps.test.ts` › BVH = força bruta (inclui malha vazia); B05 PASS | PASS (geometria do modelo) | B11 BLOCKED: validar contra o estádio real |
| RF08 / RN06 recomendação | TC-REC-01 | `environment-planning.test.ts` › recomendação; `audit-gaps.test.ts` › GAP-03 (metamórficos e propriedades); `app.spec.ts` › recomendação | PASS | Análise de sensibilidade interativa não exposta na UI |
| RF09 / RN07 grupos | TC-GROUP-01 | `environment-planning.test.ts` › grupos contíguos (exaustivo); B10 PASS; `app.spec.ts` › venue sintético: grupos | PASS (inventário sintético) | Inventário real inexistente |
| RF10 / RN05 favoritos e links | TC-LINK-01 | `environment-planning.test.ts` › links; `audit-gaps.test.ts` › GAP-05; `app.spec.ts` › favorito persiste; link inválido informa erro | PASS | Histórico opcional não implementado |
| RF11 sol e sombra | TC-SUN-01 | `environment-planning.test.ts` › posição solar vs SunCalc (≤ 0,05°), sombra geométrica | PASS | Sem nuvens nem clima (declarado) |
| RF12 torcida, bandeiras, jogadores, áudio | TC-SIM-01 | `analysis.test.ts` › torcida em pé reduz visibilidade (cenário) | PARCIAL | Efeitos ilustrativos; B06 (GPU real) NOT_RUN |
| RF13 / RN02 / RN04 preços e canal oficial | TC-EVT-01 | `app.spec.ts` › canal oficial com rel seguro; recomendação com preço do usuário; `local.test.ts` › GAP-04 | PARCIAL | Partidas e preços com fonte autorizada não existem (ADR-016) |
| RF14 portões, acessos, serviços | TC-POI-01 | `bowl.test.ts` › portões OSM 4–6 a leste | PARCIAL | Banheiros, alimentação, rotas acessíveis: sem fonte |
| RF15 comunidade | TC-COMM-01 | — | N/A | M11 |
| RF16 editor | TC-EDIT-01 | — | NOT_RUN | M12 |
| RF17 segundo venue e layouts | TC-VENUE-01 | `contracts.test.ts` › packs versionados válidos (Morumbi e sintético); `app.spec.ts` › venue sintético | PARCIAL | Segundo estádio real |
| RF18 VR/AR/experimental | TC-EXP-01 | — | N/A | M14 |
| RF19 / RN09 sandbox de bilheteria | TC-HOLD-01 | — | N/A | M15; B13 NOT_APPLICABLE |
| RF20 integração autorizada | TC-INT-01 | — | N/A | Fora do MVP |
| RN10 / RNF04 / RNF05 direitos, dados, segurança | TC-SEC-01 | `npm audit` 0; CSP de produção (ADR-015); `data-licensing.test.ts`; `contracts.test.ts` › JSON não estruturado; `environment-planning.test.ts` › entradas malformadas | PARCIAL | Revisão de segurança completa e revisão de marca antes de publicar |
| RNF01 performance | TC-PERF-01 | `docs/quality/benchmarks/core-2026-12-19-28dcbc8.json` (B05, B10) | PARCIAL | B01–B04, B06–B09 NOT_RUN (GPU real) |
| RNF02 / RNF03 acessibilidade e robustez | TC-A11Y-01 | `a11y.spec.ts` (axe WCAG A/AA, 7 abas, desktop e celular); fallback sem WebGL; tratamento de perda de contexto no renderer; `client.test.ts` (falha do worker) | PARCIAL | Leitor de tela real; teste E2E de perda de contexto |
| RNF06 / RNF07 determinismo, pt-BR, responsividade | TC-QUAL-01 | `bowl.test.ts` › determinismo; `venue:build` determinístico (saída idêntica byte a byte, ciclo 5); E2E desktop e celular | PASS | i18n não implementado (só pt-BR) |

Regra: um vínculo só vale com evidência executada. A falta de medida não conta como PASS.
