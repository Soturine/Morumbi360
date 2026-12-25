# Comparativo de produto e avaliação de alternativas
Levantamento documental inicial das conversas. D = demonstrado/declarado na referência; S = simulado; P = parcial; ? = não verificado. A coluna Morumbi360 foi atualizada em 2026-12-24 com o que está no código. Não interpretar ? como ausência. Validar em M0 com versão, licença, link e evidência por célula.

| Feature | Bombonera | Kizua | StadiView repo | 3DDV/Virtual Venue | Morumbi360 |
|---|---|---|---|---|---|
| Estádio 3D e órbita | D | D | D | D | Sim |
| Estádio real | P | ? | ? | D | Sim, com fonte e incerteza por elemento |
| Planta 2D | D | ? | D | P | Sim, sincronizada |
| Setor, bloco, fila, assento | D | D | D | D | Setor e fileira; assento numerado não existe em fonte pública |
| Visão primeira pessoa | D | D | D | D | Sim |
| Transição animada | ? | D | D | ? | Sim |
| Partida animada | ? | D | D | ? | Sim, ilustrativa |
| Torcida animada | ? | ? | D | ? | Torcida estática; bandeiras animadas |
| Áudio | D | ? | D | ? | Sim, sintetizado |
| Dia/noite | ? | D | D | ? | Sim, sol calculado |
| Mobile dedicado | ? | D | ? | ? | Web/PWA adaptado ao celular |
| Compra e disponibilidade | ? | S | S | D | Não: só link para o canal oficial |
| QR | ? | S | ? | ? | Não |
| Comparação | ? | ? | ? | D em soluções selecionadas | Sim |
| Recomendação | ? | ? | P | ? | Sim, explicável |
| Grupos | ? | ? | ? | ? | Sim em inventário sintético; no Morumbi, só a região |
| Visibilidade geométrica e obstruções | ? | ? | ? | ? | Sim, com margem |
| Sol/sombra por horário | ? | ? | ? | ? | Sim, com linha do tempo |
| Heatmap configurável | ? | ? | ? | ? | Sim |
| Fotos reais calibradas | ? | ? | ? | ? | Não (B11 bloqueado) |
| Acessibilidade e rotas | ? | ? | ? | ? | Teclado, leitor de tela e contraste; rotas internas não |
| Editor e versionamento | ? | ? | ? | ? | Validador, importação e exportação; editor visual não |
| Engine multiestádio | ? | ? | ? | D comercial | Sim, por venue pack |

Outras referências: FromRow (distâncias, altura, ângulos e layouts); Seat Viewpoint (comparação, postura); A View From My Seat (fotos comunitárias); Seats.io (grupos, holds, GA); SeatLayer (editor/SDK); StadiView.com (setores reconstruídos). Ver [benchmark](benchmark.md). Diferencial proposto é a combinação de especialização, transparência, métricas reproduzíveis e acesso independente, não exclusividade de uma feature.

## Escolhas técnicas
| Alternativa | Benefício | Tradeoff | Decisão candidata |
|---|---|---|---|
| Three.js | Controle web, instancing | Criar arquitetura própria | Base |
| React Three Fiber + Drei | Integração React e controles | Abstração e lifecycle | Seletivo |
| Babylon.js | Engine mais integrada | Estrutura adicional | Spike comparativo opcional |
| Unity / Unreal | Ferramentas 3D maduras | Build, peso, distribuição | Não MVP |
| Godot | Editor aberto | Integração web e dados | Alternativa |
| WebGL puro | Controle | Alto esforço | Não |
| WebGPU | Potencial de compute | Compatibilidade | Futuro |
| Flutter + Three.js | App móvel nativo | Ponte com render web | Não inicial |
| React + PWA | Link, desktop, baixo atrito | Limites de navegador | Inicial |
| Capacitor | Empacotar app | Loja e QA adicional | Futuro |
| Procedural | Determinismo e escala | Detalhes reais difíceis | Base |
| Blender/CAD | Precisão com fontes | Tempo de autoria | Complemento |
| Fotogrametria | Realismo | Captura e limpeza | Futuro |
| Gaussian Splatting | Realismo visual | Semântica/medição difícil | Suplementar |

## Auditoria por referência
Preencher ficha: nome/URL/data/commit/tag, licença SPDX (código e assets separados), manifest/lockfile, árvore, módulos, fluxo de render, seleção e mapeamento, estratégia de assets, estado, backend, segurança, acessibilidade, build/test, dispositivos, métricas, falhas e decisões. Não atribuir stack privada. Executar somente repos com autorização/licenças adequadas em ambiente isolado, sem segredos, após revisar scripts. Comparações de FPS só com mesma fixture/qualidade, hardware, browser e resolução; caso contrário relatar separadamente.

## Oportunidades de produto e portfólio
Produto gratuito para torcedores; apresentação ao clube somente após validar fidelidade e direitos; licenciamento B2B apenas com parceria; engine reutilizável para Maracanã, Allianz Parque, Neo Química Arena, teatros e shows como hipóteses. Competências: computação gráfica, geometria procedural, engenharia de software, GPU, UX, dados espaciais, testes visuais e eventualmente visão computacional. Não prometer retorno comercial nem superioridade não medida.
