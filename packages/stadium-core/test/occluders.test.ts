import { describe, expect, it } from 'vitest';
import {
  benchRoofM, buildBowlModel, buildBvh, buildFeatureOccluders, buildOcclusionMeshes, buildTierMesh, eyeOf, FEATURE_TAG, makePosition,
  mergeTriMeshes, SEATED, sectorReferencePositions, segmentHit, segmentHitBrute, shiftProfile, visibility, type Vec3,
} from '../src/index.ts';
import { loadPack } from './helpers.ts';

const pack = loadPack('morumbi');
const model = buildBowlModel(pack);
const occ = buildOcclusionMeshes(model, 128);
const structure = buildBvh(occ.structure), matchday = buildBvh(occ.matchday), tiers = buildBvh(buildTierMesh(model, 128));
const west = pack.features.find((f) => f.id === 'banco-1');
if (west?.kind !== 'bench') throw new Error('sem banco');
const grid = { nx: 20, nz: 30 };

describe('obstáculos fora das arquibancadas (ADR-033)', () => {
  it('banco: a sombra de visão bate com a conta de semelhança de triângulos', () => {
    // olho a oeste do banco, no plano z do centro: o raio até (x, 0) é tapado se cruza a borda do banco abaixo da cobertura
    const eye: Vec3 = [-70, 2.6, west.centerXZ[1]];
    const only = buildBvh(buildFeatureOccluders(pack, model, new Set(['bench'] as const)).fixed);
    const far = west.centerXZ[0] + west.depthM / 2; // borda da cobertura do lado do campo
    const reach = far + (benchRoofM(west) * (far - eye[0])) / (eye[1] - benchRoofM(west));
    expect(reach).toBeGreaterThan(-34); // a sombra entra no campo (linha lateral em −34)
    for (const d of [0.3, 1, 2]) {
      expect(segmentHit(only, eye, [reach - d, 0, eye[2]]), `−${d}`).not.toBeNull();
      expect(segmentHit(only, eye, [reach + d, 0, eye[2]]), `+${d}`).toBeNull();
    }
  });
  it('altura do banco vem da medida; sem medida, usa o padrão', () => {
    expect(benchRoofM(west)).toBe(1.04);
    expect(benchRoofM({})).toBeGreaterThan(1.5);
  });
  it('obstáculos só tiram visão, e as placas de jogo só tiram mais', () => {
    for (const s of model.sectors) for (const p of sectorReferencePositions(model, s, 60)) {
      const eye = eyeOf(p, SEATED);
      const [a, b, c] = [tiers, structure, matchday].map((m) => visibility(pack.field, m, eye, grid).physicalVisibility) as [number, number, number];
      expect(b, p.id).toBeLessThanOrEqual(a);
      expect(c, p.id).toBeLessThanOrEqual(b);
    }
  });
  it('térreo oeste, atrás dos bancos: a perda aparece e é atribuída a eles; no superior não há perda', () => {
    const low = sectorReferencePositions(model, model.sectors.find((s) => s.levelId === 'terreo' && s.cardinal === 'O' && s.angularRangeDeg)!, 14)
      .map((p) => visibility(pack.field, structure, eyeOf(p, SEATED), grid));
    const worst = low.reduce((a, b) => (b.physicalVisibility < a.physicalVisibility ? b : a));
    expect(worst.physicalVisibility).toBeLessThan(0.9);
    expect(worst.obstructions[0]!.label).toBe('bancos de reservas');
    const up = eyeOf(makePosition(model, 'superior', 17, 0.5), SEATED);
    expect(visibility(pack.field, matchday, up, grid).physicalVisibility).toBe(visibility(pack.field, tiers, up, grid).physicalVisibility);
  });
  it('malha unida: etiquetas preservadas e BVH igual à força bruta', () => {
    expect(new Set(occ.matchday.triTags).has(FEATURE_TAG.board)).toBe(true);
    expect(new Set(occ.structure.triTags).has(FEATURE_TAG.board)).toBe(false);
    expect(occ.matchday.triTags.length).toBe(occ.matchday.indices.length / 3);
    expect(Math.max(...occ.matchday.indices)).toBeLessThan(occ.matchday.positions.length / 3);
    let hits = 0;
    for (let k = 0; k < 60; k++) {
      const a: Vec3 = [-75 + (k % 7), 1.5 + (k % 5) * 0.4, -40 + k * 1.3], b: Vec3 = [-30 + (k % 11) * 6, 0, -50 + (k * 37) % 100];
      const h = segmentHit(matchday, a, b), g = segmentHitBrute(occ.matchday, a, b);
      expect(h === null).toBe(g === null);
      if (h && g) { hits++; expect(h.u).toBeCloseTo(g.u, 5); }
    }
    expect(hits).toBeGreaterThan(10);
  });
  it('venue sem elementos: as duas malhas são a das arquibancadas', () => {
    const p = { ...pack, features: [] };
    const o = buildOcclusionMeshes(buildBowlModel(p), 32);
    expect(o.matchday).toBe(o.structure);
    expect(mergeTriMeshes(o.structure)).toEqual(o.structure);
  });
  it('incerteza: a arquibancada e o anel de LED se movem juntos pela margem do nível de quem olha; sem margem, null', () => {
    const at = (p: typeof pack, id: string) => p.layouts[0]!.levels.find((l) => l.id === id)!.profile;
    const ribbon = (p: typeof pack) => p.features.find((f) => f.kind === 'led-ribbon')!;
    for (const viewer of ['terreo', 'intermediario', 'superior']) {
      const u = at(pack, viewer).evidence.uncertaintyM!;
      const lo = shiftProfile(pack, viewer, -1)!, hi = shiftProfile(pack, viewer, 1)!;
      for (const id of ['terreo', 'intermediario', 'superior']) {
        const n = at(pack, id).startHeightM;
        expect(at(hi, id).startHeightM).toBeCloseTo(n + u, 9);
        expect(at(lo, id).startHeightM).toBeCloseTo(Math.max(0, n - u), 9);
      }
      const r0 = ribbon(pack), r1 = ribbon(lo);
      if (r0.kind !== 'led-ribbon' || r1.kind !== 'led-ribbon') throw new Error('sem anel');
      expect(r1.bottomHeightM - at(lo, r0.levelId).startHeightM).toBeCloseTo(r0.bottomHeightM - at(pack, r0.levelId).startHeightM, 9);
    }
    expect(shiftProfile(loadPack('synthetic-oval'), 'terreo', 1)).toBeNull();
    expect(shiftProfile(pack, 'inexistente', 1)).toBeNull();
  });
  it('incerteza: baixar o conjunto não põe laje nem anel na frente de quem está sentado (nada cai de 100% a 0%)', () => {
    for (const [levelId, row] of [['terreo', 6], ['intermediario', 7], ['superior', 5]] as const) {
      const p = shiftProfile(pack, levelId, -1)!;
      const model = buildBowlModel(p);
      const bvh = buildBvh(buildOcclusionMeshes(model, 128).structure);
      for (const t of [0, 0.25, 0.52]) {
        const v = visibility(pack.field, bvh, eyeOf(makePosition(model, levelId, row, t), SEATED), { nx: 12, nz: 18 });
        expect(v.physicalVisibility, `${levelId} f${row} t${t}`).toBeGreaterThan(0.3);
      }
    }
  });
});

describe('passeio e parapeito do anel superior', () => {
  it('a parede externa fica depois do passeio medido, não colada na última fileira', () => {
    const farthest = (p: typeof pack) => {
      const { positions } = buildTierMesh(buildBowlModel(p));
      let r = 0;
      for (let i = 0; i < positions.length; i += 3) r = Math.max(r, Math.hypot(positions[i]!, positions[i + 2]!));
      return r;
    };
    const { rimWalkway, ...bowl } = pack.bowl;
    expect(rimWalkway?.widthM).toBe(4);
    expect(farthest(pack) - farthest({ ...pack, bowl })).toBeCloseTo(4, 1);
  });
});
