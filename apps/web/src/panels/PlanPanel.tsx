import { encodeShare } from '@m360/stadium-core';
import { IMPORTED_SHARE_MSG } from '../data/venues.ts';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import { ConfidenceChip, EvidenceLine } from '../components/common.tsx';

export function PlanPanel() {
  const { venue } = useVenue();
  const { pack, model } = venue;
  const s = useApp();
  const favs = s.favorites.filter((f) => f.venueId === pack.id);
  const hist = s.history.filter((h) => h.venueId === pack.id);
  const sectorsByGate = (gid: string) => model.sectors.filter((x) => x.gateIds.includes(gid)).map((x) => x.name);

  const sharePlan = async () => {
    if (venue.origin === 'imported') { s.notify(IMPORTED_SHARE_MSG); return; }
    const hash = encodeShare({ venue: pack.id, pack: pack.packVersion, layout: model.layout.id, ...(s.positionId ? { pos: s.positionId } : {}), posture: s.posture, when: s.scenario.when });
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}${location.search}#${hash}`); s.notify('Plano copiado (sem dados pessoais).'); }
    catch { history.replaceState(null, '', `#${hash}`); s.notify('Link na barra de endereço.'); }
  };

  return (
    <div>
      <h2>Planejar a ida</h2>
      <p className="lead">Informações públicas com fonte. Confirme sempre no comunicado oficial de cada partida.</p>
      {pack.officialLinks.map((l) => (
        <div key={l.id} className="card">
          <div className="spread"><strong>{l.label}</strong><ConfidenceChip c={l.evidence.confidence} /></div>
          <a className={`btn ${l.id === 'ingressos' ? 'primary' : ''}`} style={{ marginTop: 8 }} href={l.url} target="_blank" rel="noopener noreferrer">Abrir ↗</a>
        </div>
      ))}
      <h3>Próximos jogos</h3>
      <div className="notice info">Nenhuma fonte oficial de calendário e preços está conectada a este app. Não exibimos jogos, preços ou disponibilidade inventados. Consulte o canal oficial.</div>

      <h3>Portões</h3>
      <table>
        <thead><tr><th>Portão</th><th>Setores (fonte não oficial)</th><th>Local</th></tr></thead>
        <tbody>
          {pack.gates.map((g) => (
            <tr key={g.id}>
              <td>{g.label}{g.subGates?.length ? <span className="sub" style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{g.subGates.join(', ')}</span> : null}</td>
              <td>{sectorsByGate(g.id).join(', ') || '—'}</td>
              <td>
                {g.street && <span style={{ display: 'block', fontSize: 13 }}>{g.street}</span>}
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{g.positionXZ ? 'no mapa' : g.frontageXZ ? 'trecho no mapa' : 'sem posição'} </span>
                <ConfidenceChip c={g.positionEvidence.confidence} title={g.positionEvidence.method} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lead" style={{ fontSize: 12 }}>Ponto no mapa só para portões mapeados no OpenStreetMap. Para os outros, a fonte dá apenas a rua: a planta mostra o trecho da rua em frente ao estádio, tracejado, e o portão fica em algum ponto dele. A nuvem LiDAR não mostra os portões (são aberturas no gradil ou na fachada). Subportões (6-A, 15-B…) segundo o mapa interativo de 2024 do site comunitário.</p>

      <h3>Acesso, transporte e acessibilidade</h3>
      {pack.pois.map((p) => (
        <div key={p.id} className="card">
          <strong>{p.label}</strong>
          <p style={{ margin: '4px 0' }}>{p.description}</p>
          <EvidenceLine e={p.evidence} sources={pack.sources} />
        </div>
      ))}
      {model.sectors.filter((x) => x.accessibility === 'documented').map((x) => (
        <div key={x.id} className="card">
          <strong>{x.name}</strong>
          <p style={{ margin: '4px 0', fontSize: 13 }}>{x.notes}</p>
          <p className="lead" style={{ fontSize: 12, margin: 0 }}>Não inventamos rotas internas nem garantimos acessibilidade: confirme com o clube antes da partida.</p>
        </div>
      ))}

      <h3>Seus favoritos (neste dispositivo)</h3>
      {favs.length === 0 && <p className="lead" style={{ fontSize: 13 }}>Nenhum favorito ainda.</p>}
      <ul className="list">
        {favs.map((f) => (
          <li key={f.positionId} className="spread card">
            <span>{f.label}{f.packVersion !== pack.packVersion && <small style={{ color: 'var(--warn)' }}> (dados v{f.packVersion})</small>}</span>
            <span className="row">
              <button className="btn small" onClick={() => { s.selectPosition(f.positionId); if (!s.view2dOnly) s.setMode('seat'); }}>Ver</button>
              <button className="btn small ghost" aria-label={`Remover ${f.label}`} onClick={() => s.toggleFavorite(f)}>✕</button>
            </span>
          </li>
        ))}
      </ul>
      {s.settings.historyEnabled && (
        <>
          <h3>Vistos recentemente (neste dispositivo)</h3>
          {hist.length === 0 && <p className="lead" style={{ fontSize: 13 }}>Nenhuma posição vista desde que o histórico foi ligado.</p>}
          <ul className="list" aria-label="Posições vistas recentemente">
            {hist.map((h) => (
              <li key={h.positionId} className="spread card">
                <span>{h.label} <small className="lead">{new Date(h.viewedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></span>
                <button className="btn small" onClick={() => { s.selectPosition(h.positionId); if (!s.view2dOnly) s.setMode('seat'); }}>Ver</button>
              </li>
            ))}
          </ul>
          {hist.length > 0 && <button className="btn small ghost" onClick={() => { s.clearHistory(); s.notify('Histórico apagado.'); }}>Apagar histórico</button>}
        </>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={sharePlan}>Compartilhar plano</button>
        <button className="btn" onClick={() => window.print()}>Imprimir resumo</button>
      </div>
    </div>
  );
}
