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

const R_EARTH = 6378137.0; // WGS84 semi-eixo maior; aproximação equiretangular local (erro < 1 cm em 300 m)

export function geoToEnu(o: GeoOrigin, lat: number, lon: number): Vec2 {
  const east = (lon - o.lon) * DEG * R_EARTH * Math.cos(o.lat * DEG);
  const north = (lat - o.lat) * DEG * R_EARTH;
  return [east, north];
}

export function enuToGeo(o: GeoOrigin, en: Vec2): { lat: number; lon: number } {
  return {
    lat: o.lat + en[1] / R_EARTH / DEG,
    lon: o.lon + en[0] / (R_EARTH * Math.cos(o.lat * DEG)) / DEG,
  };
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
