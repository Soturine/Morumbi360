# BUILD_LEDGER — registro de execução com evidências

Cada entrada registra o que foi executado, o resultado real e o que **não** foi feito. Os benchmarks brutos ficam em [benchmarks/](benchmarks/).

## 2026-12-19 — ciclo 1 (core + venue packs)
- Commit `7f04cc1`: stadium-core, venue pack do Morumbi (OSM + ficha oficial) e venue sintético.
- vitest: 76/76. tsc: OK. Ajuste OSM: RMSE 0,19 m (interno) e 0,20 m (externo). Gramado OSM medido em 106,08 × 67,44 m.
- Teste de coerência dos perfis (H-PROF-1): posições visuais / capacidade = 1,03 / 1,18 / 1,06. Não é validação.

## 2026-12-19 — ciclo 2 (app web + E2E)
- Commit `c619d4a`: app web.
- Merge `e205cd7` da PR #1, com o adendo `1627477`. A PR estava em draft; foi marcada como pronta e integrada por merge commit, conforme a instrução do dono.
- Playwright (Chromium headless/SwiftShader): 20 passaram, 2 pulados de propósito (minimapa e picking no celular), 0 falhas, sem erros de console.

## 2026-12-19 — ciclo 3 (fidelidade: elementos e entorno)
- Pesquisa: ficha SPFC (SPFCpédia, alvará 2018), ESPN e Lance (2019), Wikipédia, Commons (2007–2023) e notícias de 2026.
- Conclusão da pesquisa: não houve reforma estrutural desde 2019; as obras de 2024–2026 foram gramado, drenagem e entorno.
- Orientação da foto aérea conferida pelo OSM. A Av. Jules Rimet fica a 118 m, a leste; as piscinas ficam a 155 m, ao sul. Portanto a foto foi tirada do leste.
- Contrato 1.1.0: `features` com duas evidências (existência e geometria) e `occludes=false` explícito. Contexto OSM separado (`context.json`, 142 ruas, 134 áreas, 42 rótulos).
- Fachada reescrita: o anel de pilares verticais saiu, porque não existe no estádio real.
- vitest: 86/86.
  - **Falha intermitente observada:** às vezes todos os arquivos falham na coleta com "Cannot read properties of undefined (reading 'config')". É o runner do vitest ausente, não uma falha de asserção.
  - A falha apareceu em sequências logo após edições e `tsc`. Execuções isoladas, com menos workers ou em seguida passaram.
  - A causa não foi confirmada. O limite de 4 workers em `vitest.config.ts` não eliminou o problema.
  - Mitigação: repetir; se persistir, usar `--no-file-parallelism`. Registrado como ambiental até prova em contrário.
- E2E: 20 passaram, 2 pulados, 0 falhas (executado antes da otimização da BVH).
- Revisão visual em capturas desktop (`e2e/features.spec.ts`). Defeitos encontrados e corrigidos:
  - cobertura dos bancos com orientação errada;
  - ondas atrás dos gols invadindo a pista;
  - rótulos ilegíveis.

### Benchmarks do core (Node, CPU; `npm run bench`)
- B05 (corretude): **PASS**. BVH × força bruta concordam em 1.000 segmentos, 0 divergências, seed 20261219.
- Tempo de construção da BVH (66.048 triângulos):
  - antes: p50 ≈ 1.273 ms. A causa era `Array.from` + `sort` por nó, O(n log² n), que bloqueava o carregamento;
  - depois (quickselect in-place): **p50 ≈ 45–72 ms**, de 17× a 28× mais rápido. A corretude se manteve: B05 PASS, unitários 86/86.
- Consulta de segmento: p50 ≈ 11–39 µs com BVH e ≈ 1,6–4,7 ms com força bruta. O ruído vem do E2E rodando em paralelo durante parte das medições.
- Visibilidade por posição (grade 24×16 + convergência): p50 entre 1,8 e 7,8 ms.
- B10: **PASS** nas invariantes de contiguidade, disponibilidade e tamanho, com 72.278 posições e inventário SINTÉTICO. Grupos de 2/6/12: p50 ≈ 4/8/10 ms. Recomendação com 5.000 candidatos: p50 ≈ 17 ms.
- Tempos sem meta acordada: INCONCLUSIVE como gate.
- B01–B04, B06–B09: NOT_RUN (exigem GPU real ou dispositivo).
- B11: BLOCKED (sem fotos calibradas nem medidas verificadas).
- B12: NOT_RUN (exige participantes).
- B13: NOT_APPLICABLE. B14: NOT_APPLICABLE (não há GLB).

