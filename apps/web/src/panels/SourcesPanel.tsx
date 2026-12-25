import { useMemo } from 'react';
import { useVenue } from '../app/context.tsx';
import { ConfidenceChip, Data, EvidenceLine } from '../components/common.tsx';
import { num, t } from '../i18n/index.ts';

/** Rótulo sem o sufixo numérico " (1)" para agrupar elementos repetidos. */
const baseLabel = (s: string) => s.replace(/ \(\d+\)$/, '');

export function SourcesPanel() {
  const { venue } = useVenue();
  const { pack, model, seats } = venue;
  const perLevel = useMemo(() => model.levels.map((l, li) => {
    let n = 0;
    for (let i = 0; i < seats.count; i++) if (seats.levelIndex[i] === li) n++;
    return { l, n };
  }), [model, seats]);
  return (
    <div>
      <h2>{t('Fontes e fidelidade')}</h2>
      <p className="lead"><Data>{pack.disclaimer}</Data></p>
      {pack.id === 'morumbi' && pack.kind === 'real' && (
        <dl className="fidelity">
          {([
            ['RECONSTRUCTED', t('Arquibancadas térrea e superior, relevo, bancos, telões, treliças, prédios e árvores: medidos em nuvem LiDAR de 2020. Contornos do estádio e quatro portões: OpenStreetMap.')],
            ['DOCUMENTED', t('Campo de 105 × 68 m, capacidades e fatos: ficha oficial do clube. Nomes de setores e portões: site comunitário, não oficial.')],
            ['ESTIMATED', t('Nível intermediário, limites entre setores, recuo da fachada, altura do anel de LED e placas do campo: sem planta pública, com hipótese registrada.')],
            ['UNKNOWN', t('Assentos numerados, divisão exata dos camarotes, rotas internas, bares e banheiros: não modelados.')],
          ] as const).map(([c, txt]) => <div key={c}><dt><ConfidenceChip c={c} /></dt><dd>{txt}</dd></div>)}
        </dl>
      )}
      {pack.id === 'morumbi' && pack.kind === 'real' && <p className="hint">{t('Escudo e letreiro do clube não são reproduzidos: no lugar deles há volumes neutros.')}</p>}

      <h3>{t('Geometria')}</h3>
      {[[t('Anel interno da estrutura'), pack.bowl.inner.evidence], [t('Contorno externo'), pack.bowl.outer.evidence], [t('Altura da fachada'), pack.bowl.facadeHeightM.evidence], ...(pack.bowl.rimWalkway ? [[t('Passeio atrás da última fileira'), pack.bowl.rimWalkway.evidence]] : []), [t('Orientação e origem'), pack.geo.evidence], [t('Gramado (oficial)'), pack.field.evidence]].map(([k, e]) => (
        <div key={k as string} className="card"><strong>{k as string}</strong><EvidenceLine e={e as typeof pack.geo.evidence} sources={pack.sources} /></div>
      ))}
      {pack.field.measured && <p className="hint">{t('No OpenStreetMap o gramado mede {a} × {b} m; a medida oficial é {c} × {d} m.', { a: num(pack.field.measured.lengthM, 2), b: num(pack.field.measured.widthM, 2), c: pack.field.lengthM, d: pack.field.widthM })}</p>}

      {pack.features.length > 0 && (
        <>
          <h3>{t('Elementos do estádio')}</h3>
          <p className="hint">{t('Cada elemento tem duas evidências: se existe e onde fica. Bancos, telões, mastros, postes e o anel de LED entram no cálculo de visão e de sombra; as placas de publicidade, só no cenário de dia de jogo.')}</p>
          {[...pack.features.reduce((m, f) => m.set(baseLabel(f.label), [...(m.get(baseLabel(f.label)) ?? []), f]), new Map<string, (typeof pack.features)[number][]>()).values()].map((group) => {
            const f = group![0]!;
            return (
              <div key={f.id} className="card">
                <strong><Data>{baseLabel(f.label)}</Data>{group!.length > 1 ? ` (${group!.length})` : ''}</strong>
                <p><Data>{f.description}</Data></p>
                <p className="hint">{t('Existência')} <ConfidenceChip c={f.existenceEvidence.confidence} /> {t('Posição e forma')} <ConfidenceChip c={f.geometryEvidence.confidence} />{f.geometryEvidence.uncertaintyM !== undefined ? ` ±${num(f.geometryEvidence.uncertaintyM, 2)} m` : ''}</p>
                <EvidenceLine e={f.geometryEvidence} sources={pack.sources} />
              </div>
            );
          })}
        </>
      )}

      <h3>{t('Entorno')}</h3>
      <p className="lead">{t('Ruas, praças, piscinas e nomes vêm do OpenStreetMap (© colaboradores do OpenStreetMap, ODbL). Prédios, árvores e relevo foram medidos na nuvem LiDAR 2020 da Prefeitura de São Paulo (GeoSampa, CC BY-SA 4.0). O entorno serve para orientação e não entra em nenhuma métrica.')}</p>

      <h3>{t('Perfil dos níveis')}</h3>
      <table>
        <thead><tr><th>{t('Nível')}</th><th>{t('Posições desenhadas')}</th><th>{t('Capacidade documentada')}</th></tr></thead>
        <tbody>
          {perLevel.map(({ l, n }) => (
            <tr key={l.id}><td>{t(l.name)}</td><td className="num">{num(n)}</td><td className="num">{l.documentedCapacity ? num(l.documentedCapacity.value) : '—'}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="hint">{t('O perfil não foi ajustado para bater com a capacidade. A diferença de 3 a 18% é um teste de coerência, não uma validação. Posições desenhadas não são assentos.')}</p>
      {model.levels.map((l) => <div key={l.id} className="card"><strong>{t(l.name)}</strong><p>{t('{r} fileiras de {d} m, com {h} m de altura cada, a partir de {s} m do gramado.', { r: l.profile.rows, d: num(l.profile.treadM, 2), h: num(l.profile.riserM, 2), s: num(l.profile.startHeightM, 1) })}</p><EvidenceLine e={l.profile.evidence} sources={pack.sources} /></div>)}

      <h3>{t('Fatos')}</h3>
      <table>
        <tbody>
          {pack.facts.map((f) => (
            <tr key={f.id}><td><Data>{f.label}</Data></td><td className="num">{typeof f.value === 'number' ? num(f.value, 2) : <Data>{f.value}</Data>}{f.unit ? ` ${f.unit}` : ''}</td><td><ConfidenceChip c={f.evidence.confidence} title={f.evidence.method + (f.evidence.note ? ` — ${f.evidence.note}` : '')} /></td></tr>
          ))}
        </tbody>
      </table>

      <h3>{t('Fontes consultadas')}</h3>
      <ul className="plain">
        {pack.sources.map((src) => (
          <li key={src.id}>{src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a> : src.title} <span className="hint"> {src.publisher}{src.official ? ` (${t('oficial')})` : ''}, {t('acesso em {d}', { d: src.accessedAt })}. <Data>{src.licenseNote ?? ''}</Data></span></li>
        ))}
      </ul>
      <h3>{t('Atribuições')}</h3>
      <ul className="plain">{pack.attribution.map((a) => <li key={a}>{a}</li>)}</ul>
      <p className="hint">{t('Pack v{a}, layout {b}, schema {c}.', { a: pack.packVersion, b: model.layout.name, c: pack.schemaVersion })}</p>
    </div>
  );
}
