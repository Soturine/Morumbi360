# TDD preliminar: geometria, contratos e algoritmos

> **Estado (2026-12-19):** TDD preliminar. Os contratos reais estão em `packages/stadium-core/src/contracts.ts` (schema 1.1.0) e os referenciais em `geometry/frames.ts`. Desde a ADR-023 o ENU é elipsoidal (ECEF), não equirretangular.
Proposta para M0/M1; não é código implementado nem certificação. Validar fórmulas, tolerâncias e versão de dependências antes de consolidar.

## Coordenadas
Unidades SI. Espaço de domínio: X leste local do campo, Y vertical, Z eixo longitudinal definido pelo layout (convenção do projeto, não norte geográfico). Origem no centro do gramado, plano Y=0; definir explicitamente orientação do eixo longitudinal, handedness e transformação para norte verdadeiro e renderer. Campo histórico 105 x 68 m sujeito a confirmação: X ±34, Z ±52,5. Coordenadas geográficas separadas em WGS84; fuso IANA America/Sao_Paulo. Matriz de transformação única, invertível e testada. Nunca assumir que setor leste corresponde diretamente ao X positivo sem validar orientação real.

## Estrutura-alvo detalhada
```text
Morumbi360/
  apps/web/src/{features,components,routes,state,adapters}/
  apps/venue-editor/                        # futuro
  packages/stadium-core/src/{domain,ports}/
  packages/data-contracts/src/{schemas,migrations}/
  packages/geometry/src/{profiles,curves,rows,transforms}/
  packages/seat-mapping/src/{positions,adjacency,picking}/
  packages/camera/src/{pose,projection,transition}/
  packages/renderer/src/{scene,instancing,lod,assets}/
  packages/visibility/src/{raycast,cvalue,sampling}/
  packages/environment/src/{solar,shadow,lighting}/
  packages/simulation/src/{crowd,players,audio}/
  packages/recommendation/src/{filters,scoring,groups}/
  packages/navigation/src/{graph,poi}/
  packages/ui/
  venues/morumbi/{stadium.json,geometry.json,sections.json,seats.json,gates.json,accessibility.json,sources.json,layouts/,assets/}
  venues/synthetic-test-venue/
  tools/{blender,asset-pipeline,geometry-validation,benchmarks}/
  tests/{unit,integration,e2e,visual,performance,accessibility,fixtures}/
  docs/
  pnpm-workspace.yaml
  package.json
```
Introduzir conforme necessidade, não criar pacotes vazios. Interfaces de domínio serializáveis, sem objetos Three.js; renderer traduz vetores e mapas de instâncias. Dependências unidirecionais, checadas por lint/architecture test.

## Contratos candidatos
```ts
type Vec3 = readonly [number, number, number];
type Confidence = "Verified" | "Documented" | "Reconstructed" | "Estimated" | "Synthetic";
interface Evidence {
  sourceId: string;
  observedAt: string;
  classification: Confidence;
  licenseStatus: "unknown" | "reference-only" | "approved";
  method: string;
  uncertaintyMeters?: number;
}
interface Position {
  id: string;
  venueId: string;
  layoutId: string;
  sectionId: string;
  blockId: string;
  rowId: string;
  number?: string;
  kind: "numbered" | "virtual";
  position: Vec3;
  rotation: Vec3;
  eyePosition: Vec3;
  accessible?: boolean;
  evidence: Evidence[];
}
interface ViewMetrics {
  physicalVisibility: number;
  inFrameVisibility: number;
  distanceToCenter: number;
  nearGoalDistance: number;
  farGoalDistance: number;
  horizontalAngleRad: number;
  verticalAngleRad: number;
  clearanceCm?: number;
  obstructionTypes: string[];
  scenarioId: string;
  methodologyVersion: string;
  uncertainty?: number;
}
```
Validar JSON Schema/Zod; schemas, packs, assets e métricas versionados separadamente. Rotação: definir Euler order ou quaternion em ADR; graus só na UI. Campos opcionais desconhecidos não viram zero. Manifest com SHA-256 dos assets, origem, licença, tamanho, unidade e versão. Identificador lógico separado de instanceId de GPU. Layout imutável após publicação, novas versões com migração explícita. Cache key inclui layout, posição, cenário, altura/FOV e versão do algoritmo.

