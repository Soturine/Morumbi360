# PRD — Morumbi360

> **Estado (2026-12-20):** requisitos do M0, ainda válidos como alvo. Implementados com evidência: RF01–RF11 (RF06 com incerteza por métrica, RF10 com histórico opcional, RF11.2 com linha do tempo de sol e sombra), RF12 como ilustração, RF13/RF14 parciais. RF15, RF18–RF20 continuam fora do escopo atual. A situação de cada requisito está na [rastreabilidade](../quality/traceability.md).

## Objetivo e público
Torcedores, famílias, grupos, visitantes e pessoas com necessidades de acessibilidade. Reduzir incerteza sobre perspectiva e planejamento antes da compra, sem adicionar etapas obrigatórias à bilheteria. Produto gratuito inicialmente, independente, mobile-first, desktop e PWA, sem conta no MVP.

## Requisitos funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF01 | Exterior/interior reconhecíveis e fontes da geometria | P0 |
| RF02 | Órbita 360°, zoom, toque, teclado, reset, seleção de níveis e setores | P0 |
| RF03 | Planta 2D sincronizada, alternativa sem WebGL, ocultação de níveis | P0 |
| RF04 | Setor/bloco/fileira/posição e busca por identificador quando documentado; livre ocupação diferenciada | P0 |
| RF05 | Câmera em primeira pessoa e transições suaves, altura dos olhos, FOV explícito, modo sentado/em pé | P0 |
| RF06 | Comparador lado a lado, distância ao centro/gols, ângulos, visibilidade e incerteza | P1 |
| RF07 | Raycasting/BVH, obstruções estáticas, C-value quando houver geometria apropriada, heatmaps | P1 |
| RF08 | Filtros por orçamento, preferência lateral/atrás do gol, conforto, ambiente e acessibilidade; ranking explicável | P1 |
| RF09 | Grupos: posições consecutivas, corredores, restrições e orçamento; apenas estimativa em setores livres | P1 |
| RF10 | Favoritos locais, histórico opcional, links compartilháveis versionados | P1 |
| RF11 | Dia/noite/entardecer, sol e sombra por localização/data/horário; declarar limitações climáticas | P1 |
| RF12 | Torcida em pé/sentada, densidade, bandeiras, corrimãos, jogadores/bola, placar, áudio com mute | P2 |
| RF13 | Partidas, preços por setor e timestamp/fonte, sócio-torcedor, canal oficial; sem inventar estoque | P1 |
| RF14 | Portões, acessos, banheiros, alimentação, estacionamento, transporte e acessibilidade conforme fonte | P1/P2 |
| RF15 | Fotos reais por setor/posição, comparação com modelo, avaliações e relatos, correções e moderação | P3 |
| RF16 | Editor/importador GLB, geração de fileiras, setores, câmeras, obstáculos, exportação JSON e validação | P3 |
| RF17 | Layouts versionados e segundo estádio; shows, teatros e eventos | P3 |
| RF18 | Caminhada, VR/AR, chuva, acústica simplificada e camada fotorealista | Experimental |
| RF19 | Sandbox opcional de estoque, holds, checkout, QR marcado DEMO | P3 |
| RF20 | Integração autorizada com operador, estados reais e regras de acesso | Fora do MVP |

P0 fundação, P1 produto público, P2 incrementos ambientais, P3 expansão. Fotos, cantos e marcas sujeitos a licença. Não gravar biometria nem emitir credencial válida no projeto independente.

## Fluxo
Inicial com próximas partidas (ou demo rotulada) → explorar estádio ou escolher jogo → setor/bloco → posição virtual ou lugar marcado → visão 360° → comparar/salvar/compartilhar → canal oficial. Alternativa rápida 2D sem 3D. Preferências podem ser escolhidas antes da abertura das vendas.

## Regras de negócio
RN01 Identificadores estáveis por venue/layout, sem confundir índices de GPU e IDs.
RN02 Estados de assento real somente de integração autorizada; dados desconhecidos não são livres.
RN03 Setor livre recomenda região, não reserva posição.
RN04 Preço inclui moeda, fonte, data, partida e tipo; não inferir preço atual.
RN05 Links versionados resolvem ou informam incompatibilidade.
RN06 Recomendador elimina restrições duras, normaliza critérios, explica pesos e trata dados ausentes; sem score enganoso.
RN07 Grupos não atravessam corredor/bloco; sugerir alternativa separada apenas com consentimento.
RN08 Perspectiva aproximada rotulada; métricas dependem da qualidade geométrica; não prometer visão real.
RN09 Sandbox isolado de produção, sem pagamento real ou QR válido; holds com expiração, idempotência, transações e prevenção de dupla reserva.
RN10 Sem alegar afiliação oficial; atribuições, privacidade e termos claros.

## Requisitos não funcionais
RNF01 Metas candidatas: 60 FPS desktop, 30 FPS mobile intermediário, primeira experiência utilizável ≤3s em perfil definido, feedback de seleção ≤100ms; estabelecer P95, memória, draw calls, asset budget e matriz real antes de gate.
RNF02 Acessibilidade: teclado, foco, rótulos, contraste, alternativa textual/2D, redução de movimento, áudio desligável.
RNF03 Robustez: contexto WebGL perdido, erro de asset, dispositivo fraco, offline parcial, dados inválidos.
RNF04 Privacidade: sem cadastro/telemetria obrigatórios; consentimento e minimização quando comunidade.
RNF05 Segurança: validar JSON/URLs/assets, CSP adequada, dependências auditadas, sem segredos no frontend.
RNF06 Reprodutibilidade: geometria determinística, seed, manifests, versionamento, evidência de teste.
RNF07 Português BR inicial, arquitetura preparada para i18n; responsividade e compartilhamento.

## Aceitação do MVP
Modelo reconhecível com fontes/estimativas; fluxo completo RF01–05; comparação básica, preferências/favoritos/link e encaminhamento oficial; fallback 2D; testes de invariantes e E2E, documentação de precisão e desempenho medido. Não considerar efeitos visuais como prova de fidelidade. Baseline sintética para testes antes de dados reais.
