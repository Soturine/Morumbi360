# Discovery e benchmarking

Status: levantamento documental preliminar; referências externas não foram executadas, licenciadas ou submetidas a benchmarks independentes. Revalidar links, HEAD, licença, dependências, estrutura e funcionalidades no M0. Ausência de demonstração não significa ausência de funcionalidade.

## Protótipos inspiradores
- [La Bombonera, publicação original](https://www.linkedin.com/feed/update/urn:li:activity:7532637378407198720/): órbita 3D, planta 2D, blocos, fila, cadeira, perspectiva e som de torcida. Autor relata ~10 prompts e ~25 minutos; não tratar como estimativa de projeto de produção.
- Kizua – Estádio 3D (Dorivaldo dos Santos, prints fornecidos): 38.104 lugares declarados, Flutter + Three.js, NestJS/PostgreSQL/Redis, seleção jogo → bancada → bloco → lugar, câmera animada, jogadores/bola, compra e QR simulados. Sem confirmação de integração real ou repositório público.
- Comentários: risco de fricção na compra, instabilidade em picos, upsell, comparação 2D/3D, planejamento prévio, fotos reais e grupos de amigos, necessidade de modelo e mapeamento assento→câmera. Resposta proposta: exploração independente antes da venda, fluxo rápido opcional, análise de conversão somente com experimentação consentida; não colocar 3D como etapa obrigatória.

## Mercado
| Referência | Recursos a estudar | Limite / oportunidade |
|---|---|---|
| [3D Digital Venue](https://3ddigitalvenue.com/) | Modelos reais, perspectivas, seleção, integração | Proprietário; especialização local e transparência geométrica |
| [Bernabéu](https://sites.3ddigitalvenue.com/3dmap/clients/laliga/santiago-bernabeu/) | Navegação em estádio real | Referência UX |
| [Ticketmaster Virtual Venue](https://fever.io-media.com/) | Disponibilidade, compra e visualização | Integração comercial dependente do operador |
| [FromRow](https://fromrow.com/) | Perspectiva, distância, altura, configurações | Especialização no Morumbi e evidência |
| [Seat Viewpoint](https://seatvp.com/) | Comparação, postura e altura | Calibração e métricas verificáveis |
| [A View From My Seat](https://aviewfrommyseat.com/) | Fotos comunitárias | Cobertura e moderação; comparação com geometria |
| [Seats.io](https://docs.seats.io/) | Mapas, grupos, reservas, livre ocupação | Referência de regras; não operar bilheteria inicialmente |
| [SeatLayer](https://seatlayer.io/3d-seat-map/) | SDK, editor, 3D e checkout | Dependência de plataforma |
| [StadiView.com](https://stadiview.com/) | Reconstrução de setores a partir de mapas | Não confundir com repos homônimos |
| [Tricolor Virtual Experience](https://tricolorvirtualexperience.net/) | Tour 360° do clube | Nosso foco é escolha de perspectiva |

## Repositórios candidatos
| Repo | Stack/conceito a verificar | Aprendizado |
|---|---|---|
| [football-stadium](https://github.com/thebuggeddev/football-stadium) / [fork](https://github.com/bobshen119/stadiview) | Three.js, JS, Vite, GSAP, procedural, instancing, Canvas | Gerar estádio, cadeiras, placar, torcida, jogadores; separar dados e rendering. Licença PolyForm Noncommercial reportada: não copiar sem revisão. |
| [football-stadium-kimi](https://github.com/thebuggeddev/football-stadium-kimi) | React/TS, Three.js, GSAP, Tailwind, shadcn, sprites, Vite | Qualidade adaptativa, organização src/three e UI; verificar licença separadamente |
| [Stadium3D](https://github.com/minhtuluc/Stadium3D) | TS, Three.js, Next.js, Drizzle, PostgreSQL opcional, glTF/Meshopt/KTX2 | Separar core/data/loaders/viewer/controls/ui/types; dados determinísticos, testes geométricos, pipeline CAD/BIM |
| [genssc-stadium](https://github.com/joaocdsantos/genssc-stadium) | Three.js, factories | Geração modular |
| [seat-maps-threejs](https://github.com/botonddombi/seat-maps-threejs) | React/TS/Three.js | Editor de mapas |
| [seatmap-canvas](https://github.com/alisaitteke/seatmap-canvas) | TS/D3/Canvas | Planta 2D e seleção; verificar manutenção e versão licenciada |
| [stadium-creator](https://github.com/hsmithslalom/stadium-creator) | Three.js | Construção livre |
| [fifacher](https://github.com/acherm/fifacher) | Three.js, simulação | Partida e torcida |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | BVH/raycasting | Obstruções e aceleração espacial |
| [pretix](https://github.com/pretix/pretix) | Django/Python | Estados e concorrência de ingressos |
| [pretix-seating](https://github.com/Omarelheni/pretix-seating) | Plugin | Seleção e regras |
| [SeatLayer SDKs](https://github.com/seatlayer) | SDK/API | Integrações |
| [Nerfstudio](https://github.com/nerfstudio-project/nerfstudio) | Python/PyTorch/3DGS | Reconstrução futura |
| [splat-studio](https://github.com/TheRuKa7/splat-studio) | COLMAP/gsplat/R3F | Pipeline visual futuro |

Matriz de auditoria a preencher por fonte: URL, data de acesso, commit/tag, licença SPDX/termos de assets, stack comprovada por manifests, módulos, dados, build/test, UX, acessibilidade, desempenho em dispositivos, dependências, segurança, recursos demonstrados vs declarados, lacunas e decisões. Não inferir stack proprietária. Não reutilizar código ou assets sem autorização.

## Diferenciais propostos
Fidelidade calibrada e fonte por medida; versão do estádio por época/evento; vista 2D/3D e foto real; métricas de linha de visão com incerteza; heatmaps por critério; sol/sombra por horário; altura/postura/bandeiras/corrimãos; recomendação explicável e grupos; experiência independente da venda; motor reutilizável, testes determinísticos e acessibilidade. Não alegar superioridade antes de medir.
