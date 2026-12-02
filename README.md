# Morumbi360

> Conheça seu lugar. Viva o Morumbi.

Plataforma independente de exploração 3D, análise de linhas de visão e planejamento da experiência do torcedor, começando pelo Estádio Cícero Pompeu de Toledo (Morumbi/MorumBIS).

**Status:** M0 — discovery e planejamento. Nenhum motor, modelo, integração, benchmark ou aplicativo funcional foi implementado ainda.

## Visão

Antes de comprar um ingresso, o torcedor pode explorar o estádio, escolher uma região ou assento quando numerado, comparar perspectivas e preços, simular condições de jogo e acessar o canal oficial de venda. O produto deve funcionar sem instalação, sem cadastro obrigatório e com alternativa 2D acessível.

- Reconstrução híbrida: geometria procedural, Blender e referências reais.
- Motor genérico de estádios, com Morumbi como primeiro conjunto de dados.
- Visualização orbital, planta 2D sincronizada, seleção de setores, visão em primeira pessoa e transições de câmera.
- Comparação, indicadores geométricos, heatmaps, recomendação explicável por orçamento, grupos, favoritos e links compartilháveis.
- Simulação de luz, sombra, torcida, bandeiras, jogadores e áudio.
- Partidas, preços publicados, acessos e redirecionamento oficial.
- Futuro: comunidade, editor de estádios, outros locais, reconstrução visual e integração autorizada.

## Documentação

| Documento | Conteúdo |
|---|---|
| [Discovery e benchmark](docs/research/benchmark.md) | Referências comerciais, repos, protótipos e oportunidades |
| [Fontes do Morumbi](docs/research/morumbi-sources.md) | Plantas, modelos, dados, direitos e validação |
| [PRD e requisitos](docs/specifications/prd.md) | Escopo, funcionalidades, prioridades, regras e aceitação |
| [Arquitetura](docs/architecture/architecture.md) | Stack, módulos, dados, renderização e decisões |
| [Roadmap](docs/roadmap.md) | M0–M15, dependências e gates |
| [Qualidade e dogfood](docs/quality/quality-plan.md) | Testes, evidências, métricas e ecossistema |
| [Riscos e decisões](docs/decisions/decisions.md) | Limites, custos, licenças e pendências |

## Stack candidata

TypeScript, React, Vite, Three.js, React Three Fiber seletivo, GSAP, Zustand, Zod, Blender, glTF/GLB, Meshopt, KTX2, Web Workers, Vitest, Playwright e PWA. Hospedagem estática inicialmente; backend Django/PostgreSQL apenas quando necessário. As versões e escolhas finais serão validadas no M0/M1.

## Princípios

1. Fidelidade geométrica antes de efeitos visuais.
2. Dados reais, estimados e simulados claramente diferenciados.
3. Performance mobile e acessibilidade desde o início.
4. Sem venda real, reserva ou credencial de acesso sem integração autorizada.
5. Sem prometer assentos marcados em setores de livre ocupação.
6. Um repositório modular inicialmente, sem microserviços prematuros.

Projeto independente, não oficial, sem afiliação presumida com São Paulo FC ou operadores de ingresso. Nome, marca, licenças de código e direitos de assets serão revisados antes da publicação. Não há licença de redistribuição concedida por este README.
