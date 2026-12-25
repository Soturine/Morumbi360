import { useEffect, useRef, useState } from 'react';
import { makePosition, resolvePosition, seatPose, SEATED, STANDING, NO_SECTOR, nearestFieldPoint } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import { StadiumRenderer } from './StadiumRenderer.ts';
import { VENUES, loadContext, type VenueId } from '../data/venues.ts';
import type { GridCell } from '../workers/protocol.ts';
import { t } from '../i18n/index.ts';
import { TimeBar } from '../components/TimeBar.tsx';
import { CANCELLED } from '../workers/client.ts';

/** Grade de heatmap indexada por (nível, fileira-bucket, t-bucket), alinhada ao worker. */
function gridLookup(cells: readonly GridCell[]) {
  const map = new Map<string, number>();
  for (const c of cells) map.set(`${c.levelId}|${c.row}|${Math.floor(c.t * 120)}`, c.value);
  return (levelId: string, row: number, t: number) => {
    const rb = 1 + 3 * Math.round((row - 1) / 3);
    const k = Math.floor((((t % 1) + 1) % 1) * 120);
    return map.get(`${levelId}|${rb}|${k}`) ?? map.get(`${levelId}|${rb - 3}|${k}`) ?? Number.NaN;
  };
}

export function Viewer3D() {
  const { venue, batch, rendererRef } = useVenue();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [lost, setLost] = useState(false);
  const [heatProgress, setHeatProgress] = useState<number | null>(null);
  const s = useApp();

  // montar/desmontar renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let r: StadiumRenderer;
    try {
      r = new StadiumRenderer(canvas, venue, useApp.getState().settings.quality);
    } catch {
      useApp.getState().setWebgl(false);
      return;
    }
    rendererRef.current = r;
    let alive = true;
    // entorno (OSM/LiDAR) só para o pack do repositório: um pack importado com o mesmo id não herda o entorno
    if (venue.origin === 'bundled' && Object.hasOwn(VENUES, venue.pack.id)) void loadContext(venue.pack.id as VenueId).then((ctx) => { if (alive && ctx) r!.setContext(ctx, venue.pack.gates); });
    r.controls.reducedMotion = useApp.getState().settings.reducedMotion;
    r.onPick = (p) => {
      const st = useApp.getState();
      if (!p) return;
      st.selectSector(p.sectorId, p.levelId);
      const pos = makePosition(venue.model, p.levelId, p.row, p.t);
      st.selectPosition(pos.id);
    };
    r.onHover = (p) => useApp.getState().setHoverSector(p?.sectorId ?? null);
    r.onContextLost = () => setLost(true);
    r.onContextRestored = () => setLost(false);
    (window as unknown as { __m360?: unknown }).__m360 = { renderer: r, venue };
    const ro = new ResizeObserver(([e]) => {
      if (e) r.resize(Math.round(e.contentRect.width), Math.round(e.contentRect.height));
    });
    ro.observe(canvas.parentElement!);
    return () => {
      alive = false;
      ro.disconnect();
      r.dispose();
      rendererRef.current = null;
    };
  }, [venue, rendererRef]);

  const r = rendererRef.current;

  // qualidade e movimento reduzido
  useEffect(() => { rendererRef.current?.setQuality(s.settings.quality); }, [s.settings.quality, rendererRef]);
  useEffect(() => { if (rendererRef.current) rendererRef.current.controls.reducedMotion = s.settings.reducedMotion; }, [s.settings.reducedMotion, rendererRef]);

  // ambiente (sol) e cenário
  useEffect(() => { rendererRef.current?.setEnvironment(s.scenario.when); }, [s.scenario.when, r, rendererRef]);
  useEffect(() => { rendererRef.current?.setClouds(s.scenario.clouds); }, [s.scenario.clouds, r, rendererRef]);
  useEffect(() => { rendererRef.current?.setLabels(s.scenario.labels); }, [s.scenario.labels, r, rendererRef]);
  useEffect(() => {
    const hidden = new Set(venue.model.levels.map((l, i) => (s.hiddenLevels.includes(l.id) ? i : -1)).filter((i) => i >= 0));
    const seatPos = s.mode === 'seat' && s.positionId ? resolvePosition(venue.model, s.positionId) : null;
    rendererRef.current?.setScenario({ crowdDensity: s.scenario.crowdDensity, standing: s.scenario.crowdStanding, match: s.scenario.simulateMatch, flags: s.scenario.flags, hiddenLevels: hidden, excludeNear: seatPos?.floor ?? null });
    venue.model.levels.forEach((l, i) => rendererRef.current?.setLevelVisibility(i, !s.hiddenLevels.includes(l.id)));
  }, [s.scenario.crowdDensity, s.scenario.crowdStanding, s.scenario.simulateMatch, s.scenario.flags, s.hiddenLevels, s.mode, s.positionId, r, venue, rendererRef, s.settings.quality]);

  // destaque de setor e pintura (incl. heatmap)
  const [heatFn, setHeatFn] = useState<((gi: number) => number) | null>(null);
  useEffect(() => {
    const seats = venue.seats;
    const levels = venue.model.levels;
    if (s.heat === 'none') { setHeatFn(null); return; }
    if (s.heat === 'distance' || s.heat === 'height') {
      const vals = new Float32Array(seats.count);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < seats.count; i++) {
        const x = seats.positions[i * 3]!, y = seats.positions[i * 3 + 1]! + 1.2, z = seats.positions[i * 3 + 2]!;
        const nf = nearestFieldPoint(venue.pack.field, x, z);
        const v = s.heat === 'distance' ? Math.hypot(x - nf[0], y, z - nf[2]) : y;
        vals[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      setHeatFn(() => (gi: number) => (s.heat === 'distance' ? 1 - (vals[gi]! - lo) / (hi - lo) : (vals[gi]! - lo) / (hi - lo)));
      useApp.setState({ heatRange: { lo, hi, unit: 'm' } });
      return;
    }
    if (!batch) return;
    let cancelled = false;
    setHeatProgress(0);
    batch.grid(s.heat, s.scenario.when, (d, t) => !cancelled && setHeatProgress(d / t)).then((cells) => {
      if (cancelled) return;
      const look = gridLookup(cells);
      const vals = cells.map((c) => c.value).filter((v) => Number.isFinite(v));
      const lo = s.heat === 'visibility' ? Math.min(...vals) : 0;
      const hi = s.heat === 'visibility' ? Math.max(...vals) : 1;
      useApp.setState({ heatRange: { lo, hi, unit: s.heat === 'visibility' ? '%' : '' } });
      setHeatFn(() => (gi: number) => {
        const v = look(levels[seats.levelIndex[gi]!]!.id, seats.row[gi]!, seats.t[gi]!);
        return Number.isFinite(v) ? (hi > lo ? (v - lo) / (hi - lo) : 1) : Number.NaN;
      });
      setHeatProgress(null);
    }).catch((e: Error) => {
      if (cancelled) return;
      setHeatProgress(null);
      if (e.message !== CANCELLED) useApp.getState().notify(t('Mapa de calor indisponível: {e}', { e: e.message }));
    });
    return () => { cancelled = true; };
  }, [s.heat, s.heat === 'shade' ? s.scenario.when : null, venue, batch]);

  useEffect(() => {
    const idx = (id: string | null) => (id ? venue.model.sectors.findIndex((x) => x.id === id) : -1);
    const sel = idx(s.selectedSectorId), hov = idx(s.hoverSectorId);
    // Dentro da visão do assento não há destaque: a cena deve parecer o estádio, não a UI.
    const inSeat = s.mode === 'seat';
    rendererRef.current?.paintSeats(!inSeat && sel >= 0 ? sel : null, !inSeat && hov >= 0 && hov !== NO_SECTOR ? hov : null, inSeat ? null : heatFn);
    rendererRef.current?.highlightSector(inSeat ? null : s.selectedSectorId);
  }, [s.selectedSectorId, s.hoverSectorId, s.mode, heatFn, venue, r, rendererRef, s.settings.quality]);

  // posição e modo assento
  useEffect(() => {
    const rr = rendererRef.current;
    if (!rr) return;
    const pos = s.positionId ? resolvePosition(venue.model, s.positionId) : null;
    if (!pos) { rr.setMarker(null); if (rr.controls.mode === 'seat') rr.exitSeat(); return; }
    const pose = seatPose(pos, s.posture === 'standing' ? STANDING : SEATED, s.fovDeg);
    if (s.mode === 'seat') {
      if (rr.controls.mode === 'seat') rr.updateSeat(pose);
      else rr.enterSeat(pose);
      rr.setMarker(null);
    } else {
      if (rr.controls.mode === 'seat') rr.exitSeat();
      rr.setMarker(pos.floor);
    }
  }, [s.positionId, s.mode, s.posture, s.fovDeg, venue, r, rendererRef]);

  const pos = s.positionId ? resolvePosition(venue.model, s.positionId) : null;
  const sector = pos?.sectorId ? venue.model.sectorById(pos.sectorId) : undefined;
  const level = pos ? venue.model.levelById(pos.levelId) : undefined;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="gl"
        tabIndex={0}
        aria-label={t('Estádio em 3D. Arraste para girar, use + e − para aproximar e as setas para orbitar. Clique numa arquibancada para escolher um lugar. A planta 2D e a lista de setores fazem o mesmo.')}
      />
      {lost && (
        <div className="lost" role="alert">
          <div>
            <p>{t('O contexto gráfico (WebGL) foi perdido. Tentando recuperar…')}</p>
            <button className="btn" onClick={() => useApp.getState().setView2dOnly(true)}>{t('Usar planta 2D')}</button>
          </div>
        </div>
      )}
      <div className="dock">
        {heatProgress !== null && (
          <div className="plate progress" role="status">
            {t('Calculando mapa de calor… {n}%', { n: Math.round(heatProgress * 100) })}
          </div>
        )}
        {s.mode === 'seat' && pos && (
          <div className="plate seatbar" role="region" aria-label={t('Controles da visão da posição')}>
            <div className="where">
              <strong>{sector?.name ?? t('Região sem setor identificado')}, {t('fileira {n}', { n: pos.row })}</strong>
              <small>{t('{l}. Perspectiva estimada de uma posição virtual, não é foto.', { l: t(level?.name ?? '') })}</small>
            </div>
            <div className="segmented" role="group" aria-label={t('Postura')}>
              <button aria-pressed={s.posture === 'seated'} onClick={() => s.setPosture('seated')}>{t('Sentado')}</button>
              <button aria-pressed={s.posture === 'standing'} onClick={() => s.setPosture('standing')}>{t('Em pé')}</button>
            </div>
            <label className="fov" title={t('Muda a lente, não aproxima o lugar')}>
              {t('Lente {n}°', { n: Math.round(s.fovDeg) })}
              <input type="range" min={30} max={90} step={1} value={s.fovDeg} onChange={(e) => s.setFov(+e.target.value)} aria-label={t('Campo de visão vertical (graus)')} />
            </label>
            <button className="btn small primary" onClick={() => s.setMode('orbit')}>{t('Sair da visão')}</button>
          </div>
        )}
        <TimeBar />
      </div>
    </>
  );
}
