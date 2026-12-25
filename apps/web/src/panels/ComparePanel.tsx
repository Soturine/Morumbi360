import { useEffect, useState } from 'react';
import { IMPORTED_SHARE_MSG } from '../data/venues.ts';
import { encodeShare, resolvePosition, seatPose, SEATED, STANDING } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import type { StadiumRenderer } from '../engine/StadiumRenderer.ts';
import { usePositionMetrics } from './PositionPanel.tsx';
import { fmtCm, fmtM, fmtPct, fmtWhen } from '../components/common.tsx';
import { t } from '../i18n/index.ts';
import { formatBrl } from '../storage/local.ts';

export function ComparePanel() {
  const { venue, rendererRef } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const [a, b] = s.compareIds;
  const ma = usePositionMetrics(a, s.posture, s.scenario.when, undefined, 'a').metrics;
  const mb = usePositionMetrics(b, s.posture, s.scenario.when, undefined, 'b').metrics;
  const [thumbs, setThumbs] = useState<[string | null, string | null]>([null, null]);

  useEffect(() => {
    if (s.view2dOnly) return;
    const posture = s.posture === 'standing' ? STANDING : SEATED;
    const shot = (r: StadiumRenderer, id: string | null) => {
      const p = id ? resolvePosition(model, id) : null;
      return p ? r.renderPoseToDataUrl(seatPose(p, posture, s.fovDeg)) : null;
    };
    // ao abrir um link de comparação, este painel monta antes de o 3D existir: espera por ele
    let h = setTimeout(function draw() {
      const r = rendererRef.current;
      if (r) setThumbs([shot(r, a), shot(r, b)]);
      else h = setTimeout(draw, 150);
    }, 50);
    return () => clearTimeout(h);
  }, [a, b, s.view2dOnly, s.posture, s.fovDeg, s.scenario.when, s.scenario.crowdDensity, model, rendererRef]);

  const label = (id: string | null) => {
    const p = id ? resolvePosition(model, id) : null;
    if (!p) return '—';
    return `${p.sectorId ? model.sectorById(p.sectorId)?.name : t('Sem setor')}, ${t('fileira {n}', { n: p.row })}`;
  };
  const price = (id: string | null) => {
    const p = id ? resolvePosition(model, id) : null;
    const up = p?.sectorId ? s.userPrices.find((x) => x.sectorId === p.sectorId) : undefined;
    return up ? t('{v} (informado por você)', { v: formatBrl(up.amountMinor) }) : t('desconhecido');
  };
  const rows: [string, (m: NonNullable<typeof ma>) => string][] = [
    [t('Campo visível'), (m) => fmtPct(m.visibility.physicalVisibility)],
    [t('Faixa pela incerteza'), (m) => (m.visibilityRange ? t('{a} a {b}', { a: fmtPct(m.visibilityRange.lo), b: fmtPct(m.visibilityRange.hi) }) : '—')],
    [t('Em dia de jogo, com placas'), (m) => (m.visibilityMatchday === null ? '—' : fmtPct(m.visibilityMatchday))],
    [t('Com a torcida em pé à frente'), (m) => fmtPct(m.visibilityCrowdStanding)],
    [t('Centro do campo'), (m) => fmtM(m.distances.toCenterM)],
    [t('Ponto mais próximo do gramado'), (m) => fmtM(m.distances.toNearestFieldM)],
    [t('Gol mais próximo'), (m) => fmtM(m.distances.toNearGoalM)],
    [t('Altura dos olhos'), (m) => fmtM(m.distances.eyeHeightM)],
    [t('Folga sobre quem está à frente'), (m) => (m.cValueM === null ? '—' : fmtCm(m.cValueM))],
    [t('Sol no horário'), (m) => (m.shade === 'sun' ? t('Sol direto') : m.shade === 'shade' ? t('Sombra') : m.shade === 'night' ? t('Noite') : '—')],
  ];

  const view = (id: string | null) => { if (id) { s.selectPosition(id); if (!s.view2dOnly) s.setMode('seat'); } };
  const shareCmp = async () => {
    if (venue.origin === 'imported') { s.notify(t(IMPORTED_SHARE_MSG)); return; }
    const hash = encodeShare({ venue: pack.id, pack: pack.packVersion, layout: model.layout.id, ...(a ? { pos: a } : {}), ...(b ? { cmp: b } : {}), posture: s.posture, fov: s.fovDeg, when: s.scenario.when });
    try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}${location.search}#${hash}`); s.notify(t('Link da comparação copiado.')); }
    catch { history.replaceState(null, '', `#${hash}`); s.notify(t('O link está na barra de endereço.')); }
  };

  return (
    <div>
      <h2>{t('Comparar lugares')}</h2>
      <p className="lead">{t('Os dois lugares com a mesma postura ({p}), a mesma lente ({f}°) e o mesmo horário ({w}).', { p: s.posture === 'seated' ? t('sentado') : t('em pé'), f: Math.round(s.fovDeg), w: fmtWhen(s.scenario.when) })}</p>
      {!a && !b && <div className="notice info">{t('Use “Comparar” em Explorar ou em Lugar para trazer um lugar para cá.')}</div>}
      <div className="thumbs" aria-live="polite">
        {[a, b].map((id, i) => (
          <div key={i}>
            <div className="spread">
              <strong className="slot">{i === 0 ? 'A' : 'B'}</strong>
              <span className="slot-name">{id ? label(id) : t('vazio')}</span>
              {id && <button className="btn small ghost icon" aria-label={t('Remover {x}', { x: i === 0 ? 'A' : 'B' })} onClick={() => s.setCompare(i as 0 | 1, null)}>✕</button>}
            </div>
            {thumbs[i] ? <img src={thumbs[i]!} alt={t('Perspectiva estimada do lugar {x}', { x: i === 0 ? 'A' : 'B' })} /> : <div className="thumb-empty">{id ? (s.view2dOnly ? t('sem 3D') : '…') : t('Escolha um lugar')}</div>}
            {id && <button className="btn small" onClick={() => view(id)}>{t('Ver deste lugar')}</button>}
          </div>
        ))}
      </div>
      {(a || b) && (
        <table>
          <thead><tr><th>{t('Medida')}</th><th>A</th><th>B</th></tr></thead>
          <tbody>
            {rows.map(([k, f]) => <tr key={k}><td>{k}</td><td className="num">{a ? (ma ? f(ma) : '…') : '—'}</td><td className="num">{b ? (mb ? f(mb) : '…') : '—'}</td></tr>)}
            <tr><td>{t('Preço')}</td><td className="num">{a ? price(a) : '—'}</td><td className="num">{b ? price(b) : '—'}</td></tr>
          </tbody>
        </table>
      )}
      <div className="row">
        <button className="btn" disabled={!a || !b} onClick={() => { s.setCompare(0, b); s.setCompare(1, a); }}>{t('Trocar A e B')}</button>
        <button className="btn" disabled={!a && !b} onClick={shareCmp}>{t('Compartilhar comparação')}</button>
      </div>
      <p className="hint">{t('As imagens são desenhadas a partir da geometria estimada, não são fotos. O preço é o que você anotar em Recomendar.')}</p>
    </div>
  );
}
