import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContextStreets, ContextSurface, mergeContext, buildBowlModel, distanceToCurve, evalCurve, tAtPolarAngle, validateVenuePack } from '../src/index.ts';
import { clone, loadPack, loadRaw } from './helpers.ts';

const errors = (x: unknown) => validateVenuePack(x).issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('elementos complementares (features)', () => {
  const pack = loadPack('morumbi');
  it('anel de LED: um só, no intermediário, na mureta frontal e com altura marcada como estimada', () => {
    const rs = pack.features.filter((f) => f.kind === 'led-ribbon');
    expect(rs).toHaveLength(1);
    const r = rs[0]!;
    if (r.kind !== 'led-ribbon') return;
    expect(r.levelId).toBe('intermediario');
    expect(Math.abs(r.angularRangeDeg[1] - r.angularRangeDeg[0])).toBe(360);
    const lv = pack.layouts[0]!.levels.find((l) => l.id === 'intermediario')!.profile;
    expect(r.topHeightM).toBeLessThanOrEqual(lv.startHeightM + lv.frontWallM);
    expect(r.offsetM).toBeLessThan(lv.startOffsetM);
    expect(r.existenceEvidence.confidence).toBe('DOCUMENTED');
    expect(r.geometryEvidence.confidence).toBe('ESTIMATED');
  });
  it('placas de beira de campo: fora do campo, dentro da pista, sem tapar bancos, geometria estimada', () => {
    const ab = pack.features.filter((f) => f.kind === 'ad-boards');
    expect(ab).toHaveLength(1);
    const a = ab[0]!;
    if (a.kind !== 'ad-boards') return;
    expect(a.existenceEvidence.confidence).toBe('DOCUMENTED');
    expect(a.geometryEvidence.confidence).toBe('ESTIMATED');
    expect(a.heightM).toBeLessThanOrEqual(1.2);
    const hw = pack.field.widthM / 2, hl = pack.field.lengthM / 2;
    const benches = pack.features.filter((f) => f.kind === 'bench');
    for (const [p, q] of a.segmentsXZ) {
      for (let s = 0; s <= 1; s += 0.1) {
        const x = p[0] + (q[0] - p[0]) * s, z = p[1] + (q[1] - p[1]) * s;
        expect(Math.abs(x) > hw + 2 || Math.abs(z) > hl + 2).toBe(true); // fora do campo
        expect(Math.hypot(x, z)).toBeLessThan(80); // perto do gramado, longe das arquibancadas
        for (const b of benches) {
          if (b.kind !== 'bench') continue;
          // nenhum trecho passa na frente de um banco (mesma faixa de z, entre o banco e o campo)
          const inFront = Math.abs(z - b.centerXZ[1]) < b.lengthM / 2 && Math.sign(x) === Math.sign(b.centerXZ[0]) && Math.abs(x) < Math.abs(b.centerXZ[0]);
          expect(inFront).toBe(false);
        }
      }
    }
  });
  it('treliças de refletores medidas no LiDAR: centradas nas laterais, ~100 m, topo 49–53 m', () => {
    const rigs = pack.features.filter((f) => f.kind === 'light-rig');
    expect(rigs).toHaveLength(2);
    for (const r of rigs) {
      if (r.kind !== 'light-rig') continue;
      const zs = r.pathXZ.map((q) => q[1]);
      expect(Math.abs((Math.min(...zs) + Math.max(...zs)) / 2)).toBeLessThan(10); // não em diagonal
      let len = 0;
      for (let i = 1; i < r.pathXZ.length; i++) len += Math.hypot(r.pathXZ[i]![0] - r.pathXZ[i - 1]![0], r.pathXZ[i]![1] - r.pathXZ[i - 1]![1]);
      expect(len).toBeGreaterThan(90);
      expect(len).toBeLessThan(110);
      expect(r.heightM).toBeGreaterThan(49);
      expect(r.heightM).toBeLessThan(53);
      expect(r.geometryEvidence.confidence).toBe('RECONSTRUCTED');
    }
  });
  it('telões usam a dimensão documentada e não participam da oclusão', () => {
    const boards = pack.features.filter((f) => f.kind === 'video-board');
    expect(boards).toHaveLength(2);
    for (const b of boards) {
      if (b.kind !== 'video-board') continue;
      expect([b.widthM, b.heightM]).toEqual([20.16, 7.68]);
      expect(b.occludes).toBe(false);
      expect(b.existenceEvidence.confidence).toBe('DOCUMENTED');
      expect(b.geometryEvidence.confidence).toBe('RECONSTRUCTED'); // centro medido no LiDAR; altura estimada
      expect(Math.abs(b.centerXZ[0])).toBeGreaterThan(100);
    }
  });
  it('telões ficam nos lados leste (+X) e oeste (−X), como a fonte descreve', () => {
    const xs = pack.features.filter((f) => f.kind === 'video-board').map((f) => (f.kind === 'video-board' ? f.centerXZ[0] : 0)).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(-80);
    expect(xs[1]).toBeGreaterThan(80);
  });
  it('marca do clube: nenhum pack do repositório traz arte (ADR-030); arte exige decisão registrada', () => {
    for (const id of ['morumbi', 'synthetic-oval']) {
      const p = clone(loadRaw(id)) as any;
      for (const f of p.features ?? []) if ('artwork' in f) expect(f.artwork, `${id}/${f.id}`).toBe('none');
    }
    const q = clone(loadRaw('morumbi')) as any;
    const em = q.features.find((f: any) => f.kind === 'emblem');
    em.artwork = 'owner-authorized-fan-rendition';
    expect(errors(q).some((m) => m.includes('decisão registrada'))).toBe(true);
    em.artworkDecision = 'ADR-XXX';
    expect(errors(q)).toEqual([]);
    em.artwork = 'official-file';
    expect(validateVenuePack(q).pack).toBeNull();
  });
  it('pintura de piso (LiDAR) não invade a área de jogo nem a pista', () => {
    const hl = pack.field.lengthM / 2, hw = pack.field.widthM / 2;
    const paints = pack.features.filter((f) => f.kind === 'ground-paint');
    expect(paints.length).toBeGreaterThan(20);
    // raio das bordas da pista por ângulo (tabela de 0,5°)
    const table = (c: typeof pack.bowl.inner) => Array.from({ length: 720 }, (_, i) => Math.hypot(...(evalCurve(c, tAtPolarAngle(c, (i / 720) * 2 * Math.PI)) as [number, number])));
    const tIn = table(pack.bowl.track!.inner), tOut = table(pack.bowl.track!.outer);
    const radiusAt = (t: number[], a: number) => t[Math.round((((a / (2 * Math.PI)) % 1 + 1) % 1) * 720) % 720]!;
    for (const f of paints) {
      if (f.kind !== 'ground-paint') continue;
      for (const [x, z] of f.polygonXZ) {
        // nenhum vértice dentro do campo de jogo (com 1 m de folga)
        expect(Math.abs(x) < hw + 1 && Math.abs(z) < hl + 1).toBe(false);
        // nenhum vértice no meio da pista (raio entre as bordas interna e externa, com 1,5 m de folga)
        const a = Math.atan2(x, z), r = Math.hypot(x, z);
        const rIn = radiusAt(tIn, a), rOut = radiusAt(tOut, a);
        if (r > rIn + 1.5 && r < rOut - 1.5) throw new Error(`${f.id}: vértice [${x}, ${z}] no meio da pista (r=${r.toFixed(1)}, pista ${rIn.toFixed(1)}–${rOut.toFixed(1)})`);
      }
    }
  }, 30_000);
  it('fosso medido: trechos escuros com ~1,6 m de profundidade junto à arquibancada', () => {
    const moat = pack.features.filter((f) => f.kind === 'ground-paint' && f.id.startsWith('fosso-'));
    expect(moat.length).toBeGreaterThan(0);
    expect(moat[0]!.description).toMatch(/1,6|1\.6/);
  });
  it('bancos ficam entre a linha lateral e a pista, do mesmo lado', () => {
    const model = buildBowlModel(pack);
    const benches = pack.features.filter((f) => f.kind === 'bench');
    // LiDAR 2020: 4 coberturas; a ficha documenta 2 × 22 + 1 × 8 assentos (a 4ª estrutura não tem assentos atribuídos)
    expect(benches.length).toBe(4);
    expect(benches.reduce((n, b) => n + (b.kind === 'bench' ? b.seats ?? 0 : 0), 0)).toBe(52);
    for (const b of benches) {
      if (b.kind !== 'bench') continue;
      expect(Math.abs(b.centerXZ[0])).toBeGreaterThan(pack.field.widthM / 2);
      expect(Math.sign(b.centerXZ[0])).toBe(-1);
      // dentro da borda interna da pista
      expect(model.insideOuter(b.centerXZ)).toBe(true);
      expect(distanceToCurve(pack.bowl.track!.inner, b.centerXZ).distance).toBeGreaterThan(b.depthM / 2);
    }
  });
  it('escudo fica na faixa de grama além da pista (LiDAR 2020), sem invadir a pista', () => {
    const e = pack.features.find((f) => f.kind === 'emblem');
    if (!e || e.kind !== 'emblem') throw new Error('sem escudo');
    const [x, z] = e.centerXZ;
    const to = pack.bowl.track!.outer;
    const edge = evalCurve(to, tAtPolarAngle(to, Math.atan2(x, z)));
    // centro além da borda externa da pista por pelo menos meia profundidade (a ponta aponta para a pista)
    expect(Math.hypot(x, z) - Math.hypot(edge[0], edge[1])).toBeGreaterThan(e.depthM / 2 - 0.5);
    expect(buildBowlModel(pack).insideOuter(e.centerXZ)).toBe(true);
  });
  it('rampas dos túneis ficam atrás do gol norte, fora do gramado, e descem para fora dele', () => {
    const ramps = pack.features.filter((f) => f.kind === 'tunnel-ramp');
    expect(ramps.length).toBe(3);
    for (const r of ramps) {
      if (r.kind !== 'tunnel-ramp') continue;
      expect(r.centerXZ[1] - r.lengthM / 2).toBeGreaterThan(pack.field.lengthM / 2);
      expect(Math.abs(r.centerXZ[0])).toBeLessThan(pack.field.widthM / 2);
      expect(r.headingDeg).toBe(0);
      expect(r.dropM).toBeGreaterThan(2);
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

describe('entorno: um arquivo por licença (ADR-031)', () => {
  const file = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'venues', 'morumbi', n), 'utf8'));
  const streets = ContextStreets.parse(file('context-osm.json'));
  const surface = ContextSurface.parse(file('context-surface.json'));
  it('arquivo do OSM: ODbL, atribuição e nenhuma edificação nem dado do LiDAR', () => {
    expect(streets.license).toBe('ODbL-1.0');
    expect(streets.attribution).toMatch(/OpenStreetMap/);
    expect(streets.areas.some((a) => a.kind === 'pool')).toBe(true);
    expect(streets.areas.some((a) => a.kind === 'club')).toBe(true);
    expect(streets.roads.some((r) => r.name === 'Avenida Giovanni Gronchi')).toBe(true);
    expect(streets.areas.filter((a) => a.kind === 'building' || a.source === 'lidar' || a.roofColor)).toEqual([]);
    expect(JSON.stringify(streets)).not.toMatch(/geosampa|SMUL|terrain/i);
  });
  it('arquivo do LiDAR: CC BY-SA 4.0, atribuição e nenhum objeto do OSM', () => {
    expect(surface.license).toBe('CC-BY-SA-4.0');
    expect(surface.attribution).toMatch(/SMUL-PMSP-PRODAM/);
    expect(surface.buildings.length).toBeGreaterThan(1400);
    expect(surface.trees.length).toBeGreaterThan(2000);
    expect(JSON.stringify(surface)).not.toMatch(/"osm"|way\/\d|relation\/\d/);
    expect(ContextSurface.safeParse({ ...surface, buildings: [{ kind: 'building', osm: 'way/1', polygonXZ: [[0, 0], [1, 0], [1, 1]] }] }).success).toBe(false);
  });
  it('junção: edificações vêm todas de uma fonte só', () => {
    const osmB = { kind: 'building' as const, osm: 'way/1', polygonXZ: [[0, 0], [1, 0], [1, 1]] as [number, number][] };
    const withOsm = { ...streets, areas: [...streets.areas, osmB] };
    const merged = mergeContext(withOsm, surface);
    expect(merged.areas.filter((a) => a.kind === 'building')).toEqual(surface.buildings);
    expect(merged.attributions).toEqual([streets.attribution, surface.attribution]);
    // sem LiDAR, as do OSM continuam
    expect(mergeContext(withOsm, null).areas.filter((a) => a.kind === 'building')).toEqual([osmB]);
    expect(() => mergeContext(streets, { ...surface, venueId: 'outro' })).toThrow(/estádios diferentes/);
  });
  it('orientação: Av. Jules Rimet a leste (+X) e piscinas do clube ao sul (−Z)', () => {
    const jr = streets.roads.filter((r) => r.name === 'Avenida Jules Rimet').flatMap((r) => r.pathXZ);
    const closest = jr.reduce((a, b) => (Math.hypot(...a) < Math.hypot(...b) ? a : b));
    expect(closest[0]).toBeGreaterThan(0);
    const pools = streets.areas.filter((a) => a.kind === 'pool').map((a) => a.polygonXZ[0]!);
    expect(pools.every((p) => p[1] < 0)).toBe(true);
  });
  it('não duplica o estádio nem o gramado principal', () => {
    const osm = new Set(streets.areas.map((a) => a.osm));
    for (const id of ['way/715674760', 'way/457901486', 'way/715674754']) expect(osm.has(id)).toBe(false);
  });
});
