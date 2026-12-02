# Decisões, riscos e pendências

## Nome
Repositório existente: Morumbi360. Alternativas discutidas: Soberano360, MorumbiLens, Tricolor360, Morumbi Experience, Meu Morumbi, SoberanoView, Arquibancada360, ArenaMira, ArenaScope, VenueMira, Estadium, StadiumLens, ArenaVista, StadiVerse, Arquivista 3D, SeatLens, ArenaView, Estádio360. Manter nome existente; checar INPI/domínios/lojas, sem alegar disponibilidade. Motor interno Stadium Engine; só separar repo quando reutilização comprovada.

## ADRs candidatas
- ADR01 web/PWA primeiro; sem instalação ou conta obrigatória.
- ADR02 Three.js/TS + React, geometria híbrida procedural/Blender, GLB.
- ADR03 core e contratos independentes da UI, monorepo incremental.
- ADR04 dados com provenance/uncertainty/versionamento; sem assentos oficiais inventados.
- ADR05 sem backend inicialmente; Django/PostgreSQL quando necessário; não operar bilheteria.
- ADR06 2D acessível e qualidade adaptativa; performance antes de efeitos.
- ADR07 reconstrução fotorealista complementar, não fonte geométrica única.
- ADR08 contribuição comunitária só com moderação, direitos e privacidade.
- ADR09 licenças a decidir; nenhuma autorização implícita para copiar assets/repos ou marcas.

## Riscos
| Risco | Mitigação |
|---|---|
| Ausência de plantas atuais/medidas | Inventário, solicitação autorizada, rotular aproximações, reduzir escopo |
| Reformas e shows | Layouts versionados e validade por evento |
| Licença de modelos e marcas | Revisão antes de importação/publicação, produção própria |
| Fricção na venda | Exploração independente, fluxo rápido, medir UX |
| Visibilidade imprecisa | Calibração, fixtures analíticas, intervalos de erro |
| Mobile/GPU | Instancing, LOD, benchmark e fallback |
| Ocupação livre | Não prometer cadeira ou disponibilidade |
| Estoque/preço desatualizado | Fonte/timestamp, estado desconhecido, link oficial |
| Privacidade/biometria | Não coletar biometria, minimizar dados, integração autorizada somente |
| Escopo excessivo | Gates incrementais, priorizar geometria/UX, adiar editor e efeitos |
| Custos | Static hosting/free tier dentro de limites; monitorar tráfego/storage, modelos e APIs |

Infra inicial pode ser R$0 com ferramentas abertas, produção própria e hosting estático elegível; GitHub Pages depende da visibilidade/plano e termos de uso. Repo permanece privado; não publicar nem alterar visibilidade sem decisão do proprietário. Domínio, processamento, captura, licenças, APIs e backend podem gerar custos. Não assumir garantia de gratuidade.

Pendências M0: revalidar fontes e licenças, obter documentação atual, decidir baseline e tolerâncias, executar repos candidatos em sandbox, medir UX/performance, escolher licença própria, revisar marca/afiliações, estabelecer matriz de rastreabilidade. Nenhum código funcional, modelo 3D, teste, licença ou benchmark foi entregue nesta etapa.
