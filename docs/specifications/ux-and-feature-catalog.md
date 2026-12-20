# Catálogo detalhado e UX

> **Estado (2026-12-19):** catálogo-alvo do M0. O app implementado está descrito no [README](../../README.md) e coberto na [rastreabilidade](../quality/traceability.md).
Complemento normativo do PRD. Prioridade do módulo não implica que todo item entrará no primeiro protótipo. P0 fundação, P1 produto público, P2 evolução, P3 expansão, X experimental. IDs de subitens são rastreáveis ao RF pai.

| ID | Feature | Prioridade | Critério de aceite observável |
|---|---|---|---|
| RF01.1 | Exterior, interior, níveis, fachada e campo reconhecíveis | P0 | Render mostra recorte identificado; origem e limites visíveis |
| RF02.1 | Órbita, zoom, toque, teclado, reset | P0 | Todos os controles funcionam e respeitam limites |
| RF02.2 | Seleção e destaque de setores e níveis | P0 | ID selecionado é o mesmo no 2D/3D |
| RF03.1 | Planta 2D sincronizada | P0 | Selecionar no mapa atualiza perspectiva e vice-versa |
| RF03.2 | Fallback sem WebGL, ocultar níveis | P0 | Fluxo de seleção permanece utilizável |
| RF04.1 | Setor, bloco, fila, posição/assento | P0 | Hierarquia resolve IDs existentes sem inventar numeração |
| RF04.2 | Busca por código e ocupação livre/marcada | P1 | Código inválido informa erro; região livre não promete reserva |
| RF05.1 | Primeira pessoa e câmera animada | P0 | Pose corresponde ao ID; reduced motion respeitado |
| RF05.2 | Altura dos olhos, FOV, sentado/em pé | P1 | Parâmetros explícitos alteram pose sem modificar seat ID |
| RF06.1 | Comparação lado a lado de perspectivas e preço | P1 | Duas posições persistem; fontes e layout identificados |
| RF06.2 | Distâncias ao campo, centro e gols; ângulos | P1 | Fixtures de valores conhecidos passam com tolerância |
| RF07.1 | Campo visível, C-value, corrimãos e barreiras | P1 | Cenários analíticos e limites de confiança apresentados |
| RF07.2 | Heatmap visibilidade, preço, custo-benefício, proximidade, sombra, conforto, acessibilidade | P1 | Legenda, unidade, dado ausente e cenário explícitos |
| RF08.1 | Filtros orçamento, lateral/atrás do gol, acessibilidade | P1 | Restrições duras excluem alternativas inválidas |
| RF08.2 | Pesos de visibilidade, economia, torcida e conforto | P1 | Score explicável, empate determinístico, sem dados inventados |
| RF08.3 | Recomendação personalizada/histórico | P2 | Opt-in e possibilidade de excluir histórico |
| RF09.1 | Grupos contíguos e alternativas | P1 | Não cruza corredores; casos sem solução retornam explicação |
| RF10.1 | Favoritos, histórico local e link compartilhável | P1 | Reload mantém favoritos; link resolve mesma versão ou informa erro |
| RF11.1 | Dia, entardecer e noite | P1 | Modo afeta iluminação, não geometria semântica |
| RF11.2 | Sol/sombra por data/hora e comparação de horários | P1 | Orientação e fuso explícitos; sombra validada em fixture |
| RF12.1 | Densidade de torcida, postura, bandeiras | P2 | Seed reproduz cenário, obstrução rotulada simulada |
| RF12.2 | Jogadores, bola e placar | P2 | Animação pausável; não representa partida real |
| RF12.3 | Som ambiente e cantos licenciados | P2 | Mutado até interação; controle de volume e atribuição |
| RF13.1 | Próximos jogos, preços, sócio-torcedor | P1 | Fonte, moeda, categoria, atualização e estado desconhecido |
| RF13.2 | Link oficial de compra | P1 | Acesso sem checkout interno nem falsa disponibilidade |
| RF14.1 | Portões, acesso, rotas, estacionamento, transporte | P1/P2 | Só caminhos/fatos comprovados; não prometer acessibilidade |
| RF14.2 | Banheiros, alimentação, pontos acessíveis | P2 | Localização, fonte e data; desconhecido explícito |
| RF14.3 | Compartilhar plano com amigos | P2 | Link não expõe dados pessoais; resume escolhas |
| RF15.1 | Fotos reais e comparação foto/modelo | P3 | Consentimento/licença, posição, data e confiança informadas |
| RF15.2 | Avaliações visibilidade, conforto, torcida, acessibilidade, relatos | P3 | Moderação, denúncia, remoção e histórico |
| RF15.3 | Enviar correções e histórico pessoal de jogos | P3 | Revisão antes de alterar dados; exportação/exclusão futura |
| RF16.1 | Importar GLB, editar setores, gerar fileiras e cadeiras | P3 | Import/export preserva contratos e IDs |
| RF16.2 | Câmeras, portões, obstáculos, capacidade e versões | P3 | Validador sinaliza inconsistências e dados sem fonte |
| RF16.3 | Editor visual avançado, shows e eventos | P3 | Layout novo não altera versões históricas |
| RF17.1 | Segundo estádio, teatros e arenas | P3 | Mesmo core sem fork do algoritmo |
| RF18.1 | Caminhada, VR/AR, chuva, acústica | X | Experimentos opt-in e isolados do MVP |
| RF18.2 | Fotogrametria/3DGS | X | Visual suplementar; métricas usam mesh calibrada |
| RF19.1 | Sandbox inventário, seleção e checkout fictício, QR DEMO | P3 | Sem valor comercial, corrida/TTL/idempotência testados |
| RF20.1 | Integração autorizada de bilheteria | Futuro | Contrato, API e regras do operador aprovados |

