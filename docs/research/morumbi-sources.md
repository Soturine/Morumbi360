# Fontes e reconstrução do Morumbi

## Inventário inicial
- [Ficha técnica oficial](https://www.saopaulofc.net/estrutura/morumbis/): valores históricos reportados na conversa — capacidade total 66.795, comercializável 66.435, campo 105 × 68 m, área construída 112.904 m², pista 450 m, três níveis, 81 bares/lanchonetes e 51 banheiros. Referência de alvará 2023 mencionada; revalidar cada número e configuração atual antes de uso.
- [FAU-USP item 11137](https://www.acervos.fau.usp.br/item/11137), [item 11136](https://www.acervos.fau.usp.br/item/11136): acervo Vilanova Artigas, plantas históricas (escalas 1:50 e 1:20 reportadas). Obter documentos completos, autorização e confrontar com reformas.
- [História do projeto](https://www.saopaulofc.net/a-primeira-visao-do-morumbis/).
- [Mapa dos setores](https://www.estadiodomorumbi.com/setores-do-estadio-do-morumbi/), [mapa geral](https://www.estadiodomorumbi.com/mapa-estadio-do-morumbi/), [BIS](https://www.bis.com.br/bis/morumbis/), [SPFC Ticket](https://www.spfcticket.net/), [tour virtual](https://tricolorvirtualexperience.net/).
- [SketchUp 1](https://embed-3dwarehouse-classic.sketchup.com/model/514ca87cde095309566b474a8e50c2f1/Est%C3%A1dio-do-Morumbi), [SketchUp 2](https://3dwarehouse.sketchup.com/model/9787a3ea7d3841f71f4795067e874b48/estadio-morumbi), [SketchUp 3](https://embed-3dwarehouse-classic.sketchup.com/model/c4609cb37069f42ccf1df963c215ee35/Est%C3%A1dio-C%C3%ADcero-Pompeu-de-Toledo-Morumbi), [conceito de reforma](https://embed-3dwarehouse-classic.sketchup.com/model/1a28fcc5-8184-46cc-be4d-a867c5d0f3f3/Conceito-reforma-do-est%C3%A1dio-morumbi), [Cults3D](https://cults3d.com/pt/modelo-3d/arquitetura/sao-paulo-morumbi-spfc-estadio-cicero-pompeu-de-toledo-stl-3mf).
- [FIFA stadium guidelines](https://publications.fifa.com/en/football-stadiums-guidelines/): estudar sightlines/C-value e requisitos pertinentes; não declarar certificação.

## Pipeline
Inventariar plantas, cortes, fotos e mapas com direitos e data; registrar unidade SI, orientação geográfica, origem e sistema de coordenadas; usar campo como referência inicial apenas após verificação; reconstruir perfis, níveis, corredores e setores; comparar fotos calibradas de pontos conhecidos; gerar fileiras e posições procedurais; modelar fachada e detalhes no Blender; exportar GLB otimizado; validar dimensões, capacidade por setor e mapeamento 2D/3D. Não forçar capacidade a coincidir com número publicado inventando assentos.

Cada atributo deve carregar origem, data, versão, licença, método, erro/incerteza e classificação Verified / Documented / Reconstructed / Estimated / Synthetic. Registrar divergências e dados faltantes. Não publicar plantas/fotos/modelos sem direitos. Dados de acesso e ocupação devem vir de fonte autorizada.

## Abordagens
Procedural: parametrização, eficiência e testes, mas dificuldade em irregularidades reais. Blender/CAD/BIM: controle de detalhes, exige referência. Fotogrametria: captura autorizada e calibrada, processamento e limpeza. Gaussian Splatting/NeRF: camada visual experimental, não substitui mesh semântica para métricas. Potencial aprendizado compartilhado com Volumora, sem dependência obrigatória.

## Versões
Layouts por época (1960, baseline atual, shows, reformas futuras somente documentadas), configuração por evento e validade temporal. Não confundir render conceitual de reforma com realidade. Identificar setores numerados, livres, indisponíveis e acessíveis; não deduzir números ou rotas de fotos. Não realizar captura por drone sem autorizações.
