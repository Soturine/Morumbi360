import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  buildArcTable, curvature, enuToField, enuToGeo, evalCurve, fieldDirectionBearingDeg, fieldToEnu, fitFourier,
  geoToEnu, offsetPoint, resamplePolygon, signedArea, tAtArc, type Vec2,
} from '../src/index.ts';
import { loadPack } from './helpers.ts';

const O = { lat: -23.6, lon: -46.72, fieldBearingDeg: 352.84 };

describe('referenciais', () => {
  it('geo ↔ ENU ida e volta (erro < 1 mm em 500 m)', async () => {
    await fc.assert(fc.property(fc.double({ min: -500, max: 500, noNaN: true }), fc.double({ min: -500, max: 500, noNaN: true }), (e, n) => {
      const g = enuToGeo(O, [e, n]);
      const back = geoToEnu(O, g.lat, g.lon);
      return Math.abs(back[0] - e) < 1e-3 && Math.abs(back[1] - n) < 1e-3;
    }));
  });
  it('ENU ↔ campo é rotação inversível que preserva distância', async () => {
    await fc.assert(fc.property(fc.double({ min: -300, max: 300, noNaN: true }), fc.double({ min: -300, max: 300, noNaN: true }), (e, n) => {
      const f = enuToField(O, [e, n]);
      const b = fieldToEnu(O, f);
      return Math.abs(b[0] - e) < 1e-9 && Math.abs(b[1] - n) < 1e-9 && Math.abs(Math.hypot(...f) - Math.hypot(e, n)) < 1e-9;
    }));
  });
  it('+Z aponta para o azimute do layout e +X para azimute + 90°', () => {
    expect(fieldDirectionBearingDeg(O, 0, 1)).toBeCloseTo(352.84, 9);
    expect(fieldDirectionBearingDeg(O, 1, 0)).toBeCloseTo((352.84 + 90) % 360, 9);
  });
  it('0,01° de latitude no Morumbi = 1107,52 m (geodésica WGS84 de Karney/pyproj); o valor antigo 1113 m era o erro do GAP-02', () => {
    const [, n] = geoToEnu(O, O.lat + 0.01, O.lon);
    // ENU (corda no plano tangente) e geodésica diferem < 1 mm a 1,1 km
    expect(n).toBeCloseTo(1107.524, 2);
  });
});

const circle = (r: number, n = 360): Vec2[] => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as Vec2);

describe('curvas de Fourier', () => {
  it('ajuste de círculo: raio, área, comprimento e orientação', () => {
    const c = fitFourier(circle(50), 4);
    for (const t of [0, 0.1, 0.37, 0.8]) expect(Math.hypot(...evalCurve(c, t))).toBeCloseTo(50, 1);
    expect(signedArea(c)).toBeCloseTo(Math.PI * 2500, -1);
    expect(buildArcTable(c).length).toBeCloseTo(2 * Math.PI * 50, 0);
    // início no semi-eixo +Z do campo (x≈0, z>0)
    const p0 = evalCurve(c, 0);
    expect(Math.abs(p0[0])).toBeLessThan(0.5);
    expect(p0[1]).toBeGreaterThan(49);
  });
  it('polígono horário é reorientado para anti-horário (área positiva)', () => {
    const cw = circle(30).reverse();
    expect(signedArea(fitFourier(cw, 3))).toBeGreaterThan(0);
  });
  it('deslocamento normal de círculo gera raio r + d', () => {
    const c = fitFourier(circle(40), 4);
    for (const t of [0.05, 0.5, 0.9]) expect(Math.hypot(...offsetPoint(c, t, 7))).toBeCloseTo(47, 1);
  });
  it('reamostragem por comprimento de arco é equidistante em polígono irregular', () => {
    const poly: Vec2[] = [[0, 0], [100, 0], [100, 10], [0, 10]];
    const r = resamplePolygon(poly, 44);
    const d = r.map((p, i) => Math.hypot(p[0] - r[(i + 1) % r.length]![0], p[1] - r[(i + 1) % r.length]![1]));
    for (const x of d) expect(x).toBeCloseTo(5, 6);
  });
  it('tAtArc é monótona e cobre o comprimento', () => {
    const c = fitFourier(circle(20), 3);
    const tab = buildArcTable(c);
    let prev = -1;
    for (let i = 0; i < 50; i++) {
      const t = tAtArc(tab, (i / 50) * tab.length);
      expect(t).toBeGreaterThan(prev);
      prev = t;
    }
  });
  it('curvas de referência do Morumbi: concavidades locais têm raio maior que o maior deslocamento (offset sem auto-interseção)', () => {
    const pack = loadPack('morumbi');
    const levels = pack.layouts[0]!.levels;
    const maxOffset = (ref: string) => Math.max(...levels.filter((l) => l.profile.reference === ref).map((l) => l.profile.startOffsetM + l.profile.rows * l.profile.treadM));
    const cases = [
      { c: pack.bowl.inner, off: maxOffset('bowl-inner') },
      { c: pack.bowl.track!.outer, off: maxOffset('track-outer') },
    ];
    for (const { c, off } of cases) {
      for (let i = 0; i < 800; i++) {
        const k = curvature({ coeffs: c.coeffs }, i / 800);
        if (k < 0) expect(1 / -k).toBeGreaterThan(off);
      }
    }
  });
  it('ajuste OSM do bowl tem RMSE < 0,5 m (registrado no pack)', () => {
    const pack = loadPack('morumbi');
    expect(pack.bowl.inner.fitRmseM).toBeLessThan(0.5);
    expect(pack.bowl.outer.fitRmseM).toBeLessThan(0.5);
  });
});
