import { useEffect, useState } from 'react';
import { encodeShare, resolvePosition } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import type { PositionMetrics } from '../workers/protocol.ts';
import { ConfidenceChip, fmtDeg, fmtM, fmtPct, Metric } from '../components/common.tsx';

export function usePositionMetrics(positionId: string | null, posture: 'seated' | 'standing', when: string, fov?: number) {
  const { analysis } = useVenue();
  const [m, setM] = useState<PositionMetrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!positionId || !analysis) { setM(null); return; }
    let live = true;
    setErr(null);
    analysis.position({ positionId, posture, whenLocal: when, ...(fov ? { pose: { yaw: 0, pitch: 0, vFovDeg: fov } } : {}) })
      .then((r) => live && setM(r))
      .catch((e: Error) => live && e.message !== 'cancelado' && setErr(e.message));
    return () => { live = false; };
  }, [positionId, posture, when, analysis, fov]);
  return { metrics: m, error: err };
}

export function PositionPanel() {
  const { venue } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const pos = s.positionId ? resolvePosition(model, s.positionId) : null;
  const { metrics, error } = usePositionMetrics(pos?.id ?? null, s.posture, s.scenario.when);

  if (!pos) {
    return (
      <div>
        <h2>Sua posição</h2>
        <p className="lead">Nenhuma posição escolhida. Toque em uma arquibancada no 3D ou use “Ver deste setor” na aba Explorar.</p>
      </div>
    );
  }
  const sector = pos.sectorId ? model.sectorById(pos.sectorId) : undefined;
  const level = model.levelById(pos.levelId)!;
  const isFav = s.favorites.some((f) => f.positionId === pos.id && f.venueId === pack.id);
  const ticket = pack.officialLinks.find((l) => l.id === 'ingressos');

  const share = async () => {
    const hash = encodeShare({ venue: pack.id, pack: pack.packVersion, layout: model.layout.id, pos: pos.id, posture: s.posture, fov: s.fovDeg, when: s.scenario.when });
    const url = `${location.origin}${location.pathname}${location.search}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      s.notify('Link copiado. Ele não contém dados pessoais.');
    } catch {
      history.replaceState(null, '', `#${hash}`);
      s.notify('Link atualizado na barra de endereço.');
    }
  };

  return (
    <div>
      <div className="spread">
        <h2>{sector?.name ?? 'Região sem setor identificado'}</h2>
        <ConfidenceChip c={sector ? sector.geometryEvidence.confidence : 'UNKNOWN'} />
      </div>
      <p className="lead">{level.name} · fileira {pos.row} do perfil estimado · <strong>posição virtual</strong> (não é um assento numerado).</p>
      <div className="row">
        {!s.view2dOnly && (s.mode === 'seat'
          ? <button className="btn" onClick={() => s.setMode('orbit')}>Voltar à visão geral</button>
          : <button className="btn primary" onClick={() => s.setMode('seat')}>Ver desta posição</button>)}
        <button className="btn" aria-pressed={isFav} onClick={() => s.toggleFavorite({ positionId: pos.id, venueId: pack.id, packVersion: pack.packVersion, label: `${sector?.name ?? level.name} · fileira ${pos.row}` })}>
          {isFav ? '★ Favorito' : '☆ Favoritar'}
        </button>
        <button className="btn" onClick={share}>Compartilhar</button>
        <button className="btn" onClick={() => { s.setCompare(s.compareIds[0] && s.compareIds[0] !== pos.id ? 1 : 0, pos.id); s.setTab('comparar'); }}>Comparar</button>
      </div>

      <h3>Visão</h3>
      <div className="row" role="group" aria-label="Postura">
        <button className="btn small" aria-pressed={s.posture === 'seated'} onClick={() => s.setPosture('seated')}>Sentado (olhos a 1,20 m)</button>
        <button className="btn small" aria-pressed={s.posture === 'standing'} onClick={() => s.setPosture('standing')}>Em pé (1,60 m)</button>
      </div>
      <label className="field">
        Campo de visão vertical: {Math.round(s.fovDeg)}° (lente da câmera; não aproxima a posição)
        <input type="range" min={30} max={90} value={s.fovDeg} onChange={(e) => s.setFov(+e.target.value)} />
      </label>

      <h3>Métricas desta posição</h3>
      {error && <div className="notice err">Não foi possível calcular: {error}</div>}
      {!metrics && !error && <p className="lead" role="status">Calculando linhas de visão…</p>}
      {metrics && (
        <>
          <div className="metric-grid">
            <Metric k="Campo fisicamente visível" v={fmtPct(metrics.visibility.physicalVisibility)} h={`sem torcida; ${metrics.visibility.samples} amostras${metrics.visibility.convergenceDelta !== null ? `, ±${(metrics.visibility.convergenceDelta * 100).toFixed(1)} p.p.` : ''}`} />
            <Metric k="Com torcida em pé à frente" v={fmtPct(metrics.visibilityCrowdStanding)} h="cenário simulado (2 fileiras)" />
            <Metric k="Distância ao centro do campo" v={fmtM(metrics.distances.toCenterM)} h={`horizontal ${fmtM(metrics.distances.toCenterHorizontalM)}`} />
            <Metric k="Ao ponto mais próximo do gramado" v={fmtM(metrics.distances.toNearestFieldM)} h={`horizontal ${fmtM(metrics.distances.toNearestFieldHorizontalM)}`} />
            <Metric k="Ao gol mais próximo / distante" v={`${fmtM(metrics.distances.toNearGoalM)} / ${fmtM(metrics.distances.toFarGoalM)}`} />
            <Metric k="Altura dos olhos" v={fmtM(metrics.distances.eyeHeightM)} h={`olhando ${fmtDeg(metrics.distances.depressionToCenterDeg)} para baixo até o centro`} />
            <Metric k="C-value (linha de visão)" v={metrics.cValueM === null ? '—' : `${(metrics.cValueM * 100).toFixed(1)} cm`} h={metrics.cValueM === null ? 'primeira fileira: limitada pelo parapeito' : 'folga sobre os olhos de quem está à frente'} />
            <Metric k={`Sol no horário (${s.scenario.when.slice(11)})`} v={metrics.shade === 'sun' ? 'Sol direto' : metrics.shade === 'shade' ? 'Sombra' : metrics.shade === 'night' ? 'Sol abaixo do horizonte' : '—'} h={metrics.sunElevationDeg !== null ? `elevação solar ${fmtDeg(metrics.sunElevationDeg)}; sem clima` : undefined} />
          </div>
          {metrics.visibility.obstructions.length > 0 && (
            <div className="notice info">Obstruções estimadas: {metrics.visibility.obstructions.map((o) => `${o.label} (${fmtPct(o.areaFraction)})`).join(', ')}.</div>
          )}
          <p className="lead" style={{ fontSize: 12 }}>
            Método {metrics.visibility.methodologyVersion}: raios do olho a uma grade ponderada do gramado contra a malha estimada dos níveis (BVH). C-value conforme as diretrizes da FIFA (D·(N+R)/(D+T) − R). Precisão limitada pelo perfil estimado (incerteza de metros). Calculado em {metrics.computeMs.toFixed(0)} ms.
          </p>
        </>
      )}
      {ticket && (
        <div className="card">
          <strong>Gostou desta região?</strong>
          <p className="lead" style={{ margin: '4px 0 8px' }}>Preços, disponibilidade e regras de cada partida só no canal oficial. O Morumbi360 não vende ingressos nem garante lugares.</p>
          <a className="btn primary" href={ticket.url} target="_blank" rel="noopener noreferrer">Abrir {ticket.label} ↗</a>
        </div>
      )}
    </div>
  );
}