### Não feito / limitações
- Sem medição em GPU real ou celular físico. O headless usa renderização por software.
- Elementos complementares não entram na oclusão. O efeito esperado é pequeno, mas não foi medido.
- Terreno ainda plano: o relevo é a próxima tarefa.

## 2026-12-19 — ciclo 4 (relevo, escudo, letreiro, pinturas)
- Relevo: Terrain Tiles z14 (SRTM) → grade de 8 m em ±600 m.
  - Referência 753,9 m; faixa de −17,7 a +59,1 m.
  - Estádio aplainado até 10 m da fachada, com transição de 50 m.
  - Ruas e áreas pintadas numa textura sobre o relevo; prédios apoiados no ponto mais baixo do lote.
- Escudo e letreiro: desenho próprio, autorizado pelo dono (ADR-021), com o contrato exigindo `artworkDecision`.
- Pintura atrás dos gols: áreas em camadas, como na foto aérea. Teste confirma que não invadem a área de jogo.
- vitest: 87/87 em 5 execuções seguidas (após a falha intermitente descrita acima).
- Capturas revisadas: relevo, escudo, letreiro e fundo sul.

## 2026-12-19 — ciclo 5 (GeoSampa MDT)
- Pesquisa:
  - MDT do voo LiDAR de maio a julho de 2017, em LAZ, SIRGAS 2000 / UTM 23S (EPSG:31983), ~10 pts/m², precisão de ~10 cm (MundoGEO 2019).
  - Índice de quadrículas: shapefile "Articulação MDT", 5362 folhas, campo `qmdt_cod` (fonte: blog de terceiros).
  - Licença: nenhuma explícita. A Prefeitura só diz que o formato aberto "permite sua reutilização".
- Acesso:
  - `download.geosampa.prefeitura.sp.gov.br` não resolve no DNS daqui.
  - O mesmo caminho em `geosampa.prefeitura.sp.gov.br` devolve uma página de desafio CAPTCHA, que não foi contornada.
  - Status: BLOCKED para download automático.
- Implementado:
  - `tools/venue-build/lidar/mdt_to_grid.py`, com selftest: gera um LAZ sintético dentro de um ZIP e recupera os gradientes de 5% e 2%.
  - `tools/venue-build/dem.ts`: amostragem com lacunas e combinação fina sobre grossa, com 5 testes.
  - `build-context.ts` usa `sources/terrain-mdt.json` quando ele existe, e a grade passa a ter passo de 4 m.
- Verificado:
  - Sem MDT, o `context.json` sai idêntico byte a byte.
  - Com um MDT falso (SRTM + 2,5 m em parte da área), o deslocamento detectado foi de 2,50 m, a evidência virou DOCUMENTED e o relevo relativo ficou igual. O arquivo falso foi removido.
- Corrigidos 2 erros de tipo antigos em `build-context.ts` (`toXZ` devolvia `Vec2` readonly).
- Testes: 92/92 unitários.

## 2026-12-19 — ciclo 5b (auditorias)
- `npm audit` (com e sem dependências de desenvolvimento): 0 vulnerabilidades.
- Acessibilidade: novo `apps/web/e2e/a11y.spec.ts`, com axe-core 4.14.1 (MPL-2.0, só em teste), regras WCAG 2.0/2.1 A+AA, em todas as 7 abas, desktop e celular.
  - Primeira execução: `nested-interactive` (serious) no desktop. A planta 2D era `<svg role="img">` com setores `role="button"` dentro, e "img" é atômico para tecnologia assistiva.
  - Corrigido para `role="group"`, com o mesmo `aria-label`.
  - Reexecução: 0 violações. E2E: 22 aprovados e 2 pulados.
