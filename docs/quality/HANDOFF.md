# HANDOFF — estado para retomada

Atualizado em 2026-12-24. A PR #5 (`0.2.0-rc.1`) foi integrada na `main` em `37f8aef`, a pedido do dono, com o CI verde.

## Leia primeiro
[AGENTS.md](../../AGENTS.md), [fidelity-matrix](../research/fidelity-matrix.md), [BUILD_LEDGER](BUILD_LEDGER.md) e [adr-log](../decisions/adr-log.md) (as decisões da PR #5 são da ADR-030 à ADR-042).

## O que a PR #5 trouxe
- **Licenças e marca:** entorno separado por licença; escudo e letreiro fora do produto.
- **Cálculo:** bancos, placas, telões, mastros e anel de LED contam na visão e na sombra; faixa de incerteza por deslocamento da arquibancada; passeio de 4 m no topo medido no LiDAR.
- **Cena:** céu e luz procedurais, fachada aberta com vigas, rótulos sem sobreposição.
- **Interface:** redesenho claro e escuro, português e inglês, corte interativo, barra de horário, layout a partir de 320 px.
- **Correções:** Comparar com dois lugares, link de comparação, bandeiras que tapavam o campo.
- **Editor (M12):** medidas das arquibancadas com prévia no corte, desfazer e exportar.
- **Desempenho:** início ~3,5× mais rápido, 60 quadros por segundo em GPU integrada em qualquer qualidade, a 1080p (ADR-041, ADR-044, ADR-045) e benchmarks em GPU real (`npm run bench:browser`).
- **Portfólio:** README em dois idiomas, estudo de caso, roteiro de vídeo, CI em PR e site que se publica sozinho.

## Fila
1. GPU integrada: na meta em 1080p, com folga pequena de perto (p95 de até 16,4 ms para 16,7). Telas maiores não foram medidas; o que resta é quase só pixel.
2. Segundo estádio real (M13): BLOCKED. Precisa das folhas LiDAR de outra área (o portal pede CAPTCHA, só o dono baixa) ou de outra fonte aberta com alturas.
3. Portões 2/15/16/18: falta fonte com posição.
4. Perfil do nível intermediário e luminárias dos postes: falta fonte.
5. B08 (celular físico), B11 (fotos calibradas) e B12 (estudo com pessoas): dependem do dono.
6. Teste com leitor de tela real.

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

## Demonstração pública
No ar desde 2026-12-25 em [soturine.github.io/Morumbi360](https://soturine.github.io/Morumbi360/). Cada mudança na `main` que não seja só documentação publica o site de novo (`demo.yml`, ADR-043). Se os testes do workflow falharem, a versão anterior continua no ar. Também dá para disparar à mão em Actions → "Publicar site".

## Decisões pendentes do dono
- **Histórico do Git:** commits antigos ainda têm o desenho do escudo e o arquivo de entorno com licenças misturadas. Remover exige reescrever o histórico.
- **Plantas:** pedido à FAU-USP ou ao clube para validar os perfis (B11).

## Armadilhas conhecidas
- Rode os testes com `npm test`. Com cwd `c:\` (letra minúscula), o `npx vitest` direto falha em todos os arquivos com "reading 'config'" (GAP-06).
- O Overpass público pode retornar 502 por falta de capacidade. O script tenta 3 vezes com espera exponencial.
- `npm run bench:browser` mede o `dist`: faça o build antes, feche outros programas e não rode outra coisa junto. Ele se recusa a medir com a CPU acima de 25%.
- Se um preview do Vite ficar aberto (porta 4173, por exemplo), o próximo não sobe: o Vite acusa "another Vite preview process".
- A porta 4190 é bloqueada pelos navegadores. O preview do Vite sai se a entrada padrão fechar.
- O CSP de produção só é injetado no build, então o `vite dev` não o aplica.
