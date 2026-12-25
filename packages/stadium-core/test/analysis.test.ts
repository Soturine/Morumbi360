import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  buildBowlModel, buildBvh, buildTierMesh, cValue, distanceMetrics, fieldSamples, hFovFromV, headsInFront,
  lerpPose, lookAtPose, makePosition, projectToNdc, rowCValue, SEATED, seatPose, segmentHit, segmentHitBrute,
  STANDING, type TriMesh, vFovFromH, visibility, type Vec3,
} from '../src/index.ts';
import { loadPack } from './helpers.ts';

/** Malha com uma parede vertical retangular (x fixo), para oráculos analíticos. */
function wall(x: number, y0: number, y1: number, z0: number, z1: number): TriMesh {
  return {
    positions: new Float32Array([x, y0, z0, x, y0, z1, x, y1, z1, x, y1, z0]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    triTags: new Uint8Array([2, 2]),
  };
}
const F = { lengthM: 100, widthM: 60 };

describe('C-value', () => {
  it('exemplo documentado: D=10, T=0,8, N=0,2, R=2 → ≈0,037 m', () => {
    expect(cValue(10, 0.8, 0.2, 2)).toBeCloseTo(0.0370, 4);
  });
  it('confere com oráculo geométrico independente (interseção da linha de visão)', async () => {
    await fc.assert(fc.property(
      fc.double({ min: 5, max: 150, noNaN: true }), fc.double({ min: 0.5, max: 1.2, noNaN: true }),
      fc.double({ min: 0, max: 0.8, noNaN: true }), fc.double({ min: 0.5, max: 40, noNaN: true }),
      (D, T, N, R) => {
        // Olho de trás em (D+T, R+N); alvo em (0,0). Altura da linha de visão em x=D: (R+N)·D/(D+T).
        const lineAtFront = ((R + N) * D) / (D + T);
        return Math.abs(cValue(D, T, N, R) - (lineAtFront - R)) < 1e-9;
      }));
  });
  it('parâmetros inválidos lançam erro explícito', () => {
    expect(() => cValue(0, 0.8, 0.2, 2)).toThrow(RangeError);
    expect(() => cValue(10, -1, 0.2, 2)).toThrow(RangeError);
    expect(() => cValue(10, 0.8, Number.NaN, 2)).toThrow(RangeError);
  });
  it('primeira fileira não tem C-value (limitada pelo parapeito)', () => {
    const m = buildBowlModel(loadPack('morumbi'));
    expect(rowCValue(m, 'superior', 1, 0.25, SEATED)).toBeNull();
    expect(rowCValue(m, 'superior', 5, 0.25, SEATED)).not.toBeNull();
  });
});

describe('BVH', () => {
  const model = buildBowlModel(loadPack('synthetic-oval'));
  const mesh = buildTierMesh(model, 48);
  const bvh = buildBvh(mesh);
  it('equivale à força bruta em segmentos aleatórios (property-based)', async () => {
    await fc.assert(fc.property(
      fc.tuple(fc.double({ min: -90, max: 90, noNaN: true }), fc.double({ min: 0, max: 25, noNaN: true }), fc.double({ min: -110, max: 110, noNaN: true })),
      fc.tuple(fc.double({ min: -90, max: 90, noNaN: true }), fc.double({ min: 0, max: 25, noNaN: true }), fc.double({ min: -110, max: 110, noNaN: true })),
      (a, b) => {
        const h1 = segmentHit(bvh, a as Vec3, b as Vec3);
        const h2 = segmentHitBrute(mesh, a as Vec3, b as Vec3);
        if (!h1 || !h2) return h1 === h2;
        return Math.abs(h1.u - h2.u) < 1e-6;
      }), { numRuns: 300 });
  });
  it('segmento degenerado ou com NaN não reporta colisão', () => {
    expect(segmentHit(bvh, [0, 1, 0], [0, 1, 0])).toBeNull();
    expect(segmentHit(bvh, [0, 1, 0], [Number.NaN, 1, 0])).toBeNull();
  });
});

describe('visibilidade (oráculos analíticos)', () => {
  const eye: Vec3 = [-50, 10, 0];
  it('campo aberto: 100% visível', () => {
    const bvh = buildBvh(wall(500, 0, 1, 0, 1));
    expect(visibility(F, bvh, eye, { nx: 20, nz: 20 }).physicalVisibility).toBe(1);
  });
  it('parede cobrindo exatamente metade do campo (z>0) bloqueia 50% da área', () => {
    // parede alta em x=-40 cobrindo z∈[0, 500]: bloqueia raios para pontos com z>0 (olho em z=0)
    const bvh = buildBvh(wall(-40, -5, 100, 1e-3, 500));
    const r = visibility(F, bvh, eye, { nx: 20, nz: 20 });
    expect(r.physicalVisibility).toBeCloseTo(0.5, 10);
    expect(r.obstructions[0]!.label).toBe('parapeito frontal');
  });
  it('objeto atrás do alvo não obstrui', () => {
    const bvh = buildBvh(wall(40, -5, 100, -500, 500)); // atrás do campo (x=40 > largura/2=30)
    expect(visibility(F, bvh, eye, { nx: 20, nz: 20 }).physicalVisibility).toBe(1);
  });
  it('dentro do enquadramento: olhar para fora do campo dá 0%, olhar para o centro >0%', () => {
    const bvh = buildBvh(wall(500, 0, 1, 0, 1));
    const away = lookAtPose(eye, [-200, 10, 0], 50);
    const toward = lookAtPose(eye, [0, 0, 0], 50);
    expect(visibility(F, bvh, eye, { nx: 20, nz: 20, pose: away, aspect: 1.5 }).inFrameVisibility).toBe(0);
    const v = visibility(F, bvh, eye, { nx: 20, nz: 20, pose: toward, aspect: 1.5 }).inFrameVisibility!;
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThanOrEqual(1);
  });
  it('pesos de área somam a área do gramado', () => {
    const s = fieldSamples(F, 7, 11);
    expect(s.reduce((a, x) => a + x.w, 0)).toBeCloseTo(6000, 6);
    expect(() => fieldSamples(F, 0, 3)).toThrow();
  });
  it('Morumbi: visibilidade física alta no centro da Arquibancada Leste e convergência pequena', () => {
    const m = buildBowlModel(loadPack('morumbi'));
    const bvh = buildBvh(buildTierMesh(m, 256));
    const pos = makePosition(m, 'superior', 15, 0.75);
    const eyeM: Vec3 = [pos.floor[0], pos.floor[1] + 1.2, pos.floor[2]];
    const r = visibility(m.pack.field, bvh, eyeM, { withConvergence: true });
    expect(r.physicalVisibility).toBeGreaterThan(0.95);
    expect(r.convergenceDelta!).toBeLessThan(0.02);
  });
  it('torcida em pé à frente reduz a visibilidade de quem está sentado (cenário simulado)', () => {
    const m = buildBowlModel(loadPack('morumbi'));
    const bvh = buildBvh(buildTierMesh(m, 128));
    const pos = makePosition(m, 'terreo', 6, 0.75);
    const eyeM: Vec3 = [pos.floor[0], pos.floor[1] + SEATED.eyeHeightM, pos.floor[2]];
    const base = visibility(m.pack.field, bvh, eyeM, { nx: 20, nz: 30 }).physicalVisibility;
    const crowd = visibility(m.pack.field, bvh, eyeM, { nx: 20, nz: 30, dynamicSpheres: headsInFront(m, pos, STANDING) }).physicalVisibility;
    expect(crowd).toBeLessThan(base);
  });
});

describe('distâncias e ângulos', () => {
  it('observador sobre a lateral: distância horizontal ao gramado zero', () => {
    const d = distanceMetrics(F, [30, 5, 0]);
    expect(d.toNearestFieldHorizontalM).toBe(0);
    expect(d.toNearestFieldM).toBeCloseTo(5, 9);
    expect(d.toNearGoalM).toBeCloseTo(d.toFarGoalM, 9); // simétrico
    expect(d.bearingDeg).toBeCloseTo(90, 9);
  });
  it('atrás do gol: gols alinhados (ângulo subentendido ~0)', () => {
    const d = distanceMetrics(F, [0, 10, 80]);
    expect(d.goalsSubtendedDeg).toBeCloseTo(0, 9);
    expect(d.toNearGoalM).toBeCloseTo(Math.hypot(30, 10), 9);
    expect(d.bearingDeg).toBeCloseTo(0, 9);
  });
});

describe('câmera', () => {
  it('alvo projeta no centro; acima → y>0; direita do observador → x>0', () => {
    const pose = lookAtPose([0, 10, -50], [0, 10, 0], 60);
    expect(projectToNdc(pose, 1.5, [0, 10, 0])).toEqual([expect.closeTo(0, 9), expect.closeTo(0, 9)]);
    expect(projectToNdc(pose, 1.5, [0, 15, 0])![1]).toBeGreaterThan(0);
    // olhando para +Z com Y para cima, a direita do observador é -X
    expect(projectToNdc(pose, 1.5, [-5, 10, 0])![0]).toBeGreaterThan(0);
    expect(projectToNdc(pose, 1.5, [0, 10, -100])).toBeNull();
  });
  it('conversão FOV vertical ↔ horizontal é inversível', async () => {
    await fc.assert(fc.property(fc.double({ min: 30, max: 90, noNaN: true }), fc.double({ min: 0.4, max: 3, noNaN: true }), (v, a) =>
      Math.abs(vFovFromH(hFovFromV(v, a), a) - v) < 1e-9));
  });
  it('interpolação respeita extremos e caminho angular mais curto', () => {
    const a = { eye: [0, 0, 0] as Vec3, yaw: 3.0, pitch: 0, vFovDeg: 60 };
    const b = { eye: [10, 0, 0] as Vec3, yaw: -3.0, pitch: 0.2, vFovDeg: 50 };
    expect(lerpPose(a, b, 0)).toEqual(a);
    const end = lerpPose(a, b, 1);
    expect(Math.cos(end.yaw)).toBeCloseTo(Math.cos(b.yaw), 9);
    const mid = lerpPose(a, b, 0.5);
    expect(Math.abs(mid.yaw)).toBeGreaterThan(3); // passa por ±π, não por 0
  });
  it('pose do assento mira o centro e altura do olho muda com a postura (ID não muda)', () => {
    const m = buildBowlModel(loadPack('morumbi'));
    const pos = makePosition(m, 'intermediario', 3, 0.3);
    const s = seatPose(pos, SEATED), e = seatPose(pos, STANDING);
    expect(e.eye[1] - s.eye[1]).toBeCloseTo(0.4, 9);
    expect(projectToNdc(s, 1.6, [0, 0, 0])![0]).toBeCloseTo(0, 6);
  });
});
