# HANDOFF — estado para retomada

Atualizado em 2026-12-19. Branch de trabalho: `feat/integral-run`, enviada ao remoto privado. `main` contém a documentação M0 e a PR #1.

## Estado atual
- O core, os venue packs (Morumbi 0.3.0 e sintético), o app web, os elementos do estádio e o entorno OSM estão implementados e testados.
- Unitários: 86. E2E funcionais: 20 + 2 pulados. Benchmarks do core gravados.
- Leia primeiro, nesta ordem: [AGENTS.md](../../AGENTS.md), [fidelity-matrix](../research/fidelity-matrix.md), [BUILD_LEDGER](BUILD_LEDGER.md) e [adr-log](../decisions/adr-log.md).

## Próximos passos (em ordem)
1. **Relevo**: SRTM (ou GeoSampa, se a licença permitir) para o entorno. O estádio fica no nível do próprio pé.
2. **Escudo e letreiro**: o dono autorizou uma versão própria (não comercial, repositório privado). Fazer em vetor próprio, registrar em ADR e revisar direitos antes de qualquer publicação.
3. **Faixas atrás dos gols**: refazer como áreas, não como fitas, seguindo a foto aérea.
4. Benchmarks de navegador em GPU real: precisam da máquina do dono (B01–B04, B06–B09).
5. Editor/CLI de venue pack (M12) e segundo estádio real (M13), além do sintético.
6. Auditorias: `npm audit`, revisão de acessibilidade (axe) e segurança da CSP.

## Decisões pendentes do dono
- Licença do código e publicação: o repositório segue privado e nada foi publicado.
- Uso do escudo, letreiro e nomes em qualquer publicação pública.
- Fonte de preços: hoje só o usuário informa.
- Pedido de plantas à FAU-USP ou ao clube para validar os perfis (B11).

## Armadilhas conhecidas
- O vitest precisa de no máximo 4 workers nesta máquina (ver `vitest.config.ts`).
- O Overpass público pode retornar 502 por falta de capacidade. O script tenta 3 vezes com espera exponencial.
- O CSP de produção só é injetado no build, então o `vite dev` não o aplica.
