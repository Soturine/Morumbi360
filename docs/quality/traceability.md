# Matriz inicial de rastreabilidade
Planejamento, não execução. Cada RF tem subitens e aceite em [catálogo](../specifications/ux-and-feature-catalog.md); FTD deve expandir em casos positivos, negativos, bordas e não funcionais. IDs abaixo são sementes, não contagem de testes executados.

| Requisito | Caso inicial | Evidência esperada | Marco |
|---|---|---|---|
| RF01 | TC-GEO-01 validar recorte, fontes e medidas | relatório de geometria | M2 |
| RF02 | TC-UI-01 órbita/zoom/teclado/toque | E2E e captura | M4 |
| RF03 | TC-UI-02 sincronização e fallback | E2E sem WebGL | M4 |
| RF04 / RN01–03 | TC-SEAT-01 IDs, corredor, ocupação | testes invariantes e E2E | M3 |
| RF05 | TC-CAM-01 pose, FOV, postura | fixture e screenshot | M3/M4 |
| RF06 | TC-COMP-01 perspectiva/metros/ângulos | unitários e visual | M5 |
| RF07 / RN08 | TC-VIS-01 obstruções e C-value | fixtures analíticas B05/B11 | M5 |
| RF08 / RN06 | TC-REC-01 orçamento/pesos/ausência | unitário e E2E | M5 |
| RF09 / RN07 | TC-GROUP-01 contiguidade e sem solução | property-based B10 | M8 |
| RF10 / RN05 | TC-LINK-01 versão e reload | E2E/cache | M7 |
| RF11 | TC-SUN-01 posição solar e sombra | referência e fixture | M6 |
| RF12 | TC-SIM-01 seed, pausa, mute, LOD | screenshot e B06 | M6 |
| RF13 / RN02/RN04 | TC-EVT-01 preço com fonte, desconhecido, link oficial | fixture e E2E | M7 |
| RF14 | TC-POI-01 acessos e fonte | grafo e revisão | M7 |
| RF15 | TC-COMM-01 licença, denúncia, moderação | integração | M11 |
| RF16 | TC-EDIT-01 round-trip e validação | schema e integração | M12 |
| RF17 | TC-VENUE-01 segundo layout/venue sem fork | integração | M13 |
| RF18 | TC-EXP-01 isolamento e fallback | relatório experimental | M14 |
| RF19 / RN09 | TC-HOLD-01 concorrência/TTL/QR demo | B13 | M15 |
| RF20 | TC-INT-01 contrato autorizado | homologação do operador | M15 |
| RN10/RNF04/RNF05 | TC-SEC-01 direitos, dados, CSP e dependências | relatório e revisão | M9 |
| RNF01 | TC-PERF-01 B01–B14 aplicáveis | raw samples e gates | M1/M9 |
| RNF02/RNF03 | TC-A11Y-01 teclado/fallback/context loss | auditoria e E2E | M4/M9 |
| RNF06/RNF07 | TC-QUAL-01 determinismo, pt-BR e responsividade | manifests e testes | M9 |

Todos NOT RUN. Um caso pode cobrir múltiplos requisitos, mas cada vínculo exige evidência. Critérios de aceite e testes devem estar independentes da implementação. Fluxo: manifest de requisitos → FTD → FTE → execução real → Assertiva → Derivanta → relatório; não fabricar saída de ferramenta indisponível. Manter gates por fase, com bloqueios e waivers justificados.
