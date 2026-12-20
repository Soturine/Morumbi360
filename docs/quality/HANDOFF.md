# HANDOFF — estado para retomada

Atualizado em 2026-12-20 (ciclo 9, portões, anel de LED, gramado). Branch de trabalho: `feat/integral-run`, enviada ao remoto privado. `main` contém a documentação M0 e a PR #1.

## Estado atual
- O core, os venue packs (Morumbi 0.5.0 e sintético), o app web, os elementos do estádio e o entorno estão implementados e testados. O relevo, os perfis, o interior (escudo, bancos, túneis, fosso, pintura) e os prédios e árvores do entorno foram medidos na nuvem LiDAR 2020 do GeoSampa (ADR-028, ADR-029).
- Unitários: 146 (`npm test`; não use `npx vitest` direto de um cwd `c:\`). E2E: 27 aprovados e 5 pulados (ciclo 9; a `shots.spec` precisou de limite maior). Benchmarks em árvore limpa: `docs/quality/benchmarks/core-2026-12-19-28dcbc8.json`.
- A auditoria externa de 2026-12-19 foi respondida item a item em [audit-2026-12-19-response.md](audit-2026-12-19-response.md). Os documentos de estado foram sincronizados: README, roadmap, rastreabilidade e arquitetura implementada. Benchmarks do core gravados.
- Leia primeiro, nesta ordem: [AGENTS.md](../../AGENTS.md), [fidelity-matrix](../research/fidelity-matrix.md), [BUILD_LEDGER](BUILD_LEDGER.md) e [adr-log](../decisions/adr-log.md).

## Próximos passos (em ordem)
1. Portões 2/15/16/18: só a rua é conhecida (trecho tracejado na planta). O LiDAR não resolve. Falta uma fonte com posição: foto de rua datada, planta do clube ou mapeamento no OSM (Overpass estava indisponível em 2026-12-20; vale tentar de novo com `barrier=gate`/`entrance`).
2. Benchmarks de navegador em GPU real: precisam da máquina do dono (B01–B04, B06–B09).
3. Fidelidade:
   - Já medidos no LiDAR: perfis, escudo, bancos, túneis, fosso, pintura, prédios e árvores. A faixa preta lateral foi resolvida (são ondas sobre grama).
   - Faltam: placas de publicidade junto ao campo (móveis, sem fonte com dimensão), posição dos portões 2/15/16/18 (só a rua é conhecida) e a posição das treliças de refletores (o LiDAR mostra estruturas altas a ~106–110 m do centro nos lados leste e oeste: conferir).
   - Só avançar com fonte.
4. Editor/CLI de venue pack (M12) e segundo estádio real (M13).
5. Auditorias: `npm audit` e axe estão feitos (0 achados depois da correção; ver ledger, ciclo 5b). Faltam revisão de segurança das entradas (links compartilháveis, preços) e teste com leitor de tela real.
6. PR #2 (rascunho) aberta de `feat/integral-run` para `main`, com relatório, riscos e checklist. Não integrar sem a revisão do dono.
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
