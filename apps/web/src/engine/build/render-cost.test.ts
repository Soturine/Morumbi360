import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as fc from 'fast-check';
import type { VisualSeats } from '@m360/stadium-core';
import { countWithin, limitCasters, ringDistance, shadowReachM } from './casters.ts';
import { CHUNKS, FAR_DETAIL_M, chunkOf } from './chunks.ts';
import { mergeStatic } from './merge.ts';
import { CrowdLayer, SeatLayer } from './seats.ts';
import { patchShaders } from './shader-patches.ts';
import { SHADOW_HALF_M, createShadowMap, shadowMapSize } from './shadow-map.ts';

/** Triângulos no frame do grupo, com cor, em ordem estável: o que aparece na tela, sem depender de como foi agrupado. */
function triangles(root: THREE.Group): string[] {
  const out: string[] = [];
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), c = new THREE.Color();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry, p = g.getAttribute('position'), col = g.getAttribute('color');
    const n = g.index?.count ?? p.count;
    const groups = Array.isArray(o.material) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (const gr of groups) {
      const m = ([] as THREE.Material[]).concat(o.material)[gr.materialIndex ?? 0] as THREE.MeshStandardMaterial;
      for (let i = gr.start; i < gr.start + gr.count; i += 3) {
        const tri = [0, 1, 2].map((k) => {
          const j = g.index ? g.index.getX(i + k) : i + k;
          c.copy(m.color);
          if (m.vertexColors && col) c.multiply(new THREE.Color().fromBufferAttribute(col as THREE.BufferAttribute, j));
          return [...v.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld).toArray(), ...c.toArray()].map((x) => (Math.round(x * 1e3) / 1e3 + 0).toFixed(3)).join();
        });
        out.push(`${tri.join(' ')} ${m.roughness} ${o.castShadow}`);
      }
    }
  });
  return out.sort();
}

describe('mergeStatic', () => {
  const box = (color: string, x: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }));
    m.position.x = x;
    m.rotation.y = x;
    return m;
  };
  const build = () => {
    const g = new THREE.Group(), inner = new THREE.Group();
    inner.position.set(5, 1, 0);
    inner.add(box('#ff0000', 1), box('#00ff00', 2));
    const steel = new THREE.MeshStandardMaterial({ color: '#888888', roughness: 0.5 });
    const screen = new THREE.MeshStandardMaterial({ emissive: '#ffffff' });
    g.add(inner, box('#0000ff', 3), new THREE.Mesh(new THREE.BoxGeometry(4, 4, 1), [steel, steel, steel, steel, screen, steel]));
    return { g, screen };
  };
  it('desenha os mesmos triângulos, nas mesmas cores, com menos malhas', () => {
    const before = triangles(build().g);
    const { g, screen } = build();
    mergeStatic(g);
    const meshes: THREE.Mesh[] = [];
    g.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
    expect(triangles(g)).toEqual(before);
    expect(meshes).toHaveLength(3); // caixas foscas, aço e tela
    expect(meshes.some((m) => m.material === screen)).toBe(true); // o brilho da tela continua ajustável
  });
  it('grupo sem malhas continua vazio, sem erro (estádio sem elementos avulsos)', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(mergeStatic(new THREE.Group()).children).toHaveLength(0);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
  it('não mistura quem projeta sombra com quem não projeta', () => {
    const g = new THREE.Group(), a = box('#ff0000', 0), b = box('#ff0000', 4);
    a.castShadow = true;
    g.add(a, b);
    expect(mergeStatic(g).children.map((m) => m.castShadow).sort()).toEqual([false, true]);
  });
});

describe('quem entra no mapa de sombras', () => {
  it('um ponto visível no mapa nunca fica fora do alcance', async () => {
    await fc.assert(fc.property(
      fc.double({ min: 0.03, max: Math.PI / 2, noNaN: true }), fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
      fc.double({ min: -900, max: 900, noNaN: true }), fc.double({ min: -900, max: 900, noNaN: true }), fc.double({ min: -60, max: 60, noNaN: true }),
      (el, az, x, z, y) => {
        const cam = new THREE.OrthographicCamera(-170, 170, 170, -170);
        cam.position.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(500);
        cam.lookAt(0, 0, 0);
        cam.updateMatrixWorld(true);
        const p = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse);
        fc.pre(Math.abs(p.x) <= 170 && Math.abs(p.y) <= 170);
        expect(Math.hypot(x, z)).toBeLessThanOrEqual(shadowReachM(170, Math.sin(el), 60) + 1e-6);
      },
    ), { numRuns: 500 });
  });
  it('limita só durante as sombras e devolve o total depois', () => {
    const counts: number[] = [];
    const mesh = new THREE.Mesh();
    limitCasters(mesh, [10, 100, 180, 500, 900], 0, (n) => counts.push(n));
    const cam = new THREE.OrthographicCamera(-170, 170, 170, -170);
    cam.position.set(0, 500, 0.001);
    cam.lookAt(0, 0, 0);
    const call = (f: unknown) => (f as (...a: unknown[]) => void)(null, null, null, cam);
    call(mesh.onBeforeShadow);
    call(mesh.onAfterShadow);
    expect(counts).toEqual([3, 5]); // alcance = √(170² + 170²) ≈ 240 m
  });
  it('countWithin e ringDistance', () => {
    expect([0, 1, 1.5, 9].map((x) => countWithin([1, 1, 2, 3], x))).toEqual([0, 2, 2, 4]);
    expect(ringDistance([[-5, 3], [5, 3], [5, 9], [-5, 9]])).toBeCloseTo(3); // o ponto mais próximo está no meio da aresta
  });
});

