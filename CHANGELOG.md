# Changelog

Formato baseado em Keep a Changelog. Nenhuma versão teve release; há uma [demonstração pública](https://soturine.github.io/Morumbi360/), atualizada sozinha a cada mudança na `main`.

## [0.2.0-rc.1] — candidata, sem release

### Corrigido
- Comparar: com dois lugares, a coluna A ficava em "…" para sempre, porque um cálculo cancelava o outro. Ao abrir um link de comparação, as miniaturas também não eram desenhadas.
- Visão do lugar: bancos de reservas, telões, mastros, postes e anel de LED passaram a contar no gramado visível e na sombra (ADR-033). Antes o app dizia 100% atrás de um banco.
- Em máquinas lentas, os avisos sumiam antes de aparecer e a animação da torcida travava o painel (ADR-042).
- O atalho de teclado "Pular para o painel" mostrava "Link sem versão" e não movia o foco.
- Bandeiras decorativas tapavam o gramado em lugares atrás dos gols.
- Abertura do app cerca de 3,5× mais rápida: a geração dos assentos caiu de ~1,8 s para ~0,2 s, com a mesma saída byte a byte.
- Visão geral mais leve: malhas simples de longe, sombras redesenhadas só quando algo muda e holofotes apagados fora da cena (ADR-041).
- 60 quadros por segundo na qualidade média em GPU integrada, de dia, à noite e com a câmera perto (ADR-044). Na Radeon testada, 95% dos quadros da órbita levam até 14,3 ms; antes, 18,3 ms.
- 60 quadros por segundo também na qualidade alta em GPU integrada (ADR-045). Na Radeon testada, 95% dos quadros da órbita levam até 15,2 ms; antes, 17,9 ms.
- Trocar só o ícone ou o manifesto agora renova a cópia offline do app.
- Nomes de ruas não cobrem mais o estádio nem saem cortados na borda.

### Adicionado
- Interface em inglês, tema claro e escuro, e uma identidade visual própria com um corte interativo do estádio (ADR-037, ADR-038).
- Faixa de incerteza do gramado visível (ADR-034) e número separado para dia de jogo, com as placas de publicidade.
- Barra de horário sobre a cena, que muda sol e sombra na hora.
- Céu, luz e sombras novos, fachada aberta com vigas radiais e passeio de 4 m no topo, medido no LiDAR (ADR-035, ADR-036).
- Editor das medidas das arquibancadas (Ajustes): rascunho no corte, desfazer e refazer, aplicar ao 3D e exportar. O valor digitado perde a evidência original e aparece como não verificado (ADR-040).
- `npm run bench:browser`: benchmarks do app em GPU real.
- CI em PR para a `main` e site no GitHub Pages, publicado sozinho a cada mudança na `main` (ADR-043).
- README em inglês, estudo de caso e roteiro de vídeo.

### Testes
- Os 25 testes de propriedade não aguardavam o `fc.assert`, que devolve uma Promise desde o fast-check 5: uma propriedade quebrada aparecia como teste aprovado e só o código de saída acusava. Todos aguardam agora, e um teste impede a volta.

### Dados e licenças
- Código sob a licença MIT (ADR-032). Os dados de `venues/` mantêm as próprias licenças.
- Entorno separado por licença: `context-osm.json` (ODbL) e `context-surface.json` (CC BY-SA 4.0), no lugar de `context.json` (ADR-031).
- O escudo e o letreiro do clube saíram do produto (ADR-030).
- Venue pack do Morumbi 0.8.0.

## [Não lançado] — `main` (PRs #2, #3 e #4)

### Segurança (ciclo 11: revisão das entradas)
- Preços: a tela aceitava até R$ 999.999,99, mas a leitura recusava a partir de R$ 100.000,00, e um único preço alto apagava todos os preços na próxima abertura. Os tetos foram alinhados.
- Favoritos, histórico e preços guardados são validados entrada a entrada: uma entrada corrompida não apaga mais a lista inteira. Configurações são lidas campo a campo (um volume forjado não chega mais ao áudio).
- `?venue=constructor` (e outras chaves do protótipo) não quebram mais a carga; caem no Morumbi.
- O aviso de link com versão desconhecida não repete mais o texto livre do link.
- Links de fontes e links oficiais dos venue packs só aceitam https (antes `javascript:` passaria no schema).
- Relatório: `docs/quality/security-review-inputs-2026-12-20.md`.

### Adicionado (ciclo 11)
- M12: importar um venue pack de arquivo e exportar o pack em uso (Ajustes → Venue pack). O arquivo é lido só no navegador, sem upload, com o mesmo schema e um orçamento de tamanho e geometria. A tela mostra "Pack importado · não verificado"; o entorno do Morumbi não é aplicado e os links compartilháveis ficam bloqueados.

### Corrigido (ciclo 11)
- A planta 2D guardava o nível escolhido entre estádios e quebrava ao trocar de venue pack.
- O card "O que é real e o que é estimado" da aba Fontes aparecia também no oval sintético e ainda chamava o escudo de volume neutro.

### Testes (ciclo 11)
- Achados de uma auditoria com o Assertiva: o teste contra o SunCalc agora exige que a comparação aconteça (≥ 36 de 48 amostras), e as entradas inválidas exigem `RangeError`.
- RF02: E2E de gestos de toque no celular emulado, com eventos reais de toque: um dedo gira e inclina, a pinça aproxima e afasta sem girar a órbita.


### Adicionado (ciclo 10: PRD e ambientação)
- RF11.2: linha do tempo de sol e sombra do lugar escolhido, de 30 min antes do início até o minuto 120, de 15 em 15 min, com texto para leitor de tela.
- RF06: distâncias e altura dos olhos mostram a margem herdada do perfil do nível; a tela diz que visibilidade e C-value não têm margem calculada.
- RF10: histórico opcional de posições vistas (desligado por padrão, até 20, apagado ao desligar ou pelo botão).
- M12: `npm run venue:validate -- <arquivo|pasta>` valida qualquer venue pack e resume a evidência por classe.
- Placas de LED à beira do campo (novo elemento `ad-boards`): existência documentada (Lance, 2024), posição e altura estimadas (são móveis e não aparecem no LiDAR de 2020), vãos diante dos bancos e dos túneis. Conteúdo ilustrativo, sem anunciantes.
- Telões com placar genérico ("CASA 0 × 0 VISITANTE", conteúdo ilustrativo). À noite, telões, anel de LED e placas ficam mais fortes.
- Nuvens ilustrativas (desligadas por padrão) e atalhos "Jogo noturno (21:30)" e "Jogo à tarde (16:00)". As nuvens não entram no cálculo de sol e sombra.
- E2E de órbita pelo teclado e de perda e recuperação do contexto WebGL.
- RF08: a aba Recomendar diz se o 1º lugar continua o mesmo quando cada peso muda ±50% ou é zerado, e avisa quando os dados que faltam ainda podem inverter o 1º e o 2º.
- Imagens do README refeitas, com uma nova captura de jogo noturno.

### Adicionado (fidelidade, ciclo 9b: medidas no LiDAR)
- Treliças de refletores medidas: centradas nas laterais leste e oeste, ~100 m de comprimento, topo a ~51 m. Resolve a evidência conflitante das fotos.
- Telões posicionados pelo centro medido (x ≈ 107 m a leste e −112 m a oeste, 29–38 m de altura).
- 24 postes na borda da fachada (~33,4 m); função não confirmada.


### Adicionado (fidelidade, ciclo 9: portões, anel de LED, gramado)
- Portões: logradouro de cada um (Lance, 2024), subportões do mapa de 2024 (5-A/B, 6-A/B, 15-A/B/C, 16-A/B, 17-B) e Portão 12 do OSM. Portões com posição ganham marcador no 3D. Para os que só têm rua (2, 15, 16, 18), a planta mostra o trecho da rua em frente ao estádio, tracejado, sem inventar ponto.
- Busca dos portões no LiDAR: não dá para localizá-los de cima (aberturas no gradil ou na fachada). Registrado na matriz de fidelidade.
- Anel de LED em volta do estádio na mureta frontal do nível intermediário (novo elemento `led-ribbon`). Existência documentada (2023); altura estimada; conteúdo ilustrativo, sem anúncios.

### Corrigido (ciclo 9)
- O gramado tinha listras e linhas, mas um conflito de profundidade com o piso logo abaixo escondia tudo de longe. Agora as listras (20, alinhadas às linhas de fundo) e as linhas oficiais aparecem nítidas; a textura tem o dobro da resolução.

### Adicionado (fidelidade, ciclo 8: LiDAR do GeoSampa)
- Relevo real (MDT 2020): o gramado (741,67 m) é o nível 0; o terreno encosta na fachada onde é mais alto (até ~14 m a oeste) e desce em rampa onde é mais baixo. A câmera não entra mais no morro.
- Prédios e árvores reais do entorno (MDS 2020): 1.467 contornos com altura e cor do telhado medidas e 2.380 árvores com altura e copa medidas. Prédios só no OSM ficam onde o LiDAR não tem nada.
- Interior medido na nuvem colorida: escudo (lado leste, meio-campo), 4 coberturas de banco, 3 rampas dos túneis atrás do gol norte (novo elemento `tunnel-ramp`), fosso e pintura em ondas entre a pista e o fosso.
- Ferramentas `tools/venue-build/lidar/mds_extract.py`, `infield_paint.py` e `export-infield-clip.ts`, com autoteste. Venue pack 0.5.0.

### Corrigido (fidelidade, ciclo 8)
- O térreo começava 2 m depois da pista; na realidade começa depois do fosso, ~20 m mais longe nas laterais. O anel superior e a fachada estavam ~4–5 m altos demais (ADR-029).
- O escudo estava 40 m deslocado e em cima da pista.
- A malha de oclusão deixava passar luz entre os anéis; agora tem a parede do fundo de cada nível. A torcida em pé tem ombros e peito, não só cabeça.
- Licença dos dados GeoSampa registrada: CC BY-SA, com atribuição a SMUL-PMSP-PRODAM (ADR-028).
- Manchas pretas e cinzas soltas na grama (sombra, câmera, gente) não viram mais pintura: mancha pequena só fica se encostar numa onda vermelha ou branca (120 → 87 manchas).
- A planta 2D em tela cheia era cortada embaixo: a grade agora limita a altura do SVG.

### Corrigido (fidelidade, ciclo 7)
- A cena 3D era a imagem espelhada do estádio real: o sul aparecia à direita para quem olhava do leste. As métricas e a planta 2D já estavam certas (ADR-026).

### Adicionado (fidelidade, ciclo 7)
- Capacidade documentada por setor (alvará), tribunas de autoridades e de imprensa, raias da pista (4 contínuas e 8 na reta principal). Venue pack 0.4.0.

### Corrigido (auditoria externa de 2026-12-19)
- BVH: consulta numa malha vazia entrava em laço infinito (GAP-01).
- Referenciais: projeção esférica esticava 0,51% no eixo N-S; agora ENU exato via ECEF. Dados do Morumbi regenerados: gramado 105,55 × 67,47 m (GAP-02).
- Recomendação: critério sem variação punia quem tinha o dado; ausentes agora entram como neutros, com intervalo (GAP-03).
- Preços: "100.50" virava R$ 10.050,00; entradas ambíguas agora são rejeitadas (GAP-04).
- Links: datas impossíveis eram aceitas (GAP-05).
- Testes: causa raiz da falha "reading 'config'" (cwd com letra de unidade minúscula no Windows); `npm test` normaliza (GAP-06).
- Worker: pedidos de tipos diferentes se cancelavam; erros deixavam promessas pendentes; sem recuperação (GAP-07).

### Adicionado
- `packages/stadium-core`: contratos Zod versionados (schema 1.1.0) com evidência por dado e as classes VERIFIED/DOCUMENTED/RECONSTRUCTED/ESTIMATED/SYNTHETIC/UNKNOWN. Inclui:
  - geometria por séries de Fourier, modelo de bowl com perfis por nível e malha única de render e oclusão;
  - BVH própria, visibilidade (física e no enquadramento) e C-value;
  - posição solar (NOAA) e sombra;
  - recomendação explicável, busca de grupos contíguos e links compartilháveis versionados.
- Venue pack do Morumbi (0.3.0) gerado do OSM e de fontes citadas, e um venue sintético para provar que o motor é genérico.
- `apps/web`: explorador 3D/2D com:
  - visão da posição (sentado/em pé, FOV) e comparação;
  - heatmaps por worker e recomendação com preços informados pelo usuário;
  - favoritos locais, planejamento com link do canal oficial;
  - fallback 2D sem WebGL;
  - PWA com CSP em produção.
- **Elementos do estádio** (`features`): 2 telões (20,16 × 7,68 m, leste/oeste), 2 treliças de refletores sobre mastros duplos, 3 bancos de reservas com área técnica (lado oeste), placa do escudo como volume neutro (lado leste, junto à pista), faixas de camarotes (intermediário e térreo), faixas entre pista e gramado e ondas atrás dos gols. Cada elemento traz evidência de existência e de geometria.
- **Entorno** (`context.json`, OSM/ODbL): ruas com nome, Complexo Social do SPFC, piscinas, quadras, estacionamentos, praças e prédios vizinhos, com rótulos.
- Fachada reescrita no partido de Artigas: parapeito, vigas inclinadas sob o balanço do anel superior, concourse com galeria e térreo envidraçado. O anel de pilares verticais, que não corresponde ao real, foi removido.
- Testes: 86 unitários/propriedade/diferenciais (vitest) e uma suíte E2E funcional (Playwright, desktop e celular).
- Harness de benchmark do core (`npm run bench`) com amostras brutas em `docs/quality/benchmarks/`.
- Documentação: AGENTS.md, matriz de fidelidade, registro de ADRs, HANDOFF e BUILD_LEDGER.

- **Relevo** do entorno (SRTM via Terrain Tiles), com ruas e áreas acompanhando o terreno e prédios apoiados nele.
- Ingestão opcional do **MDT LiDAR 2017 do GeoSampa** (`tools/venue-build/lidar/`): converte quadrículas LAZ baixadas manualmente e combina com o SRTM (ADR-022). Ainda sem dados ingeridos.
- **Escudo** na placa junto à pista e **letreiro** da fachada: desenho próprio, autorizado pelo dono para uso não comercial e privado (ADR-021).
- Pintura atrás dos gols refeita como áreas em camadas, a partir da foto aérea.

### Integrado
- PR #1 (revisão de engenharia adaptativa), com um adendo que mapeia as diretrizes para as evidências implementadas.
