import * as THREE from 'three';

/**
 * Raio (m) em volta do centro do campo fora do qual nada aparece no mapa de sombras, que cobre um quadrado de lado
 * 2 × `halfM` visto do sol. Na direção do sol o alcance cresce quanto mais baixo ele está. `maxAbsY` é a maior
 * distância vertical dos objetos até o gramado.
 */
export function shadowReachM(halfM: number, sinElevation: number, maxAbsY: number): number {
  return sinElevation < 0.02 ? Infinity : Math.hypot(halfM, (halfM + maxAbsY) / sinElevation);
}

/** Quantos valores de uma lista crescente ficam até `limit`. */
export function countWithin(sorted: readonly number[], limit: number): number {
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! <= limit) lo = mid + 1; else hi = mid;
  }
  return lo;
}

/**
 * Só no mapa de sombras, desenha apenas os objetos que podem aparecer nele. A malha precisa estar ordenada por
 * `distances` (m até o centro do campo, crescente); `setCount(n)` limita o desenho aos n primeiros.
 */
export function limitCasters(mesh: THREE.Mesh, distances: readonly number[], maxAbsY: number, setCount: (n: number) => void) {
  const sun = new THREE.Vector3();
  mesh.onBeforeShadow = (_r, _o, _c, shadowCamera) => {
    const cam = shadowCamera as THREE.OrthographicCamera;
    cam.getWorldDirection(sun);
    setCount(countWithin(distances, shadowReachM(cam.right, Math.abs(sun.y), maxAbsY)));
  };
  mesh.onAfterShadow = () => setCount(distances.length);
}

/** Distância (m) do centro do campo ao contorno. */
export function ringDistance(ring: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length]!;
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const k = l2 ? Math.min(1, Math.max(0, -(ax * dx + az * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(ax + dx * k, az + dz * k));
  });
  return best;
}
