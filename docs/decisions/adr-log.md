# Registro de decisões (ADRs aceitas na implementação)

As ADRs candidatas do M0 estão em [decisions.md](decisions.md). Estas foram decididas durante a implementação (branch `feat/integral-run`), com o motivo e a alternativa considerada.

| ADR | Decisão | Motivo | Alternativas consideradas | Status |
|---|---|---|---|---|
| ADR-010 | Monorepo com **npm workspaces** | pnpm não está instalado no ambiente; npm basta para 2 pacotes | pnpm, turborepo | Aceita |
| ADR-011 | **three.js direto**, sem React Three Fiber | Controle explícito de render sob demanda, perda de contexto e instancing; menos dependências | R3F + drei | Aceita |
| ADR-012 | **BVH própria** no core, validada contra força bruta | Core sem dependências de render, usável no worker e no Node; teste diferencial garante correção | three-mesh-bvh (MIT) | Aceita; reavaliar por desempenho (B05) |
| ADR-013 | Contornos como **série de Fourier complexa** (K=10) com tabela de arco | Curva fechada suave, offsets e normais analíticos; erro de ajuste reportável | Polilinha OSM bruta, splines | Aceita |
| ADR-014 | **Hipótese H-PROF-1** para perfis das arquibancadas | Não há planta pública; hipótese explícita, testada só por coerência com a capacidade | Copiar modelos SketchUp sem licença (rejeitado) | Aceita como ESTIMATED |
| ADR-015 | **CSP injetada só no build** e service worker com versão por hash | Dev do Vite usa scripts inline; produção fica restrita (`script-src 'self'`) | Meta CSP no fonte | Aceita |
| ADR-016 | **Preços só informados pelo usuário** (armazenamento local) | Não há fonte autorizada de preços; nada de scraping de bilheteria | Raspagem (rejeitada) | Aceita |
| ADR-017 | **Elementos complementares** (`features`) com duas evidências (existência × geometria) e `occludes=false` explícito | Permite mostrar telões, refletores, bancos etc. sem fingir precisão; o motor continua genérico | Modelar no código do renderer (rejeitado: não reutilizável) | Aceita |
| ADR-018 | **Entorno do OSM** em arquivo separado (`context.json`), carregado depois da cena | Orientação visual sem pesar o carregamento inicial nem as métricas | Embutir no venue pack | Aceita |
| ADR-019 | **Escudo/marca como volume neutro** (`artworkLicensed: false` no contrato) | Marca registrada sem autorização; a posição real é mostrada sem a arte | Reproduzir a arte (bloqueado até decisão do dono com direitos) | Aceita |
| ADR-020 | Fotos de terceiros como **referência visual apenas** (`reference-only`) | Ajudam a estimar posições sem redistribuir conteúdo | Texturas fotográficas (rejeitado: direitos) | Aceita |
