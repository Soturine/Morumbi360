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
| ADR-019 | **Escudo/marca como volume neutro** por padrão (`artwork: 'none'`) | Marca registrada; a posição real é mostrada sem a arte | Reproduzir a arte | Substituída em parte pela ADR-021 |
| ADR-020 | Fotos de terceiros como **referência visual apenas** (`reference-only`) | Ajudam a estimar posições sem redistribuir conteúdo | Texturas fotográficas (rejeitado: direitos) | Aceita |
| ADR-021 | **Escudo e letreiro desenhados pelo projeto** (`artwork: 'owner-authorized-fan-rendition'`) | Em 2026-12-19 o dono do projeto pediu o escudo e o letreiro, justificando uso não comercial. O repositório segue privado e nada foi publicado. O desenho é próprio e simplificado (formas geométricas em canvas, tipografia do sistema), e nenhum arquivo oficial foi copiado. | Manter volume neutro; usar arquivo oficial (rejeitado: sem licença) | Aceita, com condição |
| ADR-022 | **MDT LiDAR do GeoSampa por ingestão manual**, opcional, sobre o SRTM | O portal de download responde com desafio CAPTCHA (Prodam-SP) e não há licença explícita dos dados. Automatizar o download contornaria o desafio, por isso o dono baixa as quadrículas no navegador e a ferramenta só processa arquivos locais. Sem o arquivo, o build gera o mesmo `context.json` de antes, byte a byte. | Raspar o portal (rejeitado: CAPTCHA); ficar só com o SRTM (mantido como fallback) | Aceita; dados ainda não ingeridos |
| ADR-023 | **ENU exato via ECEF (WGS84)** no lugar da equirretangular esférica | A projeção antiga esticava 0,51% no eixo N-S a 23,6°S. O ENU elipsoidal é exato no plano tangente e barato. Validado contra geodésicas de Karney. | UTM/SIRGAS 2000 (fica para interoperar com o GeoSampa; o frame interno continua local) | Aceita |
| ADR-024 | **Recomendação**: só critérios discriminantes; ausente = 0,5 com intervalo [pior, melhor]; cobertura mínima opcional | Dado ausente não pode virar vantagem nem esconder fraqueza; critério sem variação não informa ordem | Omitir ausentes (antigo: favorecia incompletos); ausente = 0 (pune quem não informou) | Aceita |
| ADR-025 | **Worker: cancelamento por tipo de operação** e recriação após falha (até 3) | O heatmap e as métricas da recomendação compartilham o worker de lote | Um worker por tipo (mais memória: cada um constrói a BVH) | Aceita |

**Condição da ADR-021:** isto não é licença do São Paulo FC. Antes de qualquer publicação pública (site, loja, release), é preciso revisar os direitos de marca, obter autorização ou voltar para `artwork: 'none'`, que é uma troca de um campo no venue pack. O validador exige `artworkDecision` sempre que houver arte.
