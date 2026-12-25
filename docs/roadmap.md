# Roadmap

Estado em 2026-12-24, na `main` em `37f8aef` (PR #5), versão candidata `0.2.0-rc.1`.

Escala usada aqui:
- **Concluído:** gate atendido com evidência.
- **Avançado:** núcleo implementado e testado, com lacunas conhecidas.
- **Parcial:** parte do escopo implementada.
- **Pendente:** não iniciado.
- **Bloqueado:** depende de algo externo.

Nenhum marco é "concluído": todos ainda têm gates sem evidência, como dispositivos físicos ou validação externa de fidelidade.

| Marco | Escopo | Situação | Evidência | Falta para o gate |
|---|---|---|---|---|
| M0 | Discovery, fontes, PRD, ADRs, riscos | Avançado | `docs/research`, `docs/specifications`, PR #1 e PR #2 integradas | Licença do código; plantas oficiais (pedido à FAU-USP/clube) |
| M1 | Fundação: workspace, contratos, fixture sintética, testes matemáticos | Avançado | Contratos Zod 1.1.0, venue sintético, mais de 200 unitários; CI em PR para a `main` | — |
| M2 | Modelo do Morumbi: perfis, campo, exterior/interior, níveis | Avançado | Contornos OSM (RMSE 0,2 m); relevo, perfis do térreo e do superior, interior, treliças, telões, postes, prédios e árvores medidos no LiDAR 2020 do GeoSampa (ADR-028/029) | Perfil do intermediário estimado; B11 (comparação com fotos calibradas) BLOCKED |
| M3 | Setores, fileiras, posições, câmeras, ocupação | Parcial | IDs virtuais estáveis, invariantes testados | Limites angulares dos setores estimados; sem numeração real de assentos |
| M4 | UX: órbita, 2D, toque, transições, acessibilidade, fallback | Avançado | E2E em desktop e celular, axe, órbita pelo teclado, gestos de toque (um dedo e pinça) e perda de contexto WebGL testados; interface em português e inglês, temas claro e escuro, 320 px | Leitor de tela real; dispositivos físicos |
| M5 | Comparador, métricas, raycasting, heatmaps, recomendação | Avançado, com lacunas | B05 PASS, oráculos analíticos, GAP-03 corrigido, incerteza por métrica na tela; bancos, placas e telões contam como obstáculo | Validação das métricas com fotos reais autorizadas |
| M6 | Ambiente: luz, sol, sombra, torcida, áudio | Avançado | Sol ≤ 0,05° contra SunCalc; sombra geométrica; linha do tempo de sol e sombra; jogo noturno e nuvens ilustrativos | Torcida e jogadores ilustrativos; 60 qps em GPU integrada (B06) |
| M7 | Planejamento: preços com fonte, favoritos, links, canal oficial | Parcial | Favoritos, histórico opcional e links (E2E); preços só do usuário (ADR-016); portões com logradouro | Partidas e preços com fonte autorizada; posição de 4 portões |
| M8 | Grupos | Parcial | B10 PASS em inventário sintético | Sem inventário real (só região no Morumbi) |
| M9 | Qualificação | Parcial | npm audit 0; axe 0; auditoria externa respondida; benchmarks em GPU real; CI com E2E completo aprovado na PR #5 | 60 qps em GPU integrada; celular físico (B08); usabilidade (B12); revisão de segurança completa |
| M10 | Versão pública | Parcial | `DATA_LICENSES.md`, [demonstração pública](https://soturine.github.io/Morumbi360/) (`demo.yml`, 2026-12-25) | Decisão do dono sobre a licença do código; gates do M9. Marca e licenças de dados revisadas (ADR-030, ADR-031); demonstração no ar, atualizada só por disparo manual |
| M11 | Comunidade | Pendente | — | Backend, moderação e LGPD |
| M12 | Editor/CLI de venue packs | Parcial | `npm run venue:validate -- <arquivo|pasta>` valida qualquer pack e resume a evidência por classe; o app importa um pack de arquivo (só no navegador, mesmo schema, orçamento de tamanho e geometria) e exporta o pack em uso; editor das medidas das arquibancadas com desfazer (testados, unitário e E2E) | Editar contornos e setores |
| M13 | Segundo estádio e eventos | Parcial (preparado) | Venue sintético roda no mesmo motor | Segundo estádio real com fontes; layouts de show |
| M14 | Fotogrametria, 3DGS, VR/AR | Pendente | — | Dados, licenças e orçamento |
| M15 | Sandbox ou integração de bilheteria | Pendente | B13 NOT_APPLICABLE | Decisão do dono; sem pagamento real nem QR válido |

## Avaliação de M11, M14 e M15 (2026-12-24)

Nenhum dos três entra agora. Os motivos e o que mudaria a decisão:

- **M11, comunidade (fotos, avaliações, correções).** Exige servidor, contas, moderação e tratamento de dados pessoais (LGPD). Hoje o app não tem servidor nem coleta nada, e isso é uma vantagem dele. O primeiro passo barato já existe: exportar o venue pack e enviar uma correção com fonte por PR. Reavaliar se houver uso real e alguém para moderar.
- **M14, fotogrametria, 3D Gaussian Splatting e VR/AR.** Fotogrametria e splatting dependem de fotos autorizadas do interior, que não existem. O resultado seria uma imagem mais realista, sem melhorar as medidas de visão. O VR precisa de quadros estáveis em dois olhos, e a GPU integrada ainda fica abaixo de 60 quadros por segundo em uma tela. Reavaliar com fotos licenciadas ou com um visitante autorizado a fotografar.
- **M15, simulação ou integração de bilheteria.** Uma integração real exige contrato com o clube ou com a operadora. Uma simulação com ingressos fictícios poderia ser confundida com venda real e não ajuda a escolher lugar. O app mantém só o link para o canal oficial.

Próximos passos estão no [HANDOFF](quality/HANDOFF.md). Não há datas nem custos garantidos.
