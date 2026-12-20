import { useEffect, useState } from 'react';
import { IMPORTED_SHARE_MSG } from '../data/venues.ts';
import { encodeShare, resolvePosition, seatPose, SEATED, STANDING } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import { usePositionMetrics } from './PositionPanel.tsx';
import { fmtM, fmtPct } from '../components/common.tsx';
import { formatBrl } from '../storage/local.ts';

export function ComparePanel() {
  const { venue, rendererRef } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const [a, b] = s.compareIds;
  const ma = usePositionMetrics(a, s.posture, s.scenario.when).metrics;
  const mb = usePositionMetrics(b, s.posture, s.scenario.when).metrics;
  const [thumbs, setThumbs] = useState<[string | null, string | null]>([null, null]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r) return;
    const posture = s.posture === 'standing' ? STANDING : SEATED;
    const shot = (id: string | null) => {
      const p = id ? resolvePosition(model, id) : null;
      return p ? r.renderPoseToDataUrl(seatPose(p, posture, s.fovDeg)) : null;
    };
    const h = setTimeout(() => setThumbs([shot(a), shot(b)]), 50);
    return () => clearTimeout(h);
  }, [a, b, s.posture, s.fovDeg, s.scenario.when, s.scenario.crowdDensity, model, rendererRef]);

  const label = (id: string | null) => {
    const p = id ? resolvePosition(model, id) : null;
    if (!p) return '—';
    return `${p.sectorId ? model.sectorById(p.sectorId)?.name : 'Sem setor'} · fileira ${p.row}`;
  };
  const price = (id: string | null) => {
    const p = id ? resolvePosition(model, id) : null;
    const up = p?.sectorId ? s.userPrices.find((x) => x.sectorId === p.sectorId) : undefined;
    return up ? `${formatBrl(up.amountMinor)} (informado por você)` : 'desconhecido';
  };
  const rows: [string, (m: NonNullable<typeof ma>) => string][] = [
    ['Campo visível (sem torcida)', (m) => fmtPct(m.visibility.physicalVisibility)],
    ['Com torcida em pé à frente', (m) => fmtPct(m.visibilityCrowdStanding)],
    ['Distância ao centro', (m) => fmtM(m.distances.toCenterM)],
    ['Ao gramado (mais próximo)', (m) => fmtM(m.distances.toNearestFieldM)],
    ['Ao gol mais próximo', (m) => fmtM(m.distances.toNearGoalM)],
    ['Altura dos olhos', (m) => fmtM(m.distances.eyeHeightM)],
    ['C-value', (m) => (m.cValueM === null ? '—' : `${(m.cValueM * 100).toFixed(1)} cm`)],
    ['Sol no horário', (m) => (m.shade === 'sun' ? 'Sol' : m.shade === 'shade' ? 'Sombra' : m.shade === 'night' ? 'Noite' : '—')],
  ];

  const view = (id: string | null) => { if (id) { s.selectPosition(id); if (!s.view2dOnly) s.setMode('seat'); } };
  const shareCmp = async () => {
    if (venue.origin === 'imported') { s.notify(IMPORTED_SHARE_MSG); return; }
    const hash = encodeShare({ venue: pack.id, pack: pack.packVersion, layout: model.layout.id, ...(a ? { pos: a } : {}), ...(b ? { cmp: b } : {}), posture: s.posture, fov: s.fovDeg, when: s.scenario.when });
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}${location.search}#${hash}`); s.notify('Link da comparação copiado.'); }
    catch { history.replaceState(null, '', `#${hash}`); s.notify('Link na barra de endereço.'); }
  };

  return (
    <div>
      <h2>Comparar posições</h2>
      <p className="lead">Comparação justa: mesma postura ({s.posture === 'seated' ? 'sentado' : 'em pé'}), mesma lente (FOV {Math.round(s.fovDeg)}°) e mesmo cenário ({s.scenario.when.replace('T', ' ')}).</p>
      {!a && !b && <div className="notice info">Adicione posições usando “Comparar” na aba Explorar ou Lugar.</div>}
      <div className="thumbs" aria-live="polite">
        {[a, b].map((id, i) => (
          <div key={i}>
            <div className="spread" style={{ marginBottom: 4 }}>
              <strong style={{ fontSize: 13 }}>{i === 0 ? 'A' : 'B'}: {label(id)}</strong>
              {id && <button className="btn small ghost" aria-label={`Remover ${i === 0 ? 'A' : 'B'}`} onClick={() => s.setCompare(i as 0 | 1, null)}>✕</button>}
            </div>
            {thumbs[i] ? <img src={thumbs[i]!} alt={`Perspectiva estimada da posição ${i === 0 ? 'A' : 'B'}`} /> : <div className="card" style={{ aspectRatio: '16/10', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>{id ? (s.view2dOnly ? 'sem 3D' : '…') : 'vazio'}</div>}
            {id && <button className="btn small" style={{ marginTop: 4 }} onClick={() => view(id)}>Entrar nesta visão</button>}
          </div>
        ))}
      </div>
      {(a || b) && (
        <table style={{ marginTop: 12 }}>
          <thead><tr><th>Métrica</th><th>A</th><th>B</th></tr></thead>
          <tbody>
            {rows.map(([k, f]) => <tr key={k}><td>{k}</td><td>{ma ? f(ma) : '…'}</td><td>{b ? (mb ? f(mb) : '…') : '—'}</td></tr>)}
            <tr><td>Preço</td><td>{price(a)}</td><td>{b ? price(b) : '—'}</td></tr>
          </tbody>
        </table>
      )}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" disabled={!a || !b} onClick={() => { s.setCompare(0, b); s.setCompare(1, a); }}>Trocar A ↔ B</button>
        <button className="btn" disabled={!a && !b} onClick={shareCmp}>Compartilhar comparação</button>
      </div>
      <p className="lead" style={{ fontSize: 12, marginTop: 10 }}>Imagens são renderizações da geometria estimada, não fotografias. Sem dados oficiais de preço: use o campo de preço na aba Recomendar com o valor que você viu no canal oficial.</p>
    </div>
  );
}
