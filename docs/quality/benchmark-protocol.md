# Protocolo de benchmarks e validação

> **Estado (2026-12-25):** resultados brutos em [benchmarks/](benchmarks/).

| ID | Situação | Resultado |
|---|---|---|
| B05, B10 | PASS | Node, commit `28dcbc8` |
| B02 | PASS nas duas | p95 em alta, média e baixa: 4,9 / 4,4 / 4,0 ms na RTX 3050; 15,2 / 14,3 / 12,5 ms na Radeon integrada (meta: 16,7 ms). De perto (250, 170 e 90 m): até 5,2 ms na RTX; na Radeon, 15,9 / 16,3 / 16,0 ms na alta e 16,4 / 15,5 / 13,7 ms na média |
| B03 | PASS nas duas | p95 de 21,7 ms e 44,7 ms (meta: 100 ms) |
| B04 | PASS nas duas | mediana a frio de 1,6 a 1,7 s (meta: 3 s). A primeira abertura do navegador leva de 4,6 a 5,8 s |
| B06 | PASS nas duas | pior p95 na qualidade média: 4,8 ms e 14,7 ms; estádio cheio na qualidade alta: 4,6 ms e 14,1 ms |
| B07 | INCONCLUSIVE | sem meta acordada; mapa de calor completo em 4,6 a 5,1 s (mediana), link de comparação em 2,2 a 2,4 s |
| B09 | Coberto por E2E | perda de contexto WebGL |
| B01, B12 | NOT_RUN | B12 exige participantes |
| B08, B11 | BLOCKED | celular físico; fotos calibradas |
| B13, B14 | NOT_APPLICABLE | — |

B02 a B07: Ryzen 5 7535HS, 1920×1080, Chromium sem interface, 1 pixel por ponto, commit `f410787`. A Radeon foi medida duas vezes (`f410787` e `65ee7f9`, mesmo código) e a tabela traz o pior valor das duas. Outros programas usavam de 18% a 28% da CPU; a carga de cada rodada está no arquivo.

**Folga na Radeon.** As duas rodadas passaram nos 17 cenários de quadro, mas a folga no p95 é pequena de perto: 0,3 a 0,8 ms. A mediana é estável, de 10 a 13 ms; o p95 varia de 1 a 3 ms com o que mais roda na máquina, então com outro programa pesado aberto parte dos quadros passa da meta. Acima de 1080p há mais pixels por quadro, e isso não foi medido. Antes da ADR-045 (`8c27a99`), a órbita na qualidade alta dava 17,9 ms; antes da ADR-044 (`c1e3b2c`), a da qualidade média dava 18,3 ms.

**Não compare direto com as rodadas de `08663d7`.** Elas não registraram a carga da máquina, e até o mapa de calor, que não mudou de código, foi duas vezes mais lento nelas. O ganho da ADR-041 foi medido à parte, na mesma sessão: de 26,4 para cerca de 20 ms por quadro na Radeon.

## Cenários reproduzíveis
| ID | Cenário | Variáveis fixas | Métrica / meta candidata |
|---|---|---|---|
| B01 | 1k/10k/30k/60k/70k instâncias sintéticas | mesma geometria, materiais, câmera, DPR | FPS/frame time, draw calls, memória |
| B02 | Vista orbital exterior e interior | trajetória 30s, seed | P50/P95/P99 frame time, dropped frames |
| B03 | Seleção e transição | 100 IDs fixos, 2D/3D | feedback P95 ≤100ms, pose correta |
| B04 | Startup frio/quente | cache, rede, CPU, build | primeira experiência utilizável ≤3s no perfil acordado |
| B05 | Raycasting | 100/1k/10k amostras, cena e obstáculos | tempo, convergência, erro e responsividade |
| B06 | Torcida e iluminação | densidades 0/25/50/100%, dia/noite | orçamento de frame; degradação adaptativa |
| B07 | Comparador e heatmap | 2 painéis/100 seleções, cache | FPS, latência, memória |
| B08 | Mobile térmico | sessão 10–15 min | FPS sustentado, temperatura quando acessível, bateria |
| B09 | Robustez | context loss, falha asset, offline | fallback, recuperação, sem corrupção |
| B10 | Grupo/recomendação | 70k posições e restrições fixas | latência e resultado correto |
| B11 | Validação geométrica | fotos calibradas e medidas verificadas | RMSE, erro P95, desvio angular e cobertura |
| B12 | UX 2D vs 3D | tarefas contrabalançadas, participantes consentidos | tempo, sucesso, abandono, confiança |
| B13 | Sandbox futuro | concorrência e TTL definidos | dupla reserva = 0, P95, erros |
| B14 | Assets | GLB cru e comprimido | bytes, decode, tempo e fidelidade |

