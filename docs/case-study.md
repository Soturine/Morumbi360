# Estudo de caso: Morumbi360

[English](case-study.en.md)

## O problema

Quem compra ingresso para o Morumbi escolhe um setor pelo nome e pelo preço. Não dá para saber, antes, o que se vê dali, se o sol vai bater no rosto às 16h ou se o banco de reservas tapa a lateral do campo.

Já existem visualizadores de estádio. Eles dependem do operador de ingressos e raramente dizem de onde vêm as medidas. O Morumbi360 parte de dados públicos e mostra, para cada número, a fonte e a margem.

## Os dados

Não há planta pública do estádio. O modelo foi montado com três tipos de fonte:

- **LiDAR de 2020 da Prefeitura de São Paulo:** relevo, perfis das arquibancadas térrea e superior, fosso, bancos, telões, treliças, 1.467 edificações e 2.380 árvores.
- **OpenStreetMap:** contorno do estádio, gramado, pista e ruas.
- **Documentos e reportagens:** capacidades, nomes de setores e tribunas.

O anel intermediário fica embaixo do superior, e o LiDAR, que vê de cima, não o alcança. O perfil dele é uma estimativa, com margem de ±2,5 m, e aparece assim no app.

## As decisões que mais pesaram

**O motor não sabe desenhar.** Geometria, visão, sol e recomendação ficam num pacote TypeScript sem three.js. Por isso os cálculos têm testes de propriedade e rodam num worker, e um estádio novo é um arquivo de dados.

**O número e a imagem usam a mesma geometria.** A porcentagem de campo visível sai de raios lançados dos olhos até uma grade de pontos no gramado, contra a mesma malha que gera o 3D.

**Cada arquivo de dados tem uma licença.** As condições do OpenStreetMap (ODbL) e do GeoSampa (CC BY-SA) não se misturam bem. Os dados ficam em arquivos separados e só se juntam na memória do navegador.

## O que deu errado

Quase todos estes erros passaram por testes verdes. A maioria apareceu ao olhar a tela ou ao desconfiar de um número bom demais.

| Erro | Como apareceu | Correção |
|---|---|---|
| O estádio inteiro estava espelhado | Numa foto aérea, as piscinas do clube ficavam do lado oposto | Conversão de eixos num lugar só, com teste de regressão |
| O app dizia "100% visível" atrás do banco de reservas | Os bancos eram desenhados, mas não entravam na conta | Entraram. No térreo escondem 6 pontos percentuais em média e 31 no pior lugar |
| Uma bandeira decorativa tapava o gramado enquanto o painel dizia 100% | Captura de tela da visão do lugar | A bandeira foi para a última fileira |
| A margem de incerteza ia de 0% a 100% em lugares bons | O número era absurdo para a imagem ao lado | O teste movia uma arquibancada e deixava o anel de LED parado na frente dos olhos. Agora o conjunto se move junto |
| Ao comparar dois lugares, a coluna A nunca carregava | Captura de tela do painel | Um cálculo cancelava o outro. Cada lugar ganhou a própria fila |
| Em máquina lenta, o aviso de link inválido sumia antes de ser lido | O primeiro CI, sem placa de vídeo, reprovou por tempo | O aviso conta só o tempo em que a tela responde, e a animação da torcida para quando pesa |

A lição prática: o teste automatizado confirma o que alguém já pensou em perguntar. Aqui, olhar a imagem ao lado do número achou mais defeitos.

## O que ainda não se sabe

- A vista calculada nunca foi comparada com fotos calibradas do estádio. Até lá, nenhum dado é classificado como `VERIFIED`.
- Os limites entre setores são estimados, e não há numeração pública de assentos.
- O desempenho em celulares reais não foi medido, e ninguém de fora testou a usabilidade.

## Onde olhar no código

- [Cálculo de visão](../packages/stadium-core/src/analysis/) e [obstáculos](../packages/stadium-core/src/geometry/occluders.ts)
- [Cena 3D](../apps/web/src/engine/) e [worker de análise](../apps/web/src/workers/analysis.worker.ts)
- [Extração do LiDAR](../tools/venue-build/lidar/)
- [Matriz de fidelidade](research/fidelity-matrix.md) e [decisões](decisions/adr-log.md)
