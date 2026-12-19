import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VenueContext, buildBowlModel, distanceToCurve, validateVenuePack } from '../src/index.ts';
import { clone, loadPack, loadRaw } from './helpers.ts';

const errors = (x: unknown) => validateVenuePack(x).issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('elementos complementares (features)', () => {
  const pack = loadPack('morumbi');
  it('telões usam a dimensão documentada e não participam da oclusão', () => {
    const boards = pack.features.filter((f) => f.kind === 'video-board');
    expect(boards).toHaveLength(2);
    for (const b of boards) {
      if (b.kind !== 'video-board') continue;
      expect([b.widthM, b.heightM]).toEqual([20.16, 7.68]);
      expect(b.occludes).toBe(false);
      expect(b.existenceEvidence.confidence).toBe('DOCUMENTED');
      expect(b.geometryEvidence.confidence).toBe('ESTIMATED');
    }
  });
  it('telões ficam nos lados leste (+X) e oeste (−X), como a fonte descreve', () => {
    const xs = pack.features.filter((f) => f.kind === 'video-board').map((f) => (f.kind === 'video-board' ? f.centerXZ[0] : 0)).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(-80);
    expect(xs[1]).toBeGreaterThan(80);
  });
  it('escudo e letreiro: arte só com decisão registrada (ADR)', () => {
    const e = pack.features.find((f) => f.kind === 'emblem');
    expect(e && e.kind === 'emblem' && e.artworkDecision).toBe('ADR-021');
    const p = clone(loadRaw('morumbi')) as any;
    delete p.features.find((f: any) => f.kind === 'emblem').artworkDecision;
    expect(errors(p).some((m) => m.includes('decisão registrada'))).toBe(true);
    const q = clone(loadRaw('morumbi')) as any;
    const em = q.features.find((f: any) => f.kind === 'emblem');
    em.artwork = 'none';
    delete em.artworkDecision;
    expect(errors(q)).toEqual([]);
    const r = clone(loadRaw('morumbi')) as any;
    r.features.find((f: any) => f.kind === 'emblem').artwork = 'official-file';
    expect(validateVenuePack(r).pack).toBeNull();
  });
  it('pintura atrás dos gols não invade a área de jogo', () => {
    for (const f of pack.features) {
      if (f.kind !== 'ground-paint') continue;
      for (const [, z] of f.polygonXZ) expect(Math.abs(z)).toBeGreaterThan(pack.field.lengthM / 2 + 1);
    }
  });
  it('bancos ficam entre a linha lateral e a pista, do mesmo lado', () => {
    const model = buildBowlModel(pack);
    const benches = pack.features.filter((f) => f.kind === 'bench');
    expect(benches.length).toBe(3);
    for (const b of benches) {
      if (b.kind !== 'bench') continue;
      expect(Math.abs(b.centerXZ[0])).toBeGreaterThan(pack.field.widthM / 2);
      expect(Math.sign(b.centerXZ[0])).toBe(-1);
      // dentro da borda interna da pista
      expect(model.insideOuter(b.centerXZ)).toBe(true);
      expect(distanceToCurve(pack.bowl.track!.inner, b.centerXZ).distance).toBeGreaterThan(b.depthM / 2);
    }
  });
  it('faixa de camarotes rejeita nível inexistente e faixa de altura invertida', () => {
    const p = clone(loadRaw('morumbi')) as any;
    const h = p.features.find((f: any) => f.kind === 'hospitality-band');
    h.levelId = 'nao-existe';
    expect(errors(p).some((m) => m.includes('nível desconhecido'))).toBe(true);
    const q = clone(loadRaw('morumbi')) as any;
    const h2 = q.features.find((f: any) => f.kind === 'hospitality-band');
    h2.topHeightM = h2.bottomHeightM - 1;
    expect(errors(q).some((m) => m.includes('topHeightM'))).toBe(true);
  });
  it('fonte de elemento precisa existir', () => {
    const p = clone(loadRaw('morumbi')) as any;
    p.features[0].geometryEvidence.sourceIds = ['nao-existe'];
    expect(errors(p).some((m) => m.includes('fonte inexistente'))).toBe(true);
  });
  it('pack sem features continua válido (campo opcional)', () => {
    const p = clone(loadRaw('morumbi')) as any;
    delete p.features;
    expect(errors(p)).toEqual([]);
  });
});

describe('entorno (contexto OSM)', () => {
  const raw = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'venues', 'morumbi', 'context.json'), 'utf8'));
  it('valida no contrato e traz atribuição ODbL', () => {
    const ctx = VenueContext.parse(raw);
    expect(ctx.attribution).toMatch(/OpenStreetMap/);
    expect(ctx.areas.some((a) => a.kind === 'pool')).toBe(true);
    expect(ctx.areas.some((a) => a.kind === 'club')).toBe(true);
    expect(ctx.roads.some((r) => r.name === 'Avenida Giovanni Gronchi')).toBe(true);
  });
  it('orientação: Av. Jules Rimet a leste (+X) e piscinas do clube ao sul (−Z)', () => {
    const ctx = VenueContext.parse(raw);
    const jr = ctx.roads.filter((r) => r.name === 'Avenida Jules Rimet').flatMap((r) => r.pathXZ);
    const closest = jr.reduce((a, b) => (Math.hypot(...a) < Math.hypot(...b) ? a : b));
    expect(closest[0]).toBeGreaterThan(0);
    const pools = ctx.areas.filter((a) => a.kind === 'pool').map((a) => a.polygonXZ[0]!);
    expect(pools.every((p) => p[1] < 0)).toBe(true);
  });
  it('não duplica o estádio nem o gramado principal', () => {
    const ctx = VenueContext.parse(raw);
    const osm = new Set(ctx.areas.map((a) => a.osm));
    for (const id of ['way/715674760', 'way/457901486', 'way/715674754']) expect(osm.has(id)).toBe(false);
  });
});
