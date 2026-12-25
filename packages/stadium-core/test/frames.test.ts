import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { curvatureRadii, enuToGeo, geoToEnu, enuToField, fieldToEnu } from '../src/index.ts';

// Referência independente: geodésicas WGS84 de Karney (pyproj 3.8.0 / PROJ 9.8.1, Geod.fwd) a partir da origem
// do Morumbi. [azimute°, distância m, lat, lon]. Num plano tangente, o ponto fica em (d·sen az, d·cos az)
// a menos de d³/(6R²) < 1e-6 m nestas distâncias.
const O = { lat: -23.6001178, lon: -46.7201025, fieldBearingDeg: 352.841 };
const REF: [number, number, number, number][] = [
  [0, 300, -23.5974090566, -46.7201025000],
  [90, 300, -23.6001177722, -46.7171631595],
  [45, 300, -23.5982024154, -46.7180241026],
  [200, 300, -23.6026631821, -46.7211078331],
  [315, 300, -23.5982024154, -46.7221808974],
  [0, 600, -23.5947003122, -46.7201025000],
  [90, 600, -23.6001176887, -46.7142238190],
  [45, 600, -23.5962870024, -46.7159457656],
  [200, 600, -23.6052085568, -46.7221132049],
  [315, 600, -23.5962870024, -46.7242592344],
  [0, 1000, -23.5910886516, -46.7201025000],
  [90, 1000, -23.6001174909, -46.7103046984],
  [45, 1000, -23.5937330745, -46.7131747434],
  [200, 1000, -23.6086023784, -46.7234537611],
  [315, 1000, -23.5937330745, -46.7270302566],
];
const DEG = Math.PI / 180;

describe('referenciais geográficos (GAP-02)', () => {
  it('geoToEnu confere com geodésicas de Karney: erro < 1 mm até 1 km', () => {
    for (const [az, d, lat, lon] of REF) {
      const [e, n] = geoToEnu(O, lat, lon);
      expect(Math.hypot(e - d * Math.sin(az * DEG), n - d * Math.cos(az * DEG))).toBeLessThan(1e-3);
    }
  });

  it('caso da auditoria: 300 m ao norte e ao leste medem 300 m (antes 301,536 e 299,839)', () => {
    const [, n] = geoToEnu(O, REF[0]![2], REF[0]![3]);
    const [e] = geoToEnu(O, REF[1]![2], REF[1]![3]);
    expect(n).toBeCloseTo(300, 3);
    expect(e).toBeCloseTo(300, 3);
  });

  it('raios de curvatura no Morumbi (valores WGS84 conhecidos)', () => {
    const { m, n } = curvatureRadii(O.lat);
    expect(m).toBeGreaterThan(6_345_000);
    expect(m).toBeLessThan(6_346_500);
    expect(n).toBeGreaterThan(6_381_000);
    expect(n).toBeLessThan(6_382_000);
    expect(curvatureRadii(0).n).toBeCloseTo(6378137, 3);
  });

  it('enuToGeo é a inversa de geoToEnu (ida e volta < 0,1 mm em ±2 km)', async () => {
    await fc.assert(fc.property(fc.double({ min: -2000, max: 2000, noNaN: true }), fc.double({ min: -2000, max: 2000, noNaN: true }), (e, n) => {
      const g = enuToGeo(O, [e, n]);
      const [e2, n2] = geoToEnu(O, g.lat, g.lon);
      return Math.hypot(e2 - e, n2 - n) < 1e-4;
    }));
  });

  it('frame do campo: rotação preserva distâncias e é inversível', async () => {
    await fc.assert(fc.property(fc.double({ min: -1000, max: 1000, noNaN: true }), fc.double({ min: -1000, max: 1000, noNaN: true }), (x, z) => {
      const en = fieldToEnu(O, [x, z]);
      const back = enuToField(O, en);
      return Math.abs(Math.hypot(...en) - Math.hypot(x, z)) < 1e-9 && Math.hypot(back[0] - x, back[1] - z) < 1e-9;
    }));
  });

  it('em outra latitude (equador e 60°N) também confere com a esfera local de raios M/N para 100 m', () => {
    for (const lat0 of [0, 60]) {
      const o = { lat: lat0, lon: 10, fieldBearingDeg: 0 };
      const { m, n } = curvatureRadii(lat0);
      const north = geoToEnu(o, lat0 + 100 / m / DEG, 10)[1];
      const east = geoToEnu(o, lat0, 10 + 100 / (n * Math.cos(lat0 * DEG)) / DEG)[0];
      expect(north).toBeCloseTo(100, 3);
      expect(east).toBeCloseTo(100, 3);
    }
  });
});
