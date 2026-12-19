/**
 * Gera venues/morumbi/context.json (entorno em frame do campo) a partir do extrato OSM salvo.
 * Determinístico. Uso: node tools/venue-build/build-context.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VenueContext, CONTEXT_SCHEMA_VERSION, enuToField, fieldToEnu, enuToGeo, geoToEnu, distanceToCurve, buildBowlModel, validateVenuePack, type ContextArea, type ContextRoad, type Vec2 } from '../../packages/stadium-core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'venues', 'morumbi');
const raw = JSON.parse(readFileSync(join(dir, 'sources', 'osm-context.json'), 'utf8'));
const pack = JSON.parse(readFileSync(join(dir, 'venue.json'), 'utf8'));
const geo = { lat: pack.geo.lat, lon: pack.geo.lon, fieldBearingDeg: pack.geo.fieldBearingDeg };
const r1 = (v: number) => Math.round(v * 10) / 10;
const toXZ = (c: [number, number][]): Vec2[] => c.map(([la, lo]) => { const p = enuToField(geo, geoToEnu(geo, la, lo)); return [r1(p[0]), r1(p[1])]; });

// Elementos que o próprio venue pack já modela (estádio, gramado principal, pista).
const SKIP = new Set(['way/715674760', 'way/715674754', 'way/715674753', 'way/457901486']);
const ROAD: Record<string, [ContextRoad['kind'], number]> = {
  primary: ['major', 16], primary_link: ['major', 8], secondary: ['major', 12], secondary_link: ['major', 7], tertiary: ['minor', 10],
  residential: ['minor', 7], living_street: ['minor', 6], unclassified: ['minor', 7], service: ['service', 4.5],
  footway: ['path', 2.5], pedestrian: ['path', 4], cycleway: ['path', 2.5], steps: ['path', 2],
};
const roads: ContextRoad[] = [];
const areas: ContextArea[] = [];
const labels: { text: string; atXZ: Vec2; kind: 'road' | 'area' }[] = [];
const namedRoadLen = new Map<string, { len: number; mid: Vec2 }>();
const closed = (c: [number, number][]) => c.length >= 4 && c[0]![0] === c.at(-1)![0] && c[0]![1] === c.at(-1)![1];
const centroid = (p: Vec2[]): Vec2 => [r1(p.reduce((s, q) => s + q[0], 0) / p.length), r1(p.reduce((s, q) => s + q[1], 0) / p.length)];

for (const e of raw.elements as { osm: string; tags: Record<string, string>; coords: [number, number][] }[]) {
  if (SKIP.has(e.osm)) continue;
  const t = e.tags;
  if (t.highway && ROAD[t.highway] && t.tunnel !== 'yes' && !(Number(t.layer) < 0)) {
    const [kind, widthM] = ROAD[t.highway]!;
    const pathXZ = toXZ(e.coords);
    roads.push({ osm: e.osm, ...(t.name ? { name: t.name } : {}), kind, widthM, pathXZ });
    if (t.name && kind !== 'path') {
      let len = 0;
      for (let i = 1; i < pathXZ.length; i++) len += Math.hypot(pathXZ[i]![0] - pathXZ[i - 1]![0], pathXZ[i]![1] - pathXZ[i - 1]![1]);
      const prev = namedRoadLen.get(t.name);
      if (!prev || len > prev.len) namedRoadLen.set(t.name, { len, mid: pathXZ[Math.floor(pathXZ.length / 2)]! });
    }
    continue;
  }
  if (!closed(e.coords)) continue;
  const poly = toXZ(e.coords.slice(0, -1));
  let kind: ContextArea['kind'] | null = null;
  if (t.leisure === 'swimming_pool') kind = 'pool';
  else if (t.leisure === 'pitch') kind = 'pitch';
  else if (t.club || t.leisure === 'sports_centre') kind = t.building ? 'building' : 'club';
  else if (t.amenity === 'parking') kind = 'parking';
  else if (t.leisure === 'park' || t.leisure === 'garden') kind = 'park';
  else if (t.natural === 'wood' || t.natural === 'scrub') kind = 'wood';
  else if (t.building) kind = 'building';
  else if (t.landuse === 'residential') kind = 'residential';
  if (!kind) continue;
  const levels = Number(t['building:levels']);
  const h = Number(t.height);
  const heightM = kind === 'building' ? (h > 0 ? h : levels > 0 ? levels * 3 : 6) : undefined;
  areas.push({ osm: e.osm, ...(t.name ? { name: t.name } : {}), kind, polygonXZ: poly, ...(heightM ? { heightM } : {}) });
  if (t.name && kind !== 'building') labels.push({ text: t.name, atXZ: centroid(poly), kind: 'area' });
}
for (const [name, v] of namedRoadLen) if (v.len > 60) labels.push({ text: name, atXZ: v.mid, kind: 'road' });
// grandes áreas primeiro (desenho por baixo)
const area = (p: Vec2[]) => Math.abs(p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]!; return s + q[0] * n[1] - n[0] * q[1]; }, 0) / 2);
areas.sort((a, b) => area(b.polygonXZ) - area(a.polygonXZ));
labels.sort((a, b) => (a.text < b.text ? -1 : 1));

// ---- relevo: DEM bruto (lat/lon) → grade no frame do campo, relativa ao nível do estádio ----
const dem = JSON.parse(readFileSync(join(dir, 'sources', 'terrain-dem.json'), 'utf8')) as { lats: number[]; lons: number[]; elevM: number[][]; attribution: string };
const model = buildBowlModel(validateVenuePack(pack).pack!);
const frac = (arr: number[], v: number) => {
  // eixos monotônicos (lats decrescem); interpolação linear do índice
  const asc = arr[1]! > arr[0]!;
  let lo = 0, hi = arr.length - 1;
  if (asc ? v <= arr[0]! : v >= arr[0]!) return 0;
  if (asc ? v >= arr[hi]! : v <= arr[hi]!) return hi;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (asc ? arr[m]! <= v : arr[m]! >= v) lo = m; else hi = m; }
  return lo + (v - arr[lo]!) / (arr[lo + 1]! - arr[lo]!);
};
const demAt = (lat: number, lon: number) => {
  const fy = frac(dem.lats, lat), fx = frac(dem.lons, lon);
  const iy = Math.min(dem.lats.length - 2, Math.floor(fy)), ix = Math.min(dem.lons.length - 2, Math.floor(fx));
  const ay = fy - iy, ax = fx - ix, e = dem.elevM;
  return (e[iy]![ix]! * (1 - ax) + e[iy]![ix + 1]! * ax) * (1 - ay) + (e[iy + 1]![ix]! * (1 - ax) + e[iy + 1]![ix + 1]! * ax) * ay;
};
const elevAtXZ = (x: number, z: number) => { const g = enuToGeo(geo, fieldToEnu(geo, [x, z])); return demAt(g.lat, g.lon); };
// nível de referência: mediana do terreno num anel de 15–45 m fora da envoltória (fora da estrutura no DSM)
const ring: number[] = [];
for (let i = 0; i < model.outerPolygon.length; i += 2) {
  const [x, z] = model.outerPolygon[i]!;
  const r = Math.hypot(x, z);
  for (const d of [15, 25, 35, 45]) ring.push(elevAtXZ((x * (r + d)) / r, (z * (r + d)) / r));
}
ring.sort((a, b) => a - b);
const refElev = ring[Math.floor(ring.length / 2)]!;
const STEP = 8, HALF = 600, FLAT = 10, BLEND = 50;
const nGrid = Math.round((2 * HALF) / STEP) + 1;
const heightsDm: number[] = [];
const smooth = (u: number) => u * u * (3 - 2 * u);
for (let iz = 0; iz < nGrid; iz++) for (let ix = 0; ix < nGrid; ix++) {
  const x = -HALF + ix * STEP, z = -HALF + iz * STEP;
  const inside = model.insideOuter([x, z]);
  const d = inside ? 0 : distanceToCurve(model.outer, [x, z], 512).distance;
  const w = d <= FLAT ? 0 : d >= FLAT + BLEND ? 1 : smooth((d - FLAT) / BLEND);
  heightsDm.push(Math.round(w * (elevAtXZ(x, z) - refElev) * 10));
}
console.log(`relevo: referência ${refElev.toFixed(1)} m; faixa ${(Math.min(...heightsDm) / 10).toFixed(1)}…${(Math.max(...heightsDm) / 10).toFixed(1)} m`);
const terrain = {
  originXZ: [-HALF, -HALF] as Vec2, stepM: STEP, nx: nGrid, nz: nGrid, heightsDm, referenceElevationM: +refElev.toFixed(1), flattenMarginM: FLAT,
  attribution: dem.attribution,
  evidence: { confidence: 'ESTIMATED', sourceIds: ['terrain-tiles'], method: 'DEM de ~30 m (SRTM via Terrain Tiles) reamostrado a 8 m; nível 0 = mediana do terreno a 15–45 m da envoltória; estádio aplainado até 10 m fora da envoltória com transição de 50 m.', uncertaintyM: 6, note: 'O nível real do gramado em relação às ruas não foi encontrado em fonte; assumido igual ao entorno imediato.' },
};

const ctx = VenueContext.parse({
  schemaVersion: CONTEXT_SCHEMA_VERSION,
  venueId: pack.id,
  attribution: `${raw.attribution} (ODbL)`,
  osmBaseTimestamp: raw.osmBaseTimestamp,
  radiusM: 520,
  evidence: { confidence: 'DOCUMENTED', sourceIds: ['osm'], method: 'Extrato OSM (Overpass) convertido para o frame do campo; alturas de prédios estimadas (6 m) quando ausentes.', uncertaintyM: 3 },
  roads, areas, labels, terrain,
});
writeFileSync(join(dir, 'context.json'), JSON.stringify(ctx) + '\n');
console.log(`OK venues/morumbi/context.json  ruas=${roads.length} áreas=${areas.length} rótulos=${labels.length}`);
