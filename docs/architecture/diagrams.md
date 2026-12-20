# Diagramas Mermaid — arquitetura-alvo

> **Estado (2026-12-19):** diagramas da arquitetura-ALVO. Os diagramas do que existe estão em [current-architecture.md](current-architecture.md).
Diagramas de projeto, não de componentes existentes. A arquitetura inicial é estática; integrações tracejadas são futuras.

## Contexto
```mermaid
flowchart LR
    F[Torcedor] --> W[Morumbi360 Web PWA]
    W --> V[Venue packs versionados]
    W --> L[Preferências locais]
    W --> T[Canal oficial de ingressos]
    A[Autor de dados] --> P[Pipeline de assets]
    P --> V
    W -. futuro .-> API[API autorizada ou comunitária]
```

## Componentes e dependências
```mermaid
flowchart TD
    UI[React UI] --> State[Estado compartilhado]
    UI --> Map[Mapa 2D e fallback]
    UI --> Render[Adaptador Three.js]
    State --> Core[Stadium Core]
    Map --> Core
    Render --> Core
    Core --> Contracts[Contratos de domínio]
    Core --> G[Geometria e assentos]
    Core --> C[Câmeras]
    Core --> V[Visibilidade]
    Core --> R[Recomendação e grupos]
    Core --> E[Ambiente e simulação]
    Core --> N[Navegação]
    G --> Contracts
    C --> Contracts
    V --> G
    R --> V
    E --> G
    N --> Contracts
    Packs[Venue Registry] --> Contracts
    Packs --> G
    V --> Worker[Adaptador Web Worker]
    Render --> Assets[GLB e texturas]
```
Core e funções matemáticas não importam React nem Three.js. Worker é uma fronteira de execução: idealmente o adaptador chama o algoritmo puro, sem dependência de APIs do browser no algoritmo.

## Jornada do usuário
```mermaid
flowchart TD
    Start[Home e próximos jogos] --> Mode{Modo}
    Mode -->|Explorar| Venue[Estádio 3D ou 2D]
    Mode -->|Partida| Event[Preços e informações com fonte]
    Event --> Venue
    Venue --> Sector[Selecionar setor]
    Sector --> Policy{Ocupação}
    Policy -->|Numerada e documentada| Seat[Escolher bloco fileira assento]
    Policy -->|Livre ou desconhecida| Region[Escolher posição virtual aproximada]
    Seat --> View[Perspectiva em primeira pessoa]
    Region --> View
    View --> Compare[Comparar métricas fotos e cenário]
    Compare --> Fav[Salvar ou compartilhar]
    View --> Other[Experimentar outro lugar]
    Other --> Sector
    Fav --> Ticket[Ir ao canal oficial]
```

## Sequência de seleção 2D/3D
```mermaid
sequenceDiagram
    actor U as Torcedor
    participant UI as Interface
    participant S as Estado
    participant C as Core
    participant R as Renderer
    participant M as Mapa 2D
    U->>UI: Selecionar posição
    UI->>C: Resolver ID e versão
    C-->>UI: Posição, policy e confiança
    UI->>S: Alterar seleção lógica
    S->>R: Destacar instância e animar câmera
    S->>M: Destacar mesma posição
    R-->>UI: Vista e feedback
    Note over UI,M: Nenhuma reserva comercial é criada
```

## Modelo de domínio lógico
```mermaid
erDiagram
    VENUE ||--o{ LAYOUT : versions
    LAYOUT ||--o{ SECTION : contains
    SECTION ||--o{ BLOCK : contains
    BLOCK ||--o{ ROW : contains
    ROW ||--o{ POSITION : defines
    LAYOUT ||--o{ POI : locates
    LAYOUT ||--o{ EVENT : hosts
    EVENT ||--o{ PRICE : publishes
    SECTION ||--o{ PRICE : applies
    POSITION ||--o{ VIEW_METRIC : measures
    POSITION ||--o{ SOURCE_LINK : justified_by
    SOURCE ||--o{ SOURCE_LINK : supports
    VENUE {
        string id PK
        string name
        string coordinateSystem
    }
    LAYOUT {
        string id PK
        string venueId FK
        string version
    }
    POSITION {
        string id PK
        string kind
        string rowId FK
        float x
        float y
        float z
    }
    SOURCE {
        string id PK
        string uri
        string classification
    }
```
ER conceitual para JSON no MVP, não implica banco relacional imediato.

## Pipeline de reconstrução
```mermaid
flowchart LR
    A[Plantas fotos medidas mapas] --> B[Inventário direitos e proveniência]
    B --> C[Calibração e sistema SI]
    C --> D[Perfis e geometria procedural]
    C --> E[Blender para detalhes]
    D --> F[Assentos e setores semânticos]
    E --> G[GLB otimizado]
    F --> H[Validação geométrica]
    G --> H
    H --> I{Evidência suficiente?}
    I -->|Não| J[Registrar lacunas e estimativas]
    J --> C
    I -->|Sim para o recorte| K[Manifest e venue pack]
    K --> L[Render 2D 3D]
```

## Análise de visibilidade
```mermaid
flowchart TD
    A[Posição dos olhos e layout] --> B[Selecionar cenário e obstáculos]
    B --> C[Gerar amostras ponderadas do campo]
    C --> D[Raycast finito via BVH]
    D --> E[Separar visibilidade física e FOV]
    E --> F[Agregação e incerteza]
    F --> G[Comparador e heatmap]
    F --> H[Cache por versão e cenário]
```

## Sandbox futuro: estado do assento
```mermaid
stateDiagram-v2
    [*] --> Unknown
    Unknown --> Available: carregar inventario ficticio
    Available --> Held: hold atomico
    Held --> Available: expiracao ou cancelamento
    Held --> Booked: checkout simulado valido
    Booked --> Available: cancelamento simulado permitido
```
Estados só são válidos no sandbox. Inventário real desconhecido não pode ser transformado em disponível.

## Fluxo de qualidade
```mermaid
flowchart TD
    P[PBD discovery PRD TDD] --> F[FTD requisitos e casos]
    F --> I[Implementação incremental]
    I --> X[FTE execução]
    X --> A[Assertiva auditoria]
    A --> D[Derivanta baseline diff gates]
    D --> G{Evidência aprovada?}
    G -->|Não| I
    G -->|Sim| V[VozNativa documentação]
    V --> R[Release e revisão humana]
```

## Entrega
```mermaid
flowchart LR
    A[Local dev e testes] --> B[Build estático]
    B --> C[Validação e assets licenciados]
    C --> D{Autorização de publicação}
    D -->|Não| E[Preview privado local]
    D -->|Sim| F[Hosting estático elegível]
    F --> G[Browser PWA]
    G --> H[Cache versionado e atualização]
```
