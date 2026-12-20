# HANDOFF — estado para retomada

Atualizado em 2026-12-20 (ciclo 10, PRD e ambientação). A `main` integrou a PR #2 (merge `4fde687`, depois do E2E completo sem falhas). Branch de trabalho: `feat/ambience-prd-gaps`, enviada ao remoto privado.

## Estado atual
- O core, os venue packs (Morumbi 0.6.0 e sintético), o app web, os elementos do estádio e o entorno estão implementados e testados. O relevo, os perfis, o interior (escudo, bancos, túneis, fosso, pintura), as treliças de refletores, os telões, os postes da fachada e os prédios e árvores do entorno foram medidos na nuvem LiDAR 2020 do GeoSampa (ADR-028, ADR-029).
- Unitários: 153 (`npm test`; não use `npx vitest` direto de um cwd `c:\`). E2E: ver ledger, ciclo 10. Benchmarks em árvore limpa: `docs/quality/benchmarks/core-2026-12-19-28dcbc8.json`.
- Itens do PRD fechados no ciclo 10: RF06 (incerteza por métrica), RF10 (histórico opcional), RF11.2 (linha do tempo de sol e sombra), RF02/RNF03 (E2E de teclado e de perda de contexto) e a CLI genérica de validação (M12, parcial).
- Ambientação ilustrativa: placas de LED à beira do campo (geometria estimada), placar genérico nos telões, nuvens opcionais e atalho de jogo noturno.
- Leia primeiro, nesta ordem: [AGENTS.md](../../AGENTS.md), [fidelity-matrix](../research/fidelity-matrix.md), [BUILD_LEDGER](BUILD_LEDGER.md) e [adr-log](../decisions/adr-log.md).

## Próximos passos (em ordem)
1. Abrir a PR de `feat/ambience-prd-gaps` para `main` depois do E2E completo; regenerar as imagens do README (`docs/media/README.md`) com a noite e as placas.
2. Portões 2/15/16/18: só a rua é conhecida. O LiDAR não resolve. Falta uma fonte com posição (foto de rua datada, planta do clube ou mapeamento no OSM).
3. Benchmarks de navegador em GPU real: precisam da máquina do dono (B01–B04, B06–B09).
4. Fidelidade: perfil do nível intermediário (o único ainda estimado), função dos 24 postes da fachada, prédios encostados na fachada oeste (conferir se são anexos do estádio que deveriam ser excluídos do entorno). Só avançar com fonte.
5. PRD ainda aberto: sensibilidade interativa da recomendação (RF08), gestos de toque em E2E (RF02), editor visual e importação/exportação de packs (M12), segundo estádio real (M13).
6. Auditorias: faltam revisão de segurança das entradas (links compartilháveis, preços, histórico) e teste com leitor de tela real.
7. CI remoto (GitHub Actions): precisa de decisão do dono por causa de possível custo em repo privado.

## Como reprocessar o LiDAR do GeoSampa (manual)
Os derivados já estão no repositório (ADR-028). Só é preciso refazer se mudar o método ou a área.
1. Baixar no navegador, em geosampa.prefeitura.sp.gov.br (o portal pede CAPTCHA, que só o dono resolve):
   - Camadas → 2.01 Articulação de Imagens → **MDT 2020 Articulação** e **MDS 2020 Articulação**;
   - as 16 folhas usadas: 3315-133, 134, 161, 162, 163, 164 (estádio), 213, 214, 241, 242, 243, 244, 331, 332, 411, 412;
   - salvar em `venues/morumbi/sources/geosampa/` (MDT) e `venues/morumbi/sources/geosampa/mds/` (MDS); a pasta é ignorada pelo Git.
2. Instalar as dependências num venv: `pip install -r tools/venue-build/lidar/requirements.txt`.
3. Converter (rode com `python -I`):
   - relevo: `mdt_to_grid.py --venue venues/morumbi/venue.json --out venues/morumbi/sources/terrain-mdt.json venues/morumbi/sources/geosampa/3315-*.zip`;
   - prédios e árvores: `mds_extract.py --venue venues/morumbi/venue.json --out venues/morumbi/sources/lidar-surface.json venues/morumbi/sources/geosampa/mds/*.zip`;
   - fosso e pintura: `node tools/venue-build/lidar/export-infield-clip.ts venues/morumbi/venue.json clip.json` e depois `infield_paint.py --clip clip.json --out venues/morumbi/sources/lidar-infield.json <folhas 161–164 do MDS>` (`--debug-png` grava a classificação para conferir).
4. Rodar `npm run venue:build` e conferir no log: gramado medido, número de prédios e árvores.
5. Licença: CC BY-SA, "© Produzido por SMUL-PMSP-PRODAM - CC-BY-SA". Antes de publicar, ver a condição da ADR-028.

## Decisões pendentes do dono
- Publicação de dados GeoSampa (CC BY-SA) junto com o OSM (ODbL) no mesmo arquivo: revisar antes de publicar (ADR-028).
- Licença do código e publicação: o repositório segue privado e nada foi publicado.
- Escudo e letreiro: autorizados pelo dono só para uso não comercial e privado (ADR-021). Qualquer publicação pública exige revisão de direitos.
- Fonte de preços: hoje só o usuário informa.
- Pedido de plantas à FAU-USP ou ao clube para validar os perfis (B11).

## Armadilhas conhecidas
- Rode os testes com `npm test`. Com cwd `c:\` (letra minúscula), o `npx vitest` direto falha em todos os arquivos com "reading 'config'" (GAP-06).
- O Overpass público pode retornar 502 por falta de capacidade. O script tenta 3 vezes com espera exponencial.
- O CSP de produção só é injetado no build, então o `vite dev` não o aplica.
