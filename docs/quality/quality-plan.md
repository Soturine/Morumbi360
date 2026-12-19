# Qualidade, evidências e dogfood

> **Estado (2026-12-19):** plano do M0. A execução real está no [BUILD_LEDGER](BUILD_LEDGER.md) e na [rastreabilidade](traceability.md).

## Fluxo
PBD (discovery, PRD e arquitetura) → FTD (rastreabilidade e casos) → implementação → FTE (execução) → Assertiva (auditoria código/testes, mutation quando aplicável) → Derivanta (evals, baseline/diff, regressões, gates) → VozNativa (documentação PT-BR) → release. Verificar versões, capacidades e disponibilidade efetiva das skills antes de executar; não afirmar uso/resultado sem logs. Avaliar lacunas de testes gráficos e devolver melhorias aos respectivos projetos.

## Estratégia
| Tipo | Casos |
|---|---|
| Unitários/property-based | coordenadas, ângulos, distâncias, IDs únicos, limites, contiguidade, determinismo, normalização, pesos e dados ausentes |
| Geometria | fileiras sem sobreposição, degraus e alturas, assento dentro do bloco, transformações, capacidade e fontes |
| Visibilidade | fixtures com obstáculos conhecidos, C-value analítico, raios finitos, campo aberto, convergência e erro |
| Integração | seleção 2D/3D, ID/pose da câmera, schema e versão, links, workers, cache e assets |
| E2E | desktop/mobile, fluxo completo, comparador, favoritos, grupos, fallback, compra oficial |
| Visual | screenshots com câmera/seed/tempo fixos, tolerâncias justificadas por GPU; revisão humana |
| Performance | FPS/frame times P50/P95, memória, GPU/draw calls, startup, seleção, rede, descarte, mobile real |
| Acessibilidade | teclado, foco, contraste, leitor de tela, reduced motion, fallback textual, áudio |
| Robustez | WebGL context loss, falha de asset, JSON inválido, offline, dispositivo fraco |
| Segurança | dependências, CSP, URLs, dados sensíveis, licenças, upload/moderação futura |
| Sandbox | dupla reserva, hold TTL, corrida, idempotência, QR inválido em mundo real |

Metas candidatas: 60 FPS desktop, 30 FPS mobile, 3s para primeira experiência utilizável e 100ms feedback de seleção. Fixar dispositivos (incluindo Android intermediário), navegadores, rede, versão, resolução, cenários, warm/cold cache, duração e orçamento antes de avaliar. Não usar números fictícios como benchmark.

## Evidência
Matriz RF/RN/RNF→caso→teste→resultado→artefato; manifests, commit SHA, seed, ambiente, timestamps, logs e screenshots; relatório de precisão por setor, fonte e erro. Testes determinísticos não substituem validação em estádio. Baseline sintética e comparação com fotografia calibrada/autorizada. Medir tarefas 2D vs 3D (tempo, sucesso, abandono, confiança) com consentimento; sem prometer aumento de conversão.
CI preferencialmente em merge, execução local antes de push; ajustar à política e orçamento do repo. Vitest, Playwright, ESLint, StrykerJS conforme adequação. Não adicionar coautoria artificial a commits. Nenhuma auditoria, CI ou execução foi realizada neste planejamento.