## Telas e estados
| Tela | Conteúdo | Estados/ações |
|---|---|---|
| Home | Modelo do estádio e cartões de partidas | Explorar sem jogo, jogo sem preço, carregando, erro, dados demo |
| Explorador | Canvas, barra de setor, níveis, mapa 2D | Órbita, zoom, toque, teclado, reset, destacar setor |
| Setor/bloco | Informações, legenda, disponibilidade apenas autorizada | Livre, numerado, desconhecido; transição e voltar |
| Posição | Fileira/cadeira documentada ou ponto virtual | Câmera, postura, FOV, trocar lugar, salvar |
| Comparador | Dois painéis sincronizáveis, métricas e fotos | Mesmo cenário ou comparar horários; ausências explícitas |
| Recomendador | Orçamento, filtros e pesos | Recomendar, explicar, nenhuma opção, redefinir |
| Grupos | Tamanho, preferências, alternativas | Consecutivos, separados opcionalmente, nenhum resultado |
| Planejamento | Partida, preços, POIs, portões e link oficial | Atualizado/desatualizado, favoritos e compartilhar |
| Configurações | Qualidade, som, contraste e movimento | Manual/adaptativo, reset, armazenamento local |
| Comunidade/editor | Futuro | Moderação, importação, validação, preview e publicação autorizada |

## Regras de interação
Desktop: painel lateral + área de render; mobile: bottom sheet colapsável, gestos sem interceptar scroll fora do canvas. Ação primária visível, voltar preserva seleção. Suporte teclado e lista alternativa de posições. Diferenciar modo estimado, demo e oficial por texto, não somente cor. Nunca obrigar exploração 3D antes de redirecionar. Compartilhar via URL com venue/layout/position/cenário e sem token pessoal. Não exigir conta no MVP. Estética proposta: vermelho, preto e branco, sem incorporar escudo ou marcas sem revisão. Imagens de referência das conversas não são assets autorizados.

## Exemplos de uso
- Com R$110 e preferência lateral, listar apenas preços publicados compatíveis; se não há dados atuais, mostrar desconhecido, não extrapolar exemplo histórico.
- Grupo de 4: encontrar quatro posições adjacentes em um segmento, sem corredor no meio. Se setor livre, explicar que são apenas pontos de referência.
- Comparar Norte atrás do gol e Especial Leste: mesmos FOV/altura/cenário, preço e confiança separados.
- Alternar sentado/em pé, sol às 15h/17h e densidade da torcida; deixar explícito que cenário é uma estimativa.
- Consulta em celular sem GPU compatível: lista e planta continuam funcionais.
