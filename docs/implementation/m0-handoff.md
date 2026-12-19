# Handoff para agente de desenvolvimento

> **Estado (2026-12-19):** handoff do M0, histórico. O handoff atual é [docs/quality/HANDOFF.md](../quality/HANDOFF.md).
Status do repositório: somente documentação. Não iniciar implementação de todos os módulos de uma vez. Fonte de verdade: README, PRD, decisões e roadmap M0–M15; catálogo de features complementa RF; diagramas e TDD são candidatos.

## Missão M0
1. Ler sistematicamente todos os documentos e reconciliar ambiguidades; produzir inventário e matriz de cobertura.
2. Verificar fontes do estádio, procurar plantas/cortes atuais e licenças; registrar o que é inacessível e não inventar medidas.
3. Auditar referências externas conforme benchmark/comparison-matrix; inspecionar manifests, arquitetura, licença e código permitido; executar somente ambientes isolados e autorizados. Registrar resultados ou blockers.
4. Verificar skills instaladas e suas versões; usar PBD para consolidar PRD/TDD, decisões, riscos e requisitos. Não exigir subagentes nem alegar execução inexistente; se ferramenta indisponível, documentar fallback e gap.
5. Definir recorte inicial, critérios de aceite, arquitetura de dados, matriz de dispositivos e orçamento gráfico; propor ADRs e priorizar.
6. Executar spikes mínimos no M1 somente após gates aplicáveis: fixture sintética, coordenadas/IDs, renderer/instancing, 2D fallback e pipeline GLB. Não incorporar assets sem licença. Não construir backend, checkout real ou comunidade no MVP.
7. Usar FTD/FTE/Assertiva/Derivanta/VozNativa conforme qualidade documentada; guardar evidência real de cada execução, limitações, comandos, versões, commits, resultados e dogfood gaps.

## Entregáveis e gates M0
- Inventário fontes com provenance, incerteza e licença; ≥1 recorte viável ou blocker explícito.
- Benchmark de concorrentes documentado com evidência e matriz atualizada; resultados reais separados dos declarados.
- PRD/TDD/ADRs revisados, rastreabilidade completa e backlog priorizado.
- Plano de validação geométrica e UX/performance com critérios mensuráveis.
- Relatório de riscos e decisão GO/NO-GO para o recorte (não declarar o estádio inteiro validado).
- Revisão humana antes de licença, publicação, uso de marca, despesas ou integração externa.

## Política de entrega
Commits claros sem coautor artificial, preservar main e histórico, testes locais; CI conforme orçamento e política do projeto. Não criar dezenas de packages vazios, não usar mocks como prova de produção, não inventar benchmark ou resultado de teste. Documentar alterações e atualizar README/roadmap. Se a fase for bloqueada por fonte ou licença, continuar com fixture sintética claramente rotulada quando viável e manter limitação visível.