## Procedimento
1. Definir commit, lockfile, versão dos packs, seed, câmera, viewport, DPR, qualidade, build de produção, hardware/GPU/OS/browser, rede, temperatura e carga.
2. Proposta inicial: desktop 1080p com GPU dedicada e integrada; Android intermediário real (incluindo Motorola Edge 30 Fusion se disponível), iOS/Safari e fallback sem WebGL; perfis de rede documentados. Emulação não substitui dispositivo.
3. Warmup 10s, medir 30s por cenário gráfico, pelo menos 5 repetições independentes; startup frio limpar cache e service worker; não misturar frio/quente. Registrar mediana, P95/P99 e variância; repetições adicionais se ruído alto.
4. Capturar requestAnimationFrame frame intervals, long tasks, marcas Performance API, renderer.info draw calls/triangles, assets bytes e memória quando suportada. Não inferir memória GPU exata de JS heap. 60 FPS desktop ≈16,7ms/frame, 30 FPS mobile ≈33,3ms/frame; confirmar metas e qualidade antes de gate.
5. Definir primeira experiência utilizável como mapa/viewport interativo e seleção funcional; não apenas primeira pintura. Latência seleção da entrada até feedback visual; medir separadamente transição completa.
6. Salvar raw samples e resumo JSON/CSV, screenshots, traces, logs, falhas e limitações; baseline versionada, comparar mesmas condições. Regressão candidata >10% em P95 exige investigação; não mascarar instabilidade. Gate absoluto e relativo definidos após baseline.
7. Avaliar instancing vs objetos individuais, LOD, BVH vs raycast ingênuo, compressão, workers, render on demand e qualidade adaptativa isoladamente. Abortar teste com risco térmico/dispositivo instável. Não declarar ganho até medir.

## Resultado padrão
```json
{
  "benchmarkId": "B01",
  "status": "NOT_RUN",
  "commit": null,
  "venueVersion": null,
  "environment": null,
  "scenario": null,
  "samples": [],
  "p50": null,
  "p95": null,
  "p99": null,
  "unit": null,
  "threshold": null,
  "evidence": [],
  "limitations": []
}
```
Status: NOT_RUN, PASS, FAIL, BLOCKED, INCONCLUSIVE. Falta de medida não é PASS.

## Precisão e testes visuais
Fotos de pontos conhecidos, licença, data, pose e calibração; pontos de controle e validação independentes. Erro de reprojeção pixel e erro dimensional SI separados. Não calibrar e validar com as mesmas fotos apenas. Relatar cobertura de setores, estimativas e alterações do estádio. Screenshots determinísticos com câmera, viewport, seed, luz e animação fixos; baseline por plataforma; revisão humana quando há diferenças GPU. Playwright [visual comparisons](https://playwright.dev/docs/test-snapshots). Teste de screenshot não comprova precisão do modelo.

## UX
Comparar 2D, 3D opcional e fluxo combinado; tarefas: achar setor por orçamento, comparar, grupo e localizar link oficial. Medir tempo, taxa de conclusão, erros, abandono e percepção, sem simular compra real como se fosse produção. Amostra, método, ordem e limitações registrados. Não prometer conversão/upsell antes de estudo autorizado.
