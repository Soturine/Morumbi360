import { encodeShare } from '@m360/stadium-core';
import { IMPORTED_SHARE_MSG } from '../data/venues.ts';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import { ConfidenceChip, Data, EvidenceLine } from '../components/common.tsx';
import { locale, t } from '../i18n/index.ts';

export function PlanPanel() {
  const { venue } = useVenue();
  const { pack, model } = venue;
  const s = useApp();
  const favs = s.favorites.filter((f) => f.venueId === pack.id);
  const hist = s.history.filter((h) => h.venueId === pack.id);
  const sectorsByGate = (gid: string) => model.sectors.filter((x) => x.gateIds.includes(gid)).map((x) => x.name);

  const sharePlan = async () => {
    if (venue.origin === 'imported') { s.notify(t(IMPORTED_SHARE_MSG)); return; }
    const hash = encodeShare({ venue: pack.id, pack: pack.packVersion, layout: model.layout.id, ...(s.positionId ? { pos: s.positionId } : {}), posture: s.posture, when: s.scenario.when });
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}${location.search}#${hash}`); s.notify(t('Plano copiado, sem dados pessoais.')); }
    catch { history.replaceState(null, '', `#${hash}`); s.notify(t('O link está na barra de endereço.')); }
  };

  return (
    <div>
      <h2>{t('Planejar a ida')}</h2>
      <p className="lead">{t('Informação pública, com fonte. Confirme no comunicado oficial de cada partida.')}</p>
      {pack.officialLinks.map((l) => (
        <div key={l.id} className="spread item">
          <span>{l.label}</span>
          <a className={`btn small ${l.id === 'ingressos' ? 'primary' : ''}`} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={t('Abrir {s} ↗', { s: l.label })}>{t('Abrir ↗')}</a>
        </div>
      ))}
      <h3>{t('Próximos jogos')}</h3>
      <div className="notice info">{t('Nenhuma fonte oficial de calendário e preços está conectada aqui, então não mostramos jogos. Consulte o canal oficial.')}</div>

      <h3>{t('Portões')}</h3>
      <table>
        <thead><tr><th>{t('Portão')}</th><th>{t('Setores (fonte não oficial)')}</th><th>{t('Onde fica')}</th></tr></thead>
        <tbody>
          {pack.gates.map((g) => (
            <tr key={g.id}>
              <td>{g.label}{g.subGates?.length ? <span className="sub" style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{g.subGates.join(', ')}</span> : null}</td>
              <td>{sectorsByGate(g.id).join(', ') || '—'}</td>
              <td>
                {g.street && <span style={{ display: 'block', fontSize: 13 }}>{g.street}</span>}
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{g.positionXZ ? t('no mapa') : g.frontageXZ ? t('só o trecho da rua') : t('sem posição')} </span>
                <ConfidenceChip c={g.positionEvidence.confidence} title={g.positionEvidence.method} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lead" style={{ fontSize: 12 }}>{t('O ponto exato só aparece para os portões mapeados no OpenStreetMap. Dos outros, a fonte dá apenas a rua: na planta, o trecho tracejado é onde o portão fica. Subportões (6-A, 15-B) vêm do mapa de 2024 de um site comunitário.')}</p>

      <h3>{t('Como chegar e acessibilidade')}</h3>
      {pack.pois.map((p) => (
        <div key={p.id} className="card">
          <strong><Data>{p.label}</Data></strong>
          <p><Data>{p.description}</Data></p>
          <EvidenceLine e={p.evidence} sources={pack.sources} />
        </div>
      ))}
      {model.sectors.filter((x) => x.accessibility === 'documented').map((x) => (
        <div key={x.id} className="card">
          <strong>{x.name}</strong>
          <p><Data>{x.notes}</Data></p>
          <p className="hint">{t('Não temos rotas internas e não garantimos acessibilidade: confirme com o clube antes da partida.')}</p>
        </div>
      ))}

      <h3>{t('Seus favoritos (neste dispositivo)')}</h3>
      {favs.length === 0 && <p className="lead">{t('Nenhum ainda. Use ☆ Favoritar em Lugar.')}</p>}
      <ul className="list">
        {favs.map((f) => (
          <li key={f.positionId} className="spread item">
            <span>{f.label}{f.packVersion !== pack.packVersion && <small className="warn"> {t('(dados v{v})', { v: f.packVersion })}</small>}</span>
            <span className="row">
              <button className="btn small" onClick={() => { s.selectPosition(f.positionId); if (!s.view2dOnly) s.setMode('seat'); }}>{t('Ver')}</button>
              <button className="btn small ghost" aria-label={t('Remover {x}', { x: f.label })} onClick={() => s.toggleFavorite(f)}>✕</button>
            </span>
          </li>
        ))}
      </ul>
      {s.settings.historyEnabled && (
        <>
          <h3>{t('Vistos recentemente (neste dispositivo)')}</h3>
          {hist.length === 0 && <p className="lead">{t('Nenhuma posição vista desde que o histórico foi ligado.')}</p>}
          <ul className="list" aria-label={t('Posições vistas recentemente')}>
            {hist.map((h) => (
              <li key={h.positionId} className="spread item">
                <span>{h.label} <small className="lead">{new Date(h.viewedAt).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' })}</small></span>
                <button className="btn small" onClick={() => { s.selectPosition(h.positionId); if (!s.view2dOnly) s.setMode('seat'); }}>{t('Ver')}</button>
              </li>
            ))}
          </ul>
          {hist.length > 0 && <button className="btn small ghost" onClick={() => { s.clearHistory(); s.notify(t('Histórico apagado.')); }}>{t('Apagar histórico')}</button>}
        </>
      )}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={sharePlan}>{t('Compartilhar plano')}</button>
        <button className="btn" onClick={() => window.print()}>{t('Imprimir resumo')}</button>
      </div>
    </div>
  );
}