- Limite: a auditoria automática cobre só parte dos critérios WCAG. Leitor de tela real e navegação só por teclado em todo o fluxo continuam NOT_RUN.

## 2026-12-19 — ciclo 6 (correções da auditoria externa)
- Detalhes por item em [audit-2026-12-19-response.md](audit-2026-12-19-response.md).
- GAP-01 a GAP-07: corrigidos, cada um com teste de regressão.
- GAP-02 mudou os dados. Gramado OSM: 106,08 × 67,44 m → 105,55 × 67,47 m. Eixo: 352,841° → 352,801°. Relevo: referência 753,8 m.
- GAP-06, causa raiz:
  - Com cwd `c:\` (letra minúscula) o vitest falha sempre; com `C:\` passa sempre.
  - As entradas anteriores deste ledger que falavam em memória estavam erradas.
  - `npm test` agora normaliza o cwd.
- Guarda de licença dos dados versionados (teste `data-licensing`) e `.gitignore` para o MDT.
- Testes: 124/124 unitários (eram 92). Typecheck OK.

## 2026-12-19 — ciclo 7 (prioridade 2: fidelidade)
- Fontes novas: alvará reproduzido na ficha SPFCpédia (capacidade por setor e por cor, tribunas, cabines, pista) e a página de credenciamento do SPFC de 2025 (imprensa na ala leste do intermediário). Só fatos foram registrados.
- Venue pack 0.4.0:
  - `documentedCapacity` por setor, com o superior somando 37.539, conferido em teste;
  - tribunas de autoridades (oeste) e de imprensa (leste);
  - raias: 4 contínuas e 8 na reta oeste, com a região derivada da largura OSM;
  - aliases das cores.
- Cruzamento entre fontes (`fidelity-crosscheck.test.ts`): perímetro de 449,9 m contra 450 m; largura da pista a oeste e a leste coerente com 8 e 4 raias.
- **Achado grave: a cena 3D era espelhada** desde o início.
  - Identificado ao comparar a captura com a foto aérea de 2022.
  - Corrigido pela ADR-026, com teste de orientação.
  - O escudo e o letreiro, que compensavam o espelho, foram ajustados (u invertido).
  - Métricas e planta 2D não mudam.
- Evidência conflitante registrada, não resolvida: posição das treliças de refletores; faixa preta lateral em 2022.
- Túnel: UNKNOWN; não modelado.
- Mídia do README gerada por `apps/web/e2e/media.spec.ts` (só roda com `MEDIA_DIR`).

## 2026-12-19 — ciclo 8 (LiDAR do GeoSampa)
- Dados: o dono baixou 16 folhas MDT 2020 e 16 MDS 2020 (CC BY-SA, diálogo de download). Folhas brutas fora do Git; derivados versionados (ADR-028).
- Relevo: MDT com nível 0 no gramado medido. Interior e entorno: MDS com cor, medido em raster de 0,25 m no frame do campo.
- Perfis recalibrados (ADR-029): fosso, térreo, superior e fachada medidos; intermediário restrito. Malha de oclusão com parede do fundo; torcida com tronco.
- Elementos medidos: escudo, bancos, rampas dos túneis (`tunnel-ramp`), fosso, pintura. Entorno: 1.467 prédios e 2.380 árvores.
- Verificação: `npm test` 140/140; typecheck limpo; autotestes Python (mdt_to_grid, mds_extract, infield_paint) OK; E2E completo (desktop + celular) 27 aprovados e 5 pulados (testes só de desktop e a captura de mídia, que exige `MEDIA_DIR`); capturas conferidas contra a planta LiDAR e as fotos de 2010/2014/2022.
- Não feito: placas de publicidade e faixa de LED (sem fonte com dimensão e data), portões sem posição, função de cada rampa de túnel.
- Depois: filtro de manchas soltas na pintura, correção do corte da planta 2D em tela cheia, imagens e GIF do README (`docs/media`).

## 2026-12-20 — ciclo 9 (portões, anel de LED, gramado)
- Portões: raster LiDAR de 460 × 460 m em volta do estádio (cor, chão, classe). Os nós OSM dos portões 4/5/6 caem sobre o gradil da calçada da Jules Rimet, uma linha fina de pontos a 1,5–2,5 m de altura; as aberturas não se distinguem nessa densidade. Na Gronchi a fachada fica a ~15 m da rua. Conclusão: o LiDAR não localiza portões. Overpass indisponível (502) para buscar mais portões no OSM.
- Pesquisa: o site comunitário só posiciona o rótulo do portão num canto do mapa (esquemático). Lance 2024 dá o logradouro; Máquina do Esporte (16/08/2023) documenta o anel de LED "que circunda toda a extensão do estádio"; títulos de 2023 o situam no anel intermediário. O arqtricolor recusa acesso automático (403): só os títulos foram usados.
- Implementado: logradouro, subportões, trechos de rua e Portão 12; marcadores 3D; `led-ribbon`; gramado sem z-fighting e com linhas mais nítidas.
- Verificação: `npm test` 146/146; typecheck limpo; E2E completo 26 aprovados, 5 pulados e 1 falha por tempo (`shots.spec`, captura de tela com a suíte em paralelo). O limite dessa spec subiu para 240 s e ela passou sozinha no desktop e no celular. OSM (Overpass) consultado de novo: só há dois `barrier=gate` sem número, longe da esplanada, e nenhum gradil mapeado. Capturas de portões, anel de LED, gramado e planta conferidas.


## 2026-12-20 — ciclo 10 (merge da PR #2, itens do PRD, ambientação)
- Antes do merge: E2E completo no commit `b59f155` (desktop e celular) terminou com saída 0. A PR #2 foi marcada como pronta e integrada na `main` com merge commit (`4fde687`), a pedido do dono. Sem squash e sem force push. O trabalho seguiu na branch `feat/ambience-prd-gaps`.
- PRD: linha do tempo de sol e sombra (RF11.2), incerteza por métrica (RF06), histórico opcional (RF10), CLI genérica `venue:validate` (M12), E2E de teclado (RF02) e de perda de contexto (RNF03).
- Placas à beira do campo: o perfil transversal da nuvem LiDAR de 2020 (x de 33 a 48 m dos dois lados, |z| < 40 m) não mostra objeto de 0,5–1,6 m na linha lateral. O único objeto é a oeste, em x ≈ −42…−43,5, e coincide com os bancos. Conclusão: as placas são móveis. Existência documentada (Lance, 2024); geometria ESTIMATED.
- Nuvens: a primeira versão usava `DataTexture` e não aparecia na tela, embora a malha estivesse visível (teste com cor sólida). Trocada por `CanvasTexture`, como as outras texturas do app.
- Verificação: `npm test` 153/153; typecheck limpo; `venue:validate` com 2 layouts válidos. E2E de `app`, `a11y` e `features` nos dois projetos: 28 aprovados, 3 pulados e 3 falhas. (1) "link compartilhável" falhou com a suíte em paralelo e passou sozinho. (2–3) O teste novo de perda de contexto tinha erro no próprio teste: com o contexto perdido, `getExtension` devolve null, então `restoreContext()` nunca era chamado. Corrigido guardando a extensão. Depois disso, os 4 testes novos passaram no desktop e no celular (8/8). Capturas de placas, telão, nuvens e noite conferidas.
- Continuação: RF08 (sensibilidade do 1º lugar) no core (`topSensitivity`) e na aba Recomendar; 158 unitários. O E2E de recomendação passou no desktop e no celular. Prédios do LiDAR que encostam na fachada: seis contornos, todos com 95–100% da área fora do estádio. São estruturas vizinhas reais, não restos da fachada, e ficam no entorno. Imagens do README refeitas, com uma nova captura de jogo noturno (`media.spec`, 12,7 min).
- E2E completo da branch `feat/ambience-prd-gaps` (commit `d0cd27c`, desktop e celular): 33 aprovados, 5 pulados (previstos: só desktop ou sem `MEDIA_DIR`) e nenhuma falha, em 22 min.

## 2026-12-20 — ciclo 11 (merge da PR #3, segurança das entradas, toque, importação de packs, dogfood do Assertiva)
- Antes: a PR #3 foi integrada na `main` (`07c229d`) a pedido do dono, depois do E2E completo sem falhas. O trabalho seguiu em `feat/cycle-11`.
- Segurança das entradas ([relatório](security-review-inputs-2026-12-20.md)):
  - preço a partir de R$ 100.000,00 apagava todos os preços salvos na leitura seguinte;
  - listas guardadas agora são validadas entrada a entrada, e as configurações campo a campo;
  - `?venue=` com chaves do protótipo não quebra mais a carga;
  - o aviso de versão de link não ecoa mais o texto do link;
  - links dos packs só aceitam https.
- RF02: E2E de toque com eventos reais via CDP no Pixel 7 emulado.
- M12: importação de venue pack de arquivo (só no navegador, mesmo schema, orçamento de tamanho e geometria) e exportação do pack em uso. A troca de venue em tempo de execução revelou que a planta 2D guardava o nível entre estádios (quebrava); corrigido.
- Dogfood do Assertiva 1.2.0 neste repositório (auditoria estática e com execução, em cópia descartável):
  - a primeira execução gravou 235 arquivos de cache do vitest 5 em `node_modules/.vitest-cache` daqui, pelo `node_modules` ligado, e terminou sem relatório; o cache é ignorado pelo Git e foi o único efeito;
  - corrigido no Assertiva (PR #27), junto com outras quatro falhas e uma limitação desatualizada.
  - Achados que procediam aqui:
    - o teste contra o SunCalc tinha todas as asserções atrás de uma condição; agora exige ≥ 36 de 48 comparações;
    - dois `toThrow()` genéricos agora exigem `RangeError`.
  - Achados rejeitados (leitura errada do Assertiva, corrigida lá): checagens de sinal tratadas como oráculo fraco; `.status` de domínio lido como status HTTP.
- README refeito com o GIF e a galeria no topo. Card da aba Fontes atualizado e restrito ao Morumbi.
- Verificação:
  - `npm test` 180/180; typecheck limpo; `venue:validate` com 2 layouts válidos.
  - E2E completo da branch (desktop e celular): 36 aprovados, 6 pulados (previstos: só desktop, só celular ou sem `MEDIA_DIR`) e nenhuma falha, em 26,9 min.

## 2026-12-24 — ciclo 12 (branch `feat/portfolio-evolution`, a partir de `3c2337d`)

**Conformidade para publicação**
- O repositório já era público. O desenho do escudo e do letreiro saiu (ADR-030), e o entorno foi separado em dois arquivos, um por licença (ADR-031).

**Defeitos encontrados e corrigidos**
- Comparar com dois lugares: a coluna A nunca carregava, porque um cálculo cancelava o outro (também na `main`).
- Bancos, telões, mastros, postes e anel de LED não contavam na visão nem na sombra. Medido em 508 posições: os bancos escondem 6,1 p.p. do gramado em média no térreo.
- A faixa de incerteza dava de 0% a 100% em lugares bons. O teste movia um nível só e deixava o anel de LED na frente dos olhos.
- Uma bandeira decorativa tapava o gramado em lugares atrás dos gols.
- 25 testes de propriedade não aguardavam o `fc.assert` (o fast-check 5 devolve uma Promise). Nenhum escondia defeito, e agora um teste impede a volta.
- O primeiro CI (sem GPU, [execução 51706212149](https://github.com/Soturine/Morumbi360/actions/runs/51706212149)) reprovou 3 testes em cada tela, por tempo. A causa apontou dois defeitos do app em máquinas lentas: a animação decorativa ocupava a CPU sem parar, e os avisos sumiam antes de aparecer (ADR-042). Depois da correção, os mesmos testes passam por software.
- O atalho de teclado "Pular para o painel" mostrava "Link sem versão" e não movia o foco (também na `main`).
- Arrastar o horário para a noite travava a tela por 1,9 s, por causa da compilação dos shaders. Defeito criado e corrigido neste ciclo, na otimização dos holofotes.

**Desempenho**
- Geração dos assentos: de 1,5–2,3 s para 0,21 s, com o mesmo hash da saída.
- Visão geral: malhas simples de longe, sombras sob demanda e holofotes apagados fora da cena (ADR-041).
- Benchmarks em GPU real: ver [benchmark-protocol](benchmark-protocol.md).
- Três rodadas de benchmark foram descartadas: uma media duas páginas ao mesmo tempo, e duas rodaram com outros programas ocupando a CPU. O script agora recusa medir com a CPU acima de 25% e grava a carga.

**Dogfood do Assertiva 1.3.7** (auditoria estática; relatório fora do repositório)
- A primeira execução se recusou a gerar relatório, porque o E2E escrevia na pasta durante a leitura. Correto. A segunda rodou com o projeto parado, em 13 s.
- Achados que procediam:
  - o `package.json` aceitava Node 22, que nenhum CI testa; agora pede Node 24;
  - dois testes E2E (favorito e grupo sem inventário) só verificavam que um texto existia; agora verificam o que foi salvo, a remoção e a ausência de lugares ou preços.
- Achados sem ação: `bench`, `test:watch` e `venue:build` fora do CI (não são gates); esperas fixas nas capturas; proveniência do deploy (o workflow nunca rodou).
- Defeito no Assertiva: ele listava `cp` e `playwright install` como verificações do CI. Corrigido lá, na PR #53 (integrada em `c2a742d`).

**Verificação**
- Unitários 218/218, tipos e validação dos packs: OK.
- E2E completo (desktop e celular, RTX 3050), no código da ADR-041: 45 aprovados, 9 pulados (só desktop, só celular ou sem `MEDIA_DIR`), nenhuma falha, em 3,5 min.
- CI da PR #5 no commit `366619d` ([execução 51710938702](https://github.com/Soturine/Morumbi360/actions/runs/51710938702)): checkout limpo, 218 unitários e 46 E2E aprovados por software, 8 pulados, nenhuma falha. Integrada em `37f8aef`.
- Benchmarks em GPU real no commit `c1e3b2c` (código igual ao da `main`): a RTX 3050 passa em todos os que têm meta. A Radeon integrada passa em B03, B04 e B02 na qualidade baixa, e reprova nas demais. Ver [benchmark-protocol](benchmark-protocol.md).

**Não feito**
- B08 (celular físico), B11 (fotos calibradas), B12 (estudo com pessoas) e leitor de tela real.
- Segundo estádio real: o portal do LiDAR pede CAPTCHA.
- Publicação da demonstração e licença do código: dependem do dono.

## Ciclo 13 — 60 quadros por segundo na GPU integrada (2026-12-25)

- Perfil na Radeon por ablação (uma parte da cena por vez, com a original entre as medidas) e as mudanças da ADR-044.
- O benchmark ganhou órbitas a 250, 170 e 90 m: a órbita padrão escondia o custo de perto.
- Unitários 229/229; E2E completo na RTX 3050: 46 aprovados, 8 pulados. O E2E pegou um erro em estádios sem elementos avulsos; corrigido com teste.
- Duas rodadas na Radeon, ambas guardadas: 7 de 9 e 9 de 9 cenários de qualidade média dentro da meta. Ver [benchmark-protocol](benchmark-protocol.md).
- Site com publicação automática a cada mudança na `main` (ADR-043).

## Ciclo 14 — qualidade alta na GPU integrada (2026-12-25)

- Sombras ajustadas à distância da câmera, atalhos no shader e torcida distante mais simples (ADR-045).
- O benchmark ganhou, na qualidade alta, órbitas a 250, 170 e 90 m e o estádio cheio de dia e à noite.
- Unitários 237/237; E2E completo na RTX 3050: 46 aprovados, 8 pulados.
- Duas rodadas na Radeon e uma na RTX, todas com 17 de 17 cenários de quadro dentro da meta. Ver [benchmark-protocol](benchmark-protocol.md).
- Aproximar e afastar a câmera, que troca o mapa de sombras, não criou engasgo: maior quadro de 29 ms, igual ao de antes.
