# HANDOFF — estado para retomada

Atualizado em 2026-12-19 (ciclo 4). Branch de trabalho: `feat/integral-run`, enviada ao remoto privado. `main` contém a documentação M0 e a PR #1.

## Estado atual
- O core, os venue packs (Morumbi 0.3.0 e sintético), o app web, os elementos do estádio e o entorno OSM estão implementados e testados.
- Unitários: 86. E2E funcionais: 20 + 2 pulados. Benchmarks do core gravados.
- Leia primeiro, nesta ordem: [AGENTS.md](../../AGENTS.md), [fidelity-matrix](../research/fidelity-matrix.md), [BUILD_LEDGER](BUILD_LEDGER.md) e [adr-log](../decisions/adr-log.md).

## Próximos passos (em ordem)
1. Relevo melhor: verificar a licença e o acesso ao MDT LiDAR do GeoSampa, para substituir o SRTM de ~30 m.
2. Benchmarks de navegador em GPU real: precisam da máquina do dono (B01–B04, B06–B09).
3. Elementos ainda ausentes: cabines de imprensa e tribuna (posição UNKNOWN), placas de publicidade, portões sem posição. Só com fonte.
4. Editor/CLI de venue pack (M12) e segundo estádio real (M13).
5. Auditorias: `npm audit`, acessibilidade (axe) e segurança (CSP, entradas).
6. Investigar a falha intermitente do vitest (ver BUILD_LEDGER).

## Decisões pendentes do dono
- Licença do código e publicação: o repositório segue privado e nada foi publicado.
- Escudo e letreiro: autorizados pelo dono só para uso não comercial e privado (ADR-021). Qualquer publicação pública exige revisão de direitos.
- Fonte de preços: hoje só o usuário informa.
- Pedido de plantas à FAU-USP ou ao clube para validar os perfis (B11).

## Armadilhas conhecidas
- O vitest precisa de no máximo 4 workers nesta máquina (ver `vitest.config.ts`).
- O Overpass público pode retornar 502 por falta de capacidade. O script tenta 3 vezes com espera exponencial.
- O CSP de produção só é injetado no build, então o `vite dev` não o aplica.
