import type { Vec3 } from '../math.ts';
import { type Bvh, segmentHit } from './bvh.ts';

/**
 * Sombra geométrica: o ponto está na sombra se o raio em direção ao sol (frame de campo)
 * intercepta a malha antes de `maxDistM`. Sol abaixo do horizonte = sem sol direto.
 * Considera somente a geometria modelada (sem cobertura/marquise não documentada, sem nuvens).
 */
export function inShadow(bvh: Bvh, point: Vec3, sunDirField: Vec3, maxDistM = 600): 'sun' | 'shade' | 'night' {
  if (sunDirField[1] <= 0) return 'night';
  const end: Vec3 = [point[0] + sunDirField[0] * maxDistM, point[1] + sunDirField[1] * maxDistM, point[2] + sunDirField[2] * maxDistM];
  return segmentHit(bvh, [point[0], point[1] + 0.02, point[2]], end, 0.1) ? 'shade' : 'sun';
}
