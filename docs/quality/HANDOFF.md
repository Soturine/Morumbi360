# HANDOFF — estado para retomada

Atualizado em 2026-12-19 (ciclo 6, depois da auditoria externa). Branch de trabalho: `feat/integral-run`, enviada ao remoto privado. `main` contém a documentação M0 e a PR #1.

## Estado atual
- O core, os venue packs (Morumbi 0.3.0 e sintético), o app web, os elementos do estádio e o entorno OSM estão implementados e testados.
- Unitários: 124 (`npm test`; não use `npx vitest` direto de um cwd `c:\`). E2E: 20 funcionais e 2 de acessibilidade aprovados, 2 pulados no celular. Benchmarks em árvore limpa: `docs/quality/benchmarks/core-2026-12-19-28dcbc8.json`.
- A auditoria externa de 2026-12-19 foi respondida item a item em [audit-2026-12-19-response.md](audit-2026-12-19-response.md). Os documentos de estado foram sincronizados: README, roadmap, rastreabilidade e arquitetura implementada. Benchmarks do core gravados.
- Leia primeiro, nesta ordem: [AGENTS.md](../../AGENTS.md), [fidelity-matrix](../research/fidelity-matrix.md), [BUILD_LEDGER](BUILD_LEDGER.md) e [adr-log](../decisions/adr-log.md).

## Próximos passos (em ordem)
1. Relevo LiDAR: o pipeline está pronto (ADR-022), faltam os dados. Veja "Como ingerir o MDT do GeoSampa" abaixo.
2. Benchmarks de navegador em GPU real: precisam da máquina do dono (B01–B04, B06–B09).
3. Elementos ainda ausentes: cabines de imprensa e tribuna (posição UNKNOWN), placas de publicidade, portões sem posição. Só com fonte.
4. Editor/CLI de venue pack (M12) e segundo estádio real (M13).
5. Auditorias: `npm audit` e axe estão feitos (0 achados depois da correção; ver ledger, ciclo 5b). Faltam revisão de segurança das entradas (links compartilháveis, preços) e teste com leitor de tela real.
6. Abrir a PR de `feat/integral-run` para `main` com relatório, riscos e pendências. Só integrar depois dos gates aplicáveis e da revisão do dono.
7. CI remoto (GitHub Actions): precisa de decisão do dono por causa de possível custo em repo privado.

## Como ingerir o MDT do GeoSampa (manual)
1. Baixar os arquivos no navegador, em geosampa.prefeitura.sp.gov.br:
   - Download de dados → Imagens/MDC → MDT 2017;
   - as quadrículas que cobrem o estádio e uns 600 m em volta, provavelmente 2 a 4 folhas;
   - o portal pede um CAPTCHA, que o dono resolve.
2. Instalar as dependências num venv: `pip install -r tools/venue-build/lidar/requirements.txt`.
3. Converter, com os .zip ou .laz baixados:
   `python -I tools/venue-build/lidar/mdt_to_grid.py --venue venues/morumbi/venue.json --out venues/morumbi/sources/terrain-mdt.json <arquivos>`.
4. Rodar `npm run venue:build` e conferir no log a sobreposição e o deslocamento em relação ao SRTM.
5. Licença: não há licença explícita. Para uso privado é aceitável, mas antes de publicar é preciso confirmar com a Prefeitura.
   - O `terrain-mdt.json` gerado é dado derivado. Decidir com o dono se ele entra no repositório.

## Decisões pendentes do dono
- MDT GeoSampa: baixar as quadrículas (só o dono passa pelo CAPTCHA) e decidir se o dado derivado é versionado.
- Licença do código e publicação: o repositório segue privado e nada foi publicado.
- Escudo e letreiro: autorizados pelo dono só para uso não comercial e privado (ADR-021). Qualquer publicação pública exige revisão de direitos.
- Fonte de preços: hoje só o usuário informa.
- Pedido de plantas à FAU-USP ou ao clube para validar os perfis (B11).

## Armadilhas conhecidas
- Rode os testes com `npm test`. Com cwd `c:\` (letra minúscula), o `npx vitest` direto falha em todos os arquivos com "reading 'config'" (GAP-06).
- O Overpass público pode retornar 502 por falta de capacidade. O script tenta 3 vezes com espera exponencial.
- O CSP de produção só é injetado no build, então o `vite dev` não o aplica.
