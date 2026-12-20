# Revisão de segurança das entradas (ciclo 11)

Data: 2026-12-20. Escopo: tudo o que entra no app vindo de fora do código (RNF05, TC-SEC-01). O app não tem servidor, conta, upload nem telemetria, então as entradas são as que um link ou o próprio navegador entregam.

## Superfícies revisadas

| Entrada | Quem controla | Onde é lida | Resultado |
|---|---|---|---|
| `?venue=` na URL | quem envia o link | `venueIdFromLocation` | **Corrigido.** `id in VENUES` aceitava chaves do protótipo (`constructor`, `toString`), e a carga falhava em vez de cair no Morumbi. Agora usa `Object.hasOwn`. |
| `#v=…` (link compartilhável) | quem envia o link | `decodeShare` | **Corrigido.** A versão recusada era repetida no aviso, com até ~500 caracteres de texto livre, o que permitia falsificar mensagens ("Clique em…"). Agora só ecoa um número curto. Os outros campos já eram restritos por regex e faixa. |
| Preços informados pelo usuário | usuário | `parseBrlToMinor`, `setUserPrice`, leitura do `localStorage` | **Corrigido (bug com perda de dados).** A tela aceitava até R$ 999.999,99, mas a leitura recusava a partir de R$ 100.000,00. Um único preço alto apagava todos os preços na próxima abertura. Os tetos foram alinhados em `PRICE_MAX_MINOR`, e o store recusa valores fora dele. |
| Favoritos, histórico, preços no `localStorage` | navegador, extensões, versões antigas do app | `readJson` | **Corrigido.** A validação era tudo ou nada: uma entrada corrompida descartava a lista inteira. Agora `readList` valida entrada a entrada, limita o tamanho dos textos e o número de entradas. |
| Configurações no `localStorage` | idem | store | **Corrigido.** Só `quality` e `reducedMotion` eram conferidos; um `volume` forjado (texto, 1e9) chegaria ao áudio. Agora `sanitizeSettings` lê campo a campo sobre os padrões. |
| Links `href` vindos do venue pack (fontes, links oficiais, ingressos) | autor do pack | `Source.url`, `OfficialLink.url` | **Endurecido.** `z.string().url()` aceita `javascript:` e `data:`. Os packs atuais são nossos e usam só https, mas a importação de packs está no roadmap (M12). O schema agora exige https (`HttpsUrl`). Todos os links já usam `rel="noopener noreferrer"`. |
| Textos do pack (nomes, notas) | autor do pack | painéis React | Sem achado. Renderizados como texto, sem `innerHTML` nem `dangerouslySetInnerHTML`. |
| Mensagens entre o app e o worker | o próprio app | `analysis.worker.ts` | Sem achado. Mesma origem; o CSP limita `worker-src` a `'self' blob:`. |
| Dependências | npm | `npm audit` | 0 vulnerabilidades (com e sem dependências de desenvolvimento). |
| Código dinâmico | — | busca por `eval`, `new Function`, `window.open` | Nenhum uso. |

O CSP de produção (ADR-015) segue sem mudanças: `script-src 'self'`, `object-src 'none'`, `form-action 'none'`, `connect-src 'self'`.

## Testes que cobrem a revisão
- `apps/web/src/storage/security.test.ts`:
  - teto de preço igual na tela e na leitura, com propriedade sobre todos os valores aceitos;
  - entrada corrompida descartada sozinha;
  - JSON quebrado ou enorme;
  - teto de entradas e de tamanho de texto;
  - `readList` com JSON arbitrário (fast-check);
  - configurações campo a campo;
  - `?venue=` com chaves do protótipo.
- `packages/stadium-core/test/share-security.test.ts`:
  - versão não ecoada;
  - propriedade com 2.000 hashes arbitrários: `decodeShare` nunca lança e os avisos não carregam texto livre;
  - campos forjados só geram estado nos formatos esperados;
  - ida e volta do codec;
  - `HttpsUrl` recusa `javascript:`, `data:`, `http:` e outros;
  - os packs do repositório continuam válidos.

## O que fica fora
- **Importação de packs pelo usuário (M12):** feita no mesmo ciclo, depois desta revisão. O arquivo é lido só no navegador e recusado acima de 8 MB ou de 1,5 milhão de números. Passa pelo mesmo schema (links só https) e por um orçamento checado antes de gerar geometria: níveis, fileiras, setores, harmônicos, raio das curvas e tamanho do campo (`packages/stadium-core/src/planning/pack-import.ts`). Um pack importado não herda o entorno do Morumbi e não gera links compartilháveis.
- **Revisão de marca e de licenças antes de qualquer publicação:** ADR-021 e ADR-028.
- **Teste de intrusão por terceiros:** não feito.
