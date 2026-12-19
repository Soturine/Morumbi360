/**
 * Gera venues/morumbi/context.json (entorno em frame do campo) a partir do extrato OSM salvo.
 * Determinístico. Uso: node tools/venue-build/build-context.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VenueContext, CONTEXT_SCHEMA_VERSION, enuToField, geoToEnu, type ContextArea, type ContextRoad, type Vec2 } from '../../packages/stadium-core/src/index.ts';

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

const ctx = VenueContext.parse({
  schemaVersion: CONTEXT_SCHEMA_VERSION,
  venueId: pack.id,
  attribution: `${raw.attribution} (ODbL)`,
  osmBaseTimestamp: raw.osmBaseTimestamp,
  radiusM: 520,
  evidence: { confidence: 'DOCUMENTED', sourceIds: ['osm'], method: 'Extrato OSM (Overpass) convertido para o frame do campo; alturas de prédios estimadas (6 m) quando ausentes.', uncertaintyM: 3 },
  roads, areas, labels,
});
writeFileSync(join(dir, 'context.json'), JSON.stringify(ctx) + '\n');
console.log(`OK venues/morumbi/context.json  ruas=${roads.length} áreas=${areas.length} rótulos=${labels.length}`);
