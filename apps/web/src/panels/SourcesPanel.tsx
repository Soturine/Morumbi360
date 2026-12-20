import { useMemo } from 'react';
import { useVenue } from '../app/context.tsx';
import { ConfidenceChip, EvidenceLine } from '../components/common.tsx';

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
      <h2>Fontes e fidelidade</h2>
      <p className="lead">{pack.disclaimer}</p>
      {pack.id === 'morumbi' && pack.kind === 'real' && <div className="card">
        <strong>O que é real e o que é estimado</strong>
        <ul style={{ fontSize: 13, paddingLeft: 18 }}>
          <li><ConfidenceChip c="RECONSTRUCTED" /> Contornos do estádio, gramado, pista, orientação e portões 4/5/6/17 — OpenStreetMap (erro de ajuste {pack.bowl.inner.fitRmseM} m RMSE).</li>
          <li><ConfidenceChip c="DOCUMENTED" /> Capacidades, campo 105 × 68 m, datas e fatos — ficha oficial do clube; nomes de setores e portões — site comunitário não oficial.</li>
          <li><ConfidenceChip c="RECONSTRUCTED" /> Relevo, perfis dos níveis térreo e superior, interior do campo (escudo, bancos, túneis, fosso, pintura), treliças de refletores, telões, postes da fachada, prédios e árvores — medidos na nuvem LiDAR 2020 do GeoSampa.</li>
          <li><ConfidenceChip c="ESTIMATED" /> Perfil do nível intermediário, limites entre setores, altura do anel de LED e as placas de LED da beira do campo (móveis, fora do LiDAR) — sem planta pública; hipótese documentada.</li>
          <li><ConfidenceChip c="UNKNOWN" /> Assentos numerados, distribuição exata de camarotes e cativas, PCD, rotas internas, bares e banheiros — não modelados.</li>
          <li>Escudo e letreiro: desenho próprio e simplificado, autorizado só para uso privado e não comercial (ADR-021); não é arquivo oficial do clube.</li>
        </ul>
      </div>}

      <h3>Geometria</h3>
      {[['Anel interno da estrutura', pack.bowl.inner.evidence], ['Envoltória externa', pack.bowl.outer.evidence], ['Altura da fachada', pack.bowl.facadeHeightM.evidence], ['Orientação e origem', pack.geo.evidence], ['Gramado (oficial)', pack.field.evidence]].map(([k, e]) => (
        <div key={k as string} className="card"><strong>{k as string}</strong><EvidenceLine e={e as typeof pack.geo.evidence} sources={pack.sources} /></div>
      ))}
      {pack.field.measured && <p className="lead" style={{ fontSize: 13 }}>Gramado medido no OSM: {pack.field.measured.lengthM} × {pack.field.measured.widthM} m (oficial {pack.field.lengthM} × {pack.field.widthM} m).</p>}

      {pack.features.length > 0 && (
        <>
          <h3>Elementos do estádio</h3>
          <p className="lead" style={{ fontSize: 12 }}>Cada elemento tem duas evidências: se existe e onde/como foi posicionado. Nenhum deles entra no cálculo de visibilidade.</p>
          {[...pack.features.reduce((m, f) => m.set(baseLabel(f.label), [...(m.get(baseLabel(f.label)) ?? []), f]), new Map<string, (typeof pack.features)[number][]>()).values()].map((group) => {
            const f = group![0]!;
            return (
              <div key={f.id} className="card">
                <strong>{baseLabel(f.label)}{group!.length > 1 ? ` (${group!.length})` : ''}</strong>
                <div style={{ fontSize: 13 }}>{f.description}</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>Existência: <ConfidenceChip c={f.existenceEvidence.confidence} /> · Posição/forma: <ConfidenceChip c={f.geometryEvidence.confidence} />{f.geometryEvidence.uncertaintyM !== undefined ? ` ±${f.geometryEvidence.uncertaintyM} m` : ''}</div>
                <EvidenceLine e={f.geometryEvidence} sources={pack.sources} />
              </div>
            );
          })}
        </>
      )}

      <h3>Entorno</h3>
      <p className="lead" style={{ fontSize: 13 }}>Ruas, clube social, piscinas, estacionamentos, praças e prédios vizinhos vêm do OpenStreetMap (© colaboradores do OpenStreetMap, ODbL), só para orientação. Alturas de prédios sem dado no OSM são estimadas em 6 m.</p>

      <h3>Níveis: consistência do perfil estimado</h3>
      <table>
        <thead><tr><th>Nível</th><th>Posições visuais geradas</th><th>Capacidade documentada</th></tr></thead>
        <tbody>
          {perLevel.map(({ l, n }) => (
            <tr key={l.id}><td>{l.name}</td><td>{n.toLocaleString('pt-BR')}</td><td>{l.documentedCapacity ? l.documentedCapacity.value.toLocaleString('pt-BR') : '—'}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="lead" style={{ fontSize: 12 }}>O perfil não foi ajustado para bater com a capacidade. A proximidade (3–18%) é só um teste de coerência, não uma validação; posições visuais não são assentos.</p>
      {model.levels.map((l) => <div key={l.id} className="card"><strong>{l.name}</strong> — {l.profile.rows} fileiras × {l.profile.treadM} m, degrau {l.profile.riserM} m, início a {l.profile.startHeightM} m<EvidenceLine e={l.profile.evidence} sources={pack.sources} /></div>)}

      <h3>Fatos</h3>
      <table>
        <tbody>
          {pack.facts.map((f) => (
            <tr key={f.id}><td>{f.label}</td><td>{typeof f.value === 'number' ? f.value.toLocaleString('pt-BR') : f.value}{f.unit ? ` ${f.unit}` : ''}</td><td><ConfidenceChip c={f.evidence.confidence} title={f.evidence.method + (f.evidence.note ? ` — ${f.evidence.note}` : '')} /></td></tr>
          ))}
        </tbody>
      </table>

      <h3>Fontes consultadas</h3>
      <ul style={{ fontSize: 13, paddingLeft: 18 }}>
        {pack.sources.map((src) => (
          <li key={src.id}>{src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a> : src.title} — {src.publisher}{src.official ? ' (oficial)' : ''}; acesso {src.accessedAt}{src.contentDate ? `; conteúdo: ${src.contentDate}` : ''}. {src.licenseNote ?? ''}</li>
        ))}
      </ul>
      <h3>Atribuições</h3>
      <ul style={{ fontSize: 13, paddingLeft: 18 }}>{pack.attribution.map((a) => <li key={a}>{a}</li>)}</ul>
      <p className="lead" style={{ fontSize: 12 }}>Venue pack v{pack.packVersion} · layout {model.layout.name} · schema {pack.schemaVersion}.</p>
    </div>
  );
}