## Geometria
Curvas paramétricas por nível e segmentos; amostrar por comprimento de arco, não por ângulo uniforme se curva não circular. Cada fila tem perfil de altura, profundidade, espaçamento e corredor; gerar somente posições dentro de polígono autorizado. Capacidade = contagem validada de posições comerciais + capacidade livre documentada, não número de cadeiras virtuais. Acessibilidade precisa de geometria e dados próprios; não inferir pelo tamanho de um espaço.

## Linha de visão
Para seção vertical e ponto focal conhecido, considere D = distância horizontal da pessoa à frente ao alvo, T = distância horizontal entre fileiras, N = diferença de altura dos olhos, R = altura dos olhos da pessoa à frente relativa ao alvo. Folga C = D*(N+R)/(D+T) - R, com D,T positivos; expressar em cm. É folga em relação aos olhos da pessoa à frente, não altura livre sobre a cabeça. Para obstáculo real, calcular altura da interseção do segmento olho→alvo menos altura do obstáculo. Exemplo sintético D=10, T=0.8, N=0.2, R=2 => C≈0.037 m. Verificar contra [FIFA — Stadium Bowl](https://publications.fifa.com/es/football-stadiums-guidelines/general-process-guidelines/design/stadium-bowl/); não interpretar diretriz como certificado.

## Visibilidade e heatmaps
Amostras determinísticas do campo em grade estratificada com área de célula ponderada. Para cada amostra, segmento olho→ponto; colisão antes do ponto (epsilon documentado) com mesh opaca marca bloqueio físico. Separar frustum/FOV, objetos transparentes e obstruções dinâmicas. Fração visível = soma das áreas visíveis / soma das áreas amostradas; estimar convergência com resolução crescente, publicar cenário e erro. Raycast BVH, processamento em worker ou pré-cálculo, cancelamento de jobs obsoletos. Heatmap agrega por posição ou bloco com metodologia explícita; sem métricas desconhecidas coloridas como zero.

## Câmera, ambiente e recomendação
Distância euclidiana e distância horizontal nomeadas separadamente. Ângulos via atan2 com quadrante correto; FOV explicitamente vertical/horizontal e aspect ratio; mesma lente ao comparar. Sol: biblioteca validada por efemérides (spike SunCalc/alternativa), lat/lon, UTC, fuso e norte; sombra em mesh; clima real não inferido. Jogadores/torcida seedados; LOD e sprites distantes. Web Audio API com mute e controle; Drei opcional se R3F adotado.
Recomendação: filtros duros primeiro; normalizar critérios comparáveis [0,1], score = soma(w_i * u_i)/soma(w_i), tratar pesos zero e ausência de dados, explicar contribuição de cada critério. Preços monetários em centavos, BRL, categoria e evento. Nunca utilizar score como probabilidade de satisfação. Grupos: percorrer segmentos de fileira O(n), sequência livre contínua conforme inventário autorizado ou demo; não atravessar corredor; desempate por preferência e custo. Se disponibilidade desconhecida, retornar somente sugestões de região.

## Fixtures analíticas
Campo sem obstáculos; parede que bloqueia metade; obstáculo atrás do alvo; raio paralelo; fronteira de corredor; posições coincidentes inválidas; layout vazio; vértice na borda; 2D→3D→2D; C-value sintético; alteração de postura; preço ausente; pesos todos zero; grupos 2–6 com corredor; atualização de layout e cache obsoleto. Tolerâncias devem vir de análise numérica e calibração, não de ajuste para fazer teste passar.
