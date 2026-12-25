import { useMemo, type KeyboardEvent } from 'react';
import { type BowlModel, evalCurve, outwardNormal, SEATED, STANDING } from '@m360/stadium-core';
import { levelShort, t, num } from '../i18n/index.ts';

interface Eye { readonly levelId: string; readonly row: number; readonly t: number; readonly posture: 'seated' | 'standing' }

/** Distância (m) de um ponto ao retângulo do gramado. */
const toPitch = (m: BowlModel, x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - m.pack.field.widthM / 2), Math.max(0, Math.abs(z) - m.pack.field.lengthM / 2));

/**
 * Corte transversal do estádio, desenhado com o mesmo perfil que gera o 3D e as métricas (sem escala vertical exagerada).
 * Serve para escolher o nível e, com um lugar selecionado, mostra a linha de visão até a linha do campo.
 */
export function BowlSection({ model, active, hidden, eye, onPick }: {
  model: BowlModel;
  active?: string | null;
  hidden?: readonly string[];
  eye?: Eye | null;
  onPick?: (levelId: string) => void;
}) {
  const g = useMemo(() => {
    const levels = [...model.levels].sort((a, b) => a.order - b.order);
    const top = levels[levels.length - 1]!;
    // sem lugar escolhido, corta no meio da lateral leste
    const at = eye?.t ?? 0;
    const curve = model.curveFor(top.id).curve;
    const p = evalCurve(curve, at), n = outwardNormal(curve, at);
    const d0 = toPitch(model, p[0], p[1]);
    const shapes = levels.map((l) => {
      const pr = l.profile;
      const x0 = d0 + pr.startOffsetM;
      const pts: [number, number][] = [[x0, pr.startHeightM + pr.frontWallM], [x0 + 0.25, pr.startHeightM + pr.frontWallM], [x0 + 0.25, pr.startHeightM]];
      for (let r = 0; r < pr.rows; r++) {
        const y = pr.startHeightM + r * pr.riserM;
        pts.push([x0 + r * pr.treadM, y], [x0 + (r + 1) * pr.treadM, y]);
      }
      const x1 = x0 + pr.rows * pr.treadM, y1 = pr.startHeightM + (pr.rows - 1) * pr.riserM;
      const suspended = pr.startHeightM > 2;
      pts.push(...(suspended ? [[x1, y1 - 1.2], [x0, pr.startHeightM - 1.2]] as [number, number][] : [[x1, 0], [x0, 0]] as [number, number][]));
      return { l, pts, x0, x1, y1 };
    });
    const last = shapes[shapes.length - 1]!;
    const rim = last.x1 + (model.pack.bowl.rimWalkway?.widthM ?? 0);
    const H = model.pack.bowl.facadeHeightM.value;
    return { shapes, last, rim, H, d0, n };
  }, [model, eye?.t]);

  const eyePt = (() => {
    if (!eye) return null;
    const s = g.shapes.find((x) => x.l.id === eye.levelId);
    if (!s) return null;
    const pr = s.l.profile;
    const h = eye.posture === 'standing' ? STANDING.eyeHeightM : SEATED.eyeHeightM;
    return { x: s.x0 + (eye.row - 0.5) * pr.treadM, floor: pr.startHeightM + (eye.row - 1) * pr.riserM, y: pr.startHeightM + (eye.row - 1) * pr.riserM + h };
  })();

  const left = -9, right = g.rim + 3, up = g.H + 3, down = -2.5;
  const P = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${(-y).toFixed(2)}`).join('');
  const key = (e: KeyboardEvent, id: string) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick?.(id); } };
  const dist = eyePt ? Math.hypot(eyePt.x, eyePt.y) : null;

  return (
    <svg className="section" viewBox={`${left} ${-up} ${right - left} ${up - down}`} role="group"
      aria-label={eyePt ? t('Corte do estádio no lugar escolhido, com a linha de visão até a beira do campo') : t('Corte do estádio: escolha um nível')}>
      <line className="sec-ground" x1={left} y1={0} x2={right} y2={0} />
      <line className="sec-pitch" x1={left} y1={-0.15} x2={0} y2={-0.15} />
      <path className="sec-rim" d={P([[g.last.x1, g.last.y1], [g.rim, g.last.y1], [g.rim, g.H], [g.rim + 0.6, g.H], [g.rim + 0.6, g.last.y1 - 1.6], [g.last.x1, g.last.y1 - 1.2]]) + 'Z'} />
      {g.shapes.map(({ l, pts, x0, x1, y1 }) => (
        <g key={l.id} className={`sec-level${active === l.id || eye?.levelId === l.id ? ' on' : ''}${hidden?.includes(l.id) ? ' off' : ''}`}
          {...(onPick ? { role: 'button', tabIndex: 0, 'aria-pressed': active === l.id, 'aria-label': t(l.name), onClick: () => onPick(l.id), onKeyDown: (e: KeyboardEvent) => key(e, l.id) } : {})}>
          {/* área de toque maior que o desenho */}
          {onPick && <path className="sec-hit" d={P([[x0 - 1, l.profile.startHeightM - 1], [x0 - 1, l.profile.startHeightM + 4], [x1, y1 + 4], [x1 + 1, y1 - 2]]) + 'Z'} />}
          <path className="sec-body" d={P(pts) + 'Z'} />
          {onPick && <text x={x0 - 2} y={-(l.profile.startHeightM + (l.order === 0 || l.profile.startHeightM < 2 ? 0.6 : 1.2))} textAnchor="end">{levelShort(l.name)}</text>}
        </g>
      ))}
      {eyePt && (
        <g className="sec-eye">
          <line x1={eyePt.x} y1={-eyePt.y} x2={0} y2={0} />
          <circle cx={0} cy={0} r={0.55} />
          <path d={`M${eyePt.x},${-eyePt.floor}V${-eyePt.y}`} />
          <circle className="sec-head" cx={eyePt.x} cy={-eyePt.y} r={0.9} />
          <text x={eyePt.x / 2} y={-(eyePt.y / 2) - 1.8} textAnchor="middle">{num(dist!)} m</text>
        </g>
      )}
      <text className="sec-note" x={left + 0.5} y={-1.6}>{t('campo')}</text>
    </svg>
  );
}
