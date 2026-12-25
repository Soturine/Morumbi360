import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { farBodyGeometry, farHeadGeometry, headGeometry, seatedBodyGeometry, tinyBodyGeometry, tinyHeadGeometry } from './people.ts';
import { farSeatGeometry, seatGeometry } from './seats.ts';

const triangles = (g: THREE.BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;
const box = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };

/** Cada triângulo tem de girar para o lado da normal declarada; senão o descarte de faces o apaga da tela. */
function windingAgrees(g: THREE.BufferGeometry): boolean {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.getAttribute('position'), n = flat.getAttribute('normal');
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    nn.fromBufferAttribute(n, i);
    if (b.sub(a).cross(c.sub(a)).dot(nn) <= 0) return false;
  }
  return true;
}

describe('malhas de longe (ADR-041)', () => {
  const pairs: [string, THREE.BufferGeometry, THREE.BufferGeometry][] = [
    ['cadeira', seatGeometry(), farSeatGeometry()],
    ['corpo', seatedBodyGeometry(), farBodyGeometry()],
    ['cabeça', headGeometry(0.11, 0.68), farHeadGeometry(0.11, 0.68)],
    ['corpo mínimo', seatedBodyGeometry(), tinyBodyGeometry()],
    ['cabeça mínima', headGeometry(0.11, 0.68), tinyHeadGeometry(0.11, 0.68)],
  ];
  it.each(pairs)('%s: menos triângulos, mesmo topo e largura parecida', (_, near, far) => {
    expect(triangles(far)).toBeLessThan(triangles(near) / 2);
    const n = box(near), f = box(far);
    expect(Math.abs(f.max.y - n.max.y)).toBeLessThan(0.06);
    expect(Math.abs(f.max.x - f.min.x - (n.max.x - n.min.x))).toBeLessThan(0.1);
  });
  it.each(pairs)('%s: faces viradas para fora', (_, __, far) => {
    expect(windingAgrees(far)).toBe(true);
  });
});
