import { DEG, type Vec2, type Vec3 } from '../math.ts';

/**
 * Referenciais:
 *  - WGS84 (lat, lon em graus).
 *  - ENU local tangente: [leste, norte] em metros a partir da origem geográfica.
 *  - Frame de campo (domínio e render): origem no centro do gramado, Y para cima,
 *    +Z apontando para o gol cujo azimute é `fieldBearingDeg` (meta "norte" do layout),
 *    +X = direção do azimute fieldBearingDeg + 90° (lateral "leste" do layout).
 *    Sistema destro (X × Y = Z). Coincide com o frame do Three.js (Y up, destro).
 */
export interface GeoOrigin {
  readonly lat: number;
  readonly lon: number;
  /** Azimute verdadeiro (graus, horário a partir do norte) do eixo +Z do campo. */
  readonly fieldBearingDeg: number;
}

// WGS84. ENU exato pelo plano tangente ao elipsoide via coordenadas geocêntricas (ECEF), altura 0.
// Antes: equirretangular com o semieixo maior como raio único, o que esticava 0,5% no eixo norte-sul na
// latitude do Morumbi (300 m → 301,5 m; auditoria GAP-02). Validado contra geodésicas de Karney (pyproj)
// em test/frames.test.ts: erro < 1 mm até 1 km.
const A = 6378137.0;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);

function ecef(latDeg: number, lonDeg: number): [number, number, number] {
  const la = latDeg * DEG, lo = lonDeg * DEG;
  const sl = Math.sin(la), cl = Math.cos(la);
  const n = A / Math.sqrt(1 - E2 * sl * sl);
  return [n * cl * Math.cos(lo), n * cl * Math.sin(lo), n * (1 - E2) * sl];
}

/** Raios de curvatura meridiano (M) e do primeiro vertical (N) na latitude dada, em metros. */
export function curvatureRadii(latDeg: number): { m: number; n: number } {
  const sl = Math.sin(latDeg * DEG);
  const w = 1 - E2 * sl * sl;
  return { m: (A * (1 - E2)) / (w * Math.sqrt(w)), n: A / Math.sqrt(w) };
}

export function geoToEnu(o: GeoOrigin, lat: number, lon: number): Vec2 {
  const p = ecef(lat, lon), q = ecef(o.lat, o.lon);
  const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
  const la = o.lat * DEG, lo = o.lon * DEG;
  const sla = Math.sin(la), cla = Math.cos(la), slo = Math.sin(lo), clo = Math.cos(lo);
  const east = -slo * dx + clo * dy;
  const north = -sla * clo * dx - sla * slo * dy + cla * dz;
  return [east, north];
}

/** Inversa de geoToEnu (ponto na superfície do elipsoide): Newton com a jacobiana local; converge a < 0,1 mm. */
export function enuToGeo(o: GeoOrigin, en: Vec2): { lat: number; lon: number } {
  let lat = o.lat, lon = o.lon;
  for (let it = 0; it < 6; it++) {
    const [e, n] = geoToEnu(o, lat, lon);
    const de = en[0] - e, dn = en[1] - n;
    const { m, n: nRad } = curvatureRadii(lat);
    lat += dn / m / DEG;
    lon += de / (nRad * Math.cos(lat * DEG)) / DEG;
    if (Math.abs(de) < 1e-5 && Math.abs(dn) < 1e-5) break;
  }
  return { lat, lon };
}

/** ENU [leste, norte] → plano do campo [x, z]. */
export function enuToField(o: GeoOrigin, en: Vec2): Vec2 {
  const b = o.fieldBearingDeg * DEG;
  const zAxis: Vec2 = [Math.sin(b), Math.cos(b)];
  const xAxis: Vec2 = [Math.cos(b), -Math.sin(b)]; // azimute b + 90°
  return [en[0] * xAxis[0] + en[1] * xAxis[1], en[0] * zAxis[0] + en[1] * zAxis[1]];
}

/** Plano do campo [x, z] → ENU [leste, norte]. Inversa exata de enuToField. */
export function fieldToEnu(o: GeoOrigin, xz: Vec2): Vec2 {
  const b = o.fieldBearingDeg * DEG;
  const east = xz[0] * Math.cos(b) + xz[1] * Math.sin(b);
  const north = -xz[0] * Math.sin(b) + xz[1] * Math.cos(b);
  return [east, north];
}

/** Vetor de direção ENU-Up [leste, norte, cima] → frame de campo [x, y, z]. */
export function enuUpToField(o: GeoOrigin, v: Vec3): Vec3 {
  const [x, z] = enuToField(o, [v[0], v[1]]);
  return [x, v[2], z];
}

/** Azimute verdadeiro (graus) de uma direção no plano do campo. */
export function fieldDirectionBearingDeg(o: GeoOrigin, dx: number, dz: number): number {
  const [e, n] = fieldToEnu(o, [dx, dz]);
  return ((Math.atan2(e, n) / DEG) % 360 + 360) % 360;
}
