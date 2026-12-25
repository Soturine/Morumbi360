# Matriz de rastreabilidade

Estado em 2026-12-24, na `main` em `37f8aef` (PR #5). Os requisitos vêm do [PRD](../specifications/prd.md).

Valores de "Situação":
- **PASS:** há teste automatizado que passou neste commit e cobre o critério.
- **PARCIAL:** cobre só parte do critério.
- **NOT_RUN:** não foi executado.
- **BLOCKED:** depende de algo externo.
- **N/A:** fora do escopo atual.

"Unit" = `npm test` (218 aprovados) e "E2E" = Playwright em desktop e celular (resultado do ciclo 12 no [BUILD_LEDGER](BUILD_LEDGER.md)).

| Requisito | Caso | Evidência (arquivo › teste) | Situação | Lacuna |
|---|---|---|---|---|
| RF01 exterior/interior e fontes | TC-GEO-01 | `bowl.test.ts` (fileiras monotônicas, posições dentro da envoltória), `frames.test.ts` (projeção vs Karney), `features-context.test.ts`, matriz de fidelidade | PARCIAL | Perfis ESTIMATED; B11 BLOCKED (sem medidas ou fotos calibradas) |
| RF02 órbita, zoom, teclado, toque, níveis | TC-UI-01 | `app.spec.ts` › carrega sem erros; clique no 3D escolhe posição; órbita pelo teclado (setas e +/−); gestos de toque com eventos reais de toque via CDP no Pixel 7 emulado (um dedo gira e inclina, pinça aproxima e afasta sem girar) | PASS | Toque emulado no Chromium; falta conferir em aparelho físico |
| RF03 planta 2D sincronizada, sem WebGL | TC-UI-02 | `app.spec.ts` › lista e planta 2D compartilham a seleção; sem WebGL: planta 2D funcional | PASS | — |
| RF04 / RN01–03 IDs, ocupação livre | TC-SEAT-01 | `bowl.test.ts` › ID virtual ida e volta; ID independe de setor/GPU; `app.spec.ts` › Morumbi: grupos só região | PASS (posições virtuais) | Sem numeração real de assentos (não há fonte) |
| RF05 primeira pessoa, FOV, postura | TC-CAM-01 | `analysis.test.ts` › câmera (pose, FOV, postura); `app.spec.ts` › modo assento e Esc | PASS | Comparação com foto real do lugar: NOT_RUN |
| RF06 comparador e métricas | TC-COMP-01 | `analysis.test.ts` › distâncias e ângulos; `app.spec.ts` › link abre a mesma posição; ver de um setor (texto de incerteza); comparação com dois lugares e link de comparação; `occluders.test.ts` (faixa do campo visível) | PASS (distâncias, altura e campo visível) | O C-value não tem margem calculada |
| RF07 / RN08 BVH, obstrução, C-value, heatmaps | TC-VIS-01 | `analysis.test.ts` › C-value com oráculo, visibilidade com oráculos; `audit-gaps.test.ts` › BVH = força bruta (inclui malha vazia); B05 PASS | PASS (geometria do modelo) | B11 BLOCKED: validar contra o estádio real |
| RF08 / RN06 recomendação | TC-REC-01 | `environment-planning.test.ts` › recomendação; `audit-gaps.test.ts` › GAP-03 (metamórficos e propriedades); `sensitivity.test.ts` (robustez do 1º lugar, com propriedade); `app.spec.ts` › recomendação (nota de robustez) | PASS | — |
| RF09 / RN07 grupos | TC-GROUP-01 | `environment-planning.test.ts` › grupos contíguos (exaustivo); B10 PASS; `app.spec.ts` › venue sintético: grupos | PASS (inventário sintético) | Inventário real inexistente |
| RF10 / RN05 favoritos, histórico e links | TC-LINK-01 | `environment-planning.test.ts` › links; `audit-gaps.test.ts` › GAP-05; `local.test.ts` › RF10 histórico; `app.spec.ts` › favorito persiste; histórico opcional; link inválido informa erro | PASS | — |
| RF11 sol e sombra | TC-SUN-01 | `environment-planning.test.ts` › posição solar vs SunCalc (≤ 0,05°), sombra geométrica; `app.spec.ts` › linha do tempo de sol e sombra (RF11.2) | PASS | Sem clima real: as nuvens são ilustrativas e não entram no cálculo (declarado) |
| RF12 torcida, bandeiras, jogadores, placar, áudio | TC-SIM-01 | `analysis.test.ts` › torcida em pé reduz visibilidade; `sky.test.ts` (nuvens determinísticas); `features.spec.ts` › capturas de jogo noturno, placas e telão | PARCIAL | Efeitos ilustrativos; placar genérico |
| RF13 / RN02 / RN04 preços e canal oficial | TC-EVT-01 | `app.spec.ts` › canal oficial com rel seguro; recomendação com preço do usuário; `local.test.ts` › GAP-04 | PARCIAL | Partidas e preços com fonte autorizada não existem (ADR-016) |
| RF14 portões, acessos, serviços | TC-POI-01 | `bowl.test.ts` › portões OSM 4–6 a leste; `gates.test.ts` (logradouros, trechos de rua, Portão 12) | PARCIAL | Posição dos portões 2/15/16/18; banheiros, alimentação e rotas acessíveis sem fonte |
| RF15 comunidade | TC-COMM-01 | — | N/A | M11 |
| RF16 editor | TC-EDIT-01 | `pack-edit.test.ts` (edição, evidência, histórico, ida e volta); `app.spec.ts` › editor de medidas; `validate.test.ts` › CLI `venue:validate`; `pack-import.test.ts` › orçamento (tamanho, números, níveis, fileiras, raio, campo), JSON quebrado e fundo, propriedade "nunca lança"; `app.spec.ts` › pack importado carrega, arquivo inválido é recusado, link bloqueado, volta ao Morumbi | PARCIAL | Importação e exportação prontas; edição visual pendente (M12) |
| RF17 segundo venue e layouts | TC-VENUE-01 | `contracts.test.ts` › packs versionados válidos (Morumbi e sintético); `app.spec.ts` › venue sintético | PARCIAL | Segundo estádio real |
| RF18 VR/AR/experimental | TC-EXP-01 | — | N/A | M14 |
| RF19 / RN09 sandbox de bilheteria | TC-HOLD-01 | — | N/A | M15; B13 NOT_APPLICABLE |
| RF20 integração autorizada | TC-INT-01 | — | N/A | Fora do MVP |
| RN10 / RNF04 / RNF05 direitos, dados, segurança | TC-SEC-01 | `npm audit` 0; CSP de produção (ADR-015); `data-licensing.test.ts`; `contracts.test.ts` › JSON não estruturado; `environment-planning.test.ts` › entradas malformadas; revisão das entradas do ciclo 11 ([relatório](security-review-inputs-2026-12-20.md)): `security.test.ts` e `share-security.test.ts` | PARCIAL | Revisão de marca e de licenças antes de publicar; teste de intrusão por terceiros |
| RNF01 performance | TC-PERF-01 | [benchmarks](benchmark-protocol.md): B05 e B10 PASS; B02, B03, B04 e B06 PASS na RTX 3050 e, na qualidade média, na Radeon integrada; `render-cost.test.ts` | PARCIAL | Qualidade alta em GPU integrada (B02); B08 (celular físico) BLOCKED |
| RNF02 / RNF03 acessibilidade e robustez | TC-A11Y-01 | `a11y.spec.ts` (axe WCAG A/AA, 7 abas, desktop e celular, temas claro e escuro); fallback sem WebGL; `app.spec.ts` › perda do contexto WebGL (aviso aparece e some); `client.test.ts` (falha do worker) | PARCIAL | Leitor de tela real |
| RNF06 / RNF07 determinismo, pt-BR, responsividade | TC-QUAL-01 | `bowl.test.ts` › determinismo; `venue:build` determinístico (saída idêntica byte a byte, ciclo 5); E2E desktop e celular ; `i18n.test.ts` (nenhuma frase sem tradução); `app.spec.ts` › idioma, 320 px | PASS | Dados do estádio só em português |

Regra: um vínculo só vale com evidência executada. A falta de medida não conta como PASS.
