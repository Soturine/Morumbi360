import {
  type BowlModel, type Bvh, type Vec3, distanceToCurve, evalCurve, fieldAngleDeg, rowGeom, segmentHit,
} from '@m360/stadium-core';

export interface PickResult {
  readonly levelId: string;
  readonly row: number;
  readonly t: number;
  readonly sectorId: string | null;
  readonly point: Vec3;
}

/**
 * Converte um raio (origem + direção) em (nível, fileira, t) usando a BVH da malha de degraus do core.
 * O inverso usa a curva de referência de cada nível: distância normal → fileira; altura confirma o nível.
 */
export function pickRay(model: BowlModel, bvh: Bvh, origin: Vec3, dir: Vec3, precise = true): PickResult | null {
  const far: Vec3 = [origin[0] + dir[0] * 2000, origin[1] + dir[1] * 2000, origin[2] + dir[2] * 2000];
  const hit = segmentHit(bvh, origin, far, 0.01);
  if (!hit) return null;
  const point: Vec3 = [origin[0] + (far[0] - origin[0]) * hit.u, origin[1] + (far[1] - origin[1]) * hit.u, origin[2] + (far[2] - origin[2]) * hit.u];
  let best: PickResult | null = null;
  let bestErr = Infinity;
  for (const level of model.levels) {
    const pr = level.profile;
    const top = pr.startHeightM + (pr.rows - 1) * pr.riserM + 0.1;
    if (point[1] < pr.startHeightM - 1.2 || point[1] > top + 0.2) continue;
    const ref = model.curveFor(level.id).curve;
    const { distance, t } = distanceToCurve(ref, [point[0], point[2]], precise ? 1024 : 192);
    const c = evalCurve(ref, t);
    const outside = Math.hypot(point[0], point[2]) >= Math.hypot(c[0], c[1]);
    const offset = outside ? distance : -distance;
    const row = Math.floor((offset - pr.startOffsetM) / pr.treadM) + 1;
    if (row < 1 || row > pr.rows) continue;
    const g = rowGeom(level, row);
    const err = Math.abs(point[1] - g.floorM);
    if (err < bestErr && err < 1.0) {
      bestErr = err;
      const angle = fieldAngleDeg([point[0], point[2]]);
      best = { levelId: level.id, row, t, sectorId: model.sectorAt(level.id, row, angle)?.id ?? null, point };
    }
  }
  return best;
}
