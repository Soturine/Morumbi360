# Roadmap

Estado em 2026-12-19, commit de referência `28dcbc8` (branch `feat/integral-run`).

Escala usada aqui:
- **Concluído:** gate atendido com evidência.
- **Avançado:** núcleo implementado e testado, com lacunas conhecidas.
- **Parcial:** parte do escopo implementada.
- **Pendente:** não iniciado.
- **Bloqueado:** depende de algo externo.

Nenhum marco é "concluído": todos ainda têm gates sem evidência, como GPU real, dispositivos físicos ou validação externa de fidelidade.

| Marco | Escopo | Situação | Evidência | Falta para o gate |
|---|---|---|---|---|
| M0 | Discovery, fontes, PRD, ADRs, riscos | Avançado | `docs/research`, `docs/specifications`, PR #1 integrada | Licença do código; plantas oficiais (pedido à FAU-USP/clube) |
| M1 | Fundação: workspace, contratos, fixture sintética, testes matemáticos | Avançado | Contratos Zod 1.1.0, venue sintético, 124 unitários | CI remoto não configurado |
| M2 | Modelo do Morumbi: perfis, campo, exterior/interior, níveis | Parcial | Contornos OSM (RMSE 0,2 m de ajuste), fachada, relevo SRTM | Perfis ESTIMATED (±4 m); B11 BLOCKED por falta de medidas/fotos calibradas |
| M3 | Setores, fileiras, posições, câmeras, ocupação | Parcial | IDs virtuais estáveis, invariantes testados | Limites angulares dos setores estimados; sem numeração real de assentos |
| M4 | UX: órbita, 2D, toque, transições, acessibilidade, fallback | Avançado | E2E 20 + axe 2 (desktop e celular) | Leitor de tela real; teclado em todo o fluxo; dispositivos físicos |
| M5 | Comparador, métricas, raycasting, heatmaps, recomendação | Avançado, com lacunas | B05 PASS, oráculos analíticos, GAP-03 corrigido | Validação das métricas com fotos reais autorizadas |
| M6 | Ambiente: luz, sol, sombra, torcida, áudio | Parcial | Sol ≤ 0,05° contra SunCalc; sombra geométrica | Torcida e jogadores ilustrativos; orçamento de performance em GPU real (B06) |
| M7 | Planejamento: preços com fonte, favoritos, links, canal oficial | Parcial | Favoritos e links (E2E); preços só do usuário (ADR-016) | Partidas e preços com fonte autorizada; acessos sem posição |
| M8 | Grupos | Parcial | B10 PASS em inventário sintético | Sem inventário real (só região no Morumbi) |
| M9 | Qualificação | Parcial | npm audit 0; axe 0; auditoria externa respondida; benchmarks em árvore limpa; PR #2 (rascunho) | B01–B04 e B06–B09 em GPU real; usabilidade (B12); revisão de segurança completa |
| M10 | Versão pública | Pendente | — | Decisão do dono, revisão de direitos (marca, ODbL, GeoSampa) e gates do M9 |
| M11 | Comunidade | Pendente | — | Backend, moderação e LGPD |
| M12 | Editor/CLI de venue packs | Pendente | `tools/venue-build` (scripts por estádio) | CLI genérica de validação, importação e exportação |
| M13 | Segundo estádio e eventos | Parcial (preparado) | Venue sintético roda no mesmo motor | Segundo estádio real com fontes; layouts de show |
| M14 | Fotogrametria, 3DGS, VR/AR | Pendente | — | Dados, licenças e orçamento |
| M15 | Sandbox ou integração de bilheteria | Pendente | B13 NOT_APPLICABLE | Decisão do dono; sem pagamento real nem QR válido |

Próximos passos estão no [HANDOFF](quality/HANDOFF.md). Não há datas nem custos garantidos.