describe('blocos de cadeiras e torcida', () => {
  const n = 720;
  const seats: VisualSeats = {
    count: n,
    positions: Float32Array.from({ length: n * 3 }, (_, i) => { const a = (Math.floor(i / 3) / n) * 2 * Math.PI; return i % 3 === 0 ? 100 * Math.sin(a) : i % 3 === 1 ? 10 : 100 * Math.cos(a); }),
    yaw: new Float32Array(n), levelIndex: Uint8Array.from({ length: n }, (_, i) => i % 2), row: new Uint16Array(n), t: new Float32Array(n), sectorIndex: new Uint16Array(n),
  };
  const meshes = (g: THREE.Object3D) => { const out: THREE.InstancedMesh[] = []; g.traverseVisible((o) => { if (o instanceof THREE.InstancedMesh) out.push(o); }); return out; };
  const size = (m: THREE.Mesh) => ((m.geometry as THREE.BufferGeometry).index?.count ?? m.geometry.getAttribute('position').count) / 3;
  const total = (g: THREE.Object3D) => meshes(g).reduce((s, m) => s + m.count, 0);

  it('todo ponto cai num bloco válido', () => {
    for (let i = 0; i < 360; i++) {
      const a = (i * Math.PI) / 180, c = chunkOf(Math.sin(a), Math.cos(a));
      expect(Number.isInteger(c) && c >= 0 && c < CHUNKS).toBe(true);
    }
    expect(chunkOf(-1e-12, 100)).toBeLessThan(CHUNKS);
  });
  it('nenhuma cadeira se perde e ocultar um nível esconde só ele', () => {
    const layer = new SeatLayer(seats, 2, 1);
    expect(total(layer.group)).toBe(n);
    layer.setLevelVisible(0, false);
    expect(total(layer.group)).toBe(n / 2);
  });
  it('só os blocos perto da câmera usam a malha detalhada', () => {
    const layer = new SeatLayer(seats, 2, 1);
    const tris = () => meshes(layer.group).map(size);
    layer.updateDetail([0, 10, 100 + 1]);
    expect(new Set(tris()).size).toBe(2);
    const near = Math.max(...tris());
    layer.updateDetail([0, 10, 100 + 3 * FAR_DETAIL_M + 200]);
    expect(tris().every((t) => t < near)).toBe(true);
  });
  it('a torcida mantém todo mundo e o detalhe de quem está ao lado do observador', () => {
    const crowd = new CrowdLayer(seats);
    crowd.update(1, false, 1e6, new Set());
    expect(total(crowd.group)).toBe(2 * n); // corpo e cabeça
    crowd.update(1, false, 1e6, new Set(), { x: 0, y: 10, z: 100, r: 0.5 });
    expect(total(crowd.group)).toBe(2 * (n - 1)); // menos quem ocupa o lugar do observador
    crowd.updateDetail([0, 10, 1000]);
    const biggest = Math.max(...meshes(crowd.group).map(size));
    crowd.update(1, false, 1e6, new Set());
    crowd.updateDetail([0, 10, 1000]);
    expect(biggest).toBeGreaterThan(Math.max(...meshes(crowd.group).map(size)));
  });
});

describe('mapa de sombras', () => {
  const pixelM = (d: number, h: number, fov: number) => (2 * d * Math.tan((fov * Math.PI) / 360)) / h;
  it('um ponto do mapa nunca passa de um pixel, salvo no limite da qualidade', async () => {
    await fc.assert(fc.property(fc.double({ min: 1, max: 900, noNaN: true }), fc.integer({ min: 300, max: 2200 }), fc.constantFrom(2048, 4096), (d, h, max) => {
      const size = shadowMapSize(max, d, h, 50);
      expect(size).toBeLessThanOrEqual(max);
      if (size < max) expect((2 * SHADOW_HALF_M) / size).toBeLessThanOrEqual(pixelM(d, h, 50) + 1e-9);
    }));
  });
  it('na alta, perto usa o mapa cheio e a vista padrão em 1080p usa o menor; a média não muda', () => {
    expect(shadowMapSize(4096, 90, 1080, 50)).toBe(4096);
    expect(shadowMapSize(4096, 360, 1080, 50)).toBe(2048);
    expect([10, 90, 360].map((d) => shadowMapSize(2048, d, 1080, 50))).toEqual([2048, 2048, 2048]);
  });
  it('não troca de um lado para o outro perto do limite', () => {
    let size = 0, changes = 0;
    const edge = (2 * SHADOW_HALF_M) / 2048 / pixelM(1, 1080, 50);
    for (let i = 0; i < 50; i++) {
      const next = shadowMapSize(4096, edge * (i % 2 ? 1.02 : 0.98), 1080, 50, size);
      if (i && next !== size) changes++;
      size = next;
    }
    expect(changes).toBeLessThanOrEqual(1);
  });
  it('16 bits de profundidade, com comparação e filtro', () => {
    const t = createShadowMap(64).depthTexture!;
    expect([t.type, t.compareFunction, t.magFilter]).toEqual([THREE.UnsignedShortType, THREE.LessEqualCompare, THREE.LinearFilter]);
  });
});

it('os atalhos de shader ainda encaixam nesta versão do three.js', () => {
  expect(patchShaders()).toEqual([]);
  const once = THREE.ShaderChunk.shadowmap_pars_fragment;
  expect(patchShaders()).toEqual([]);
  expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(once); // repetir não aplica duas vezes
});
