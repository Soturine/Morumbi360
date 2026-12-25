# Licenças dos dados

O repositório junta código próprio e dados de terceiros com licenças diferentes. Cada arquivo de dados tem **uma** licença, e os dados de licenças diferentes ficam em arquivos separados ([ADR-031](docs/decisions/adr-log.md)).

| Arquivo | Conteúdo | Origem | Licença |
|---|---|---|---|
| `venues/morumbi/sources/osm-extract.json`, `osm-context.json` | Contornos do estádio, gramado, pista, portões, ruas e áreas | OpenStreetMap | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| `venues/morumbi/context-osm.json` | Ruas, áreas e rótulos no frame do campo | Derivado do OSM | ODbL 1.0 |
| `venues/morumbi/sources/terrain-mdt.json`, `lidar-surface.json`, `lidar-infield.json` | Relevo, edificações, árvores, fosso e pintura | GeoSampa, MDT e MDS 2020 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `venues/morumbi/context-surface.json` | Relevo, edificações e árvores no frame do campo | Derivado do GeoSampa | CC BY-SA 4.0 |
| `venues/morumbi/sources/terrain-dem.json` | Relevo de ~30 m, usado só fora da cobertura do MDT | Terrain Tiles (SRTM, NASA/USGS) | Domínio público, com atribuição |
| `venues/morumbi/curated.json` | Fatos com fonte (capacidades, setores, datas) e curadoria do projeto | Várias, citadas item a item | Fatos citados; curadoria sem licença definida |
| `venues/morumbi/venue.json` | Pack gerado: cada elemento cita as próprias fontes em `sourceIds` | OSM (contornos, pista, raias, portões), GeoSampa (perfis, pintura, fosso, treliças, telões, bancos, túneis) e fatos citados | Por elemento: ODbL 1.0 para o que cita `osm`; CC BY-SA 4.0 para o que cita `geosampa-*` |
| `venues/synthetic-oval/` | Estádio fictício de teste | Gerado pelo projeto | Sem licença definida |

## Atribuições obrigatórias
- © OpenStreetMap contributors, ODbL 1.0 ([openstreetmap.org/copyright](https://www.openstreetmap.org/copyright)).
- © Produzido por SMUL-PMSP-PRODAM - CC-BY-SA (GeoSampa, MDT e MDS 2020), licença CC BY-SA 4.0. Os dados foram convertidos, reamostrados e simplificados por este projeto.
- Elevação: Terrain Tiles (Mapzen/AWS Open Data), derivado de SRTM (NASA/USGS).

As mesmas atribuições aparecem no app, na aba **Fontes**, e valem para capturas de tela e vídeos.

## Fontes consultadas (2026-12-24)
- [Licença dos dados do GeoSampa](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa): CC BY-SA 4.0; os dados não são de domínio público e devem ser republicados nas mesmas condições.
- [OSMF, Licence Compatibility](https://osmfoundation.org/wiki/Licence/Licence_Compatibility): as licenças CC BY-SA constam como incompatíveis para inclusão no OSM.
- [OSMF, Collective Database Guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline): cada tipo de dado deve vir inteiro do OSM ou inteiro de fora. Por isso nenhuma edificação do OSM completa as do LiDAR.

Isto é uma leitura técnica das licenças, não um parecer jurídico.

## Fonte tipográfica
Archivo Variable, © The Archivo Project Authors, [SIL Open Font License 1.1](https://openfontlicense.org/), pelo pacote `@fontsource-variable/archivo`. Os arquivos vão junto com o build.

## Código
O código está sob a [licença MIT](https://github.com/Soturine/Morumbi360/blob/main/LICENSE) ([ADR-032](docs/decisions/adr-log.md)). Ela não cobre os arquivos de `venues/`: cada um segue a tabela acima.

## Marcas
O projeto não é do São Paulo FC nem é afiliado ao clube. Escudo e letreiro não são reproduzidos ([ADR-030](docs/decisions/adr-log.md)). Nomes de setores e patrocinadores aparecem só como identificação, com fonte.
