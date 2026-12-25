import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  arcContains, buildBowlModel, buildTierMesh, fieldAngleDeg, generateVisualSeats, makePosition, NO_SECTOR,
  parseVirtualPositionId, resolvePosition, rowGeom, sectorReferencePositions, virtualPositionId, type Vec2,
} from '../src/index.ts';
import { loadPack } from './helpers.ts';

const morumbi = buildBowlModel(loadPack('morumbi'));
const synthetic = buildBowlModel(loadPack('synthetic-oval'));

describe.each([['morumbi', morumbi], ['synthetic-oval', synthetic]])('modelo do bowl: %s', (_, model) => {
  it('fileiras sobem e se afastam monotonicamente', () => {
    for (const l of model.levels) {
      for (let r = 2; r <= l.profile.rows; r++) {
        const a = rowGeom(l, r - 1), b = rowGeom(l, r);
        expect(b.offsetM).toBeGreaterThan(a.offsetM);
        expect(b.floorM).toBeGreaterThanOrEqual(a.floorM);
      }
    }
  });
  it('ID de posição virtual: ida e volta estável', async () => {
    const l = model.levels[0]!;
    await fc.assert(fc.property(fc.integer({ min: 1, max: l.profile.rows }), fc.double({ min: 0, max: 0.99999, noNaN: true }), (row, t) => {
      const p = makePosition(model, l.id, row, t);
      const parsed = parseVirtualPositionId(p.id)!;
      const again = makePosition(model, parsed.levelId, parsed.row, parsed.t);
      return again.id === p.id && Math.abs(again.floor[0] - p.floor[0]) < 1e-9;
    }));
  });
  it('IDs malformados ou fora do perfil não resolvem', () => {
    expect(resolvePosition(model, 'x')).toBeNull();
    expect(resolvePosition(model, `v.${model.levels[0]!.id}.f999.t10`)).toBeNull();
    expect(resolvePosition(model, 'v.inexistente.f1.t10')).toBeNull();
    expect(parseVirtualPositionId('v.a.f1.t100000')).toBeNull();
  });
  it('posições de referência ficam dentro do setor e da envoltória', () => {
    for (const s of model.sectors) {
      for (const p of sectorReferencePositions(model, s)) {
        expect(p.sectorId).toBe(s.id);
        expect(arcContains(s.angularRangeDeg!, p.angleDeg)).toBe(true);
        expect(model.insideOuter([p.floor[0], p.floor[2]])).toBe(true);
        // fora do gramado
        expect(Math.abs(p.floor[0]) > model.pack.field.widthM / 2 || Math.abs(p.floor[2]) > model.pack.field.lengthM / 2).toBe(true);
      }
    }
  });
  it('instâncias visuais: setor coerente com ângulo e determinismo', () => {
    const a = generateVisualSeats(model);
    const b = generateVisualSeats(model);
    expect(a.count).toBe(b.count);
    expect(Buffer.from(a.positions.buffer).equals(Buffer.from(b.positions.buffer))).toBe(true);
    for (let i = 0; i < a.count; i += 97) {
      const level = model.levels[a.levelIndex[i]!]!;
      const ang = fieldAngleDeg([a.positions[i * 3]!, a.positions[i * 3 + 2]!]);
      const s = model.sectorAt(level.id, a.row[i]!, ang);
      expect(a.sectorIndex[i]).toBe(s ? model.sectors.indexOf(s) : NO_SECTOR);
    }
  }, 30_000);
  it('malha de degraus é finita e indexada corretamente', () => {
    const m = buildTierMesh(model, 64);
    expect(m.indices.length % 3).toBe(0);
    expect(m.triTags.length).toBe(m.indices.length / 3);
    const nv = m.positions.length / 3;
    for (const i of m.indices) expect(i).toBeLessThan(nv);
    for (const v of m.positions) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('Morumbi: semântica cardinal', () => {
  it('setores Leste estão em +X e Norte em +Z (frame do campo)', () => {
    const leste = morumbi.sectorById('arq-leste')!;
    const norte = morumbi.sectorById('arq-norte')!;
    const pl = sectorReferencePositions(morumbi, leste);
    const pn = sectorReferencePositions(morumbi, norte);
    expect(pl.every((p) => p.floor[0] > 0)).toBe(true);
    expect(pn.every((p) => p.floor[2] > 0)).toBe(true);
  });
  it('portões OSM 4, 5 e 6 ficam no lado leste (+X), coerente com a tabela setor–portão', () => {
    for (const id of ['portao-4', 'portao-5', 'portao-6']) {
      const g = morumbi.pack.gates.find((x) => x.id === id)!;
      expect(g.positionXZ![0]).toBeGreaterThan(80);
    }
    expect(morumbi.pack.gates.find((x) => x.id === 'portao-17')!.positionXZ![0]).toBeLessThan(-80);
  });
  it('setores sem geometria não geram posições', () => {
    expect(sectorReferencePositions(morumbi, morumbi.sectorById('pcd')!)).toEqual([]);
  });
  it('ID virtual depende só de nível/fileira/t (não de setor ou índice de GPU)', () => {
    expect(virtualPositionId('superior', 3, 0.25)).toBe('v.superior.f3.t25000');
  });
});

import { levelPlanPolygon, representativePosition, sectorPlanPolygon, pointInPolygon } from '../src/index.ts';

describe('polígonos em planta e posição representativa', () => {
  it.each([['morumbi', morumbi], ['synthetic-oval', synthetic]])('%s: representativa pertence ao setor e cai dentro do polígono do setor', (_, model) => {
    for (const s of model.sectors) {
      const poly = sectorPlanPolygon(model, s);
      const rep = representativePosition(model, s);
      if (!s.angularRangeDeg) {
        expect(poly).toBeNull();
        expect(rep).toBeNull();
        continue;
      }
      expect(rep!.sectorId).toBe(s.id);
      expect(pointInPolygon([rep!.floor[0], rep!.floor[2]], poly!)).toBe(true);
    }
  });
  it('anel do nível fica dentro da envoltória', () => {
    for (const l of morumbi.levels) for (const p of levelPlanPolygon(morumbi, l.id, 90)) expect(morumbi.insideOuter(p)).toBe(true);
  });
});

describe('insideOuter: o atalho por células dá o mesmo resultado da conta completa', () => {
  for (const id of ['morumbi', 'synthetic-oval']) it(id, async () => {
    const model = buildBowlModel(loadPack(id));
    const poly = model.outerPolygon;
    const full = (p: Vec2, margin: number) => pointInPolygon(p, poly) && (margin <= 0 || Math.min(...poly.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))) >= margin);
    // folgas até 1 m usam o atalho; 2,5 m obriga a conta completa. O primeiro caso concentra pontos na faixa do contorno
    await fc.assert(fc.property(fc.integer({ min: 0, max: 719 }), fc.double({ min: -12, max: 12, noNaN: true }), fc.constantFrom(0, 0.3, 0.5, 1, 2.5), (k, d, m) => {
      const q = poly[k]!, l = Math.hypot(q[0], q[1]);
      const p: Vec2 = [q[0] + (q[0] / l) * d, q[1] + (q[1] / l) * d];
      expect(model.insideOuter(p, m)).toBe(full(p, m));
    }), { numRuns: 1500 });
    await fc.assert(fc.property(fc.double({ min: -220, max: 220, noNaN: true }), fc.double({ min: -220, max: 220, noNaN: true }), (x, z) => {
      expect(model.insideOuter([x, z], 0.5)).toBe(full([x, z], 0.5));
    }), { numRuns: 500 });
  });
});
