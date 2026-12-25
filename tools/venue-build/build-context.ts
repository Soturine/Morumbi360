/**
 * Gera o entorno do Morumbi no frame do campo, um arquivo por licença (ADR-031):
 *   - venues/morumbi/context-osm.json      ruas, áreas e rótulos do OpenStreetMap (ODbL 1.0)
 *   - venues/morumbi/context-surface.json  relevo, edificações e árvores do LiDAR GeoSampa (CC BY-SA 4.0)
 * Determinístico. Uso: node tools/venue-build/build-context.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ContextStreets, ContextSurface, CONTEXT_SCHEMA_VERSION, enuToField, fieldToEnu, enuToGeo, geoToEnu, distanceToCurve, buildBowlModel, validateVenuePack, type ContextArea, type ContextRoad, type Vec2 } from '../../packages/stadium-core/src/index.ts';
import { mergeDems, sampleDem, type DemGrid } from './dem.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'venues', 'morumbi');
const raw = JSON.parse(readFileSync(join(dir, 'sources', 'osm-context.json'), 'utf8'));
const pack = JSON.parse(readFileSync(join(dir, 'venue.json'), 'utf8'));
const geo = { lat: pack.geo.lat, lon: pack.geo.lon, fieldBearingDeg: pack.geo.fieldBearingDeg };
const r1 = (v: number) => Math.round(v * 10) / 10;
const toXZ = (c: [number, number][]): [number, number][] => c.map(([la, lo]) => { const p = enuToField(geo, geoToEnu(geo, la, lo)); return [r1(p[0]), r1(p[1])]; });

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
const srtm = JSON.parse(readFileSync(join(dir, 'sources', 'terrain-dem.json'), 'utf8')) as DemGrid & { attribution: string };
// MDT LiDAR do GeoSampa (opcional; download manual + tools/venue-build/lidar/mdt_to_grid.py)
const mdtPath = join(dir, 'sources', 'terrain-mdt.json');
const mdt = existsSync(mdtPath) ? (JSON.parse(readFileSync(mdtPath, 'utf8')) as DemGrid & { attribution: string; coverage: number; stepM: number }) : null;
const model = buildBowlModel(validateVenuePack(pack).pack!);
const probe: [number, number][] = [];
for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const g = enuToGeo(geo, fieldToEnu(geo, [i * 50, j * 50])); probe.push([g.lat, g.lon]); }
const dem = mergeDems(mdt, srtm, probe);
if (mdt) console.log(`MDT GeoSampa: sobreposição ${(dem.overlap * 100).toFixed(0)}% da área; SRTM deslocado ${dem.offsetM.toFixed(2)} m`);
const elevAtXZ = (x: number, z: number) => { const g = enuToGeo(geo, fieldToEnu(geo, [x, z])); return dem.at(g.lat, g.lon); };
// nível de referência: mediana do terreno num anel de 15–45 m fora da envoltória (fora da estrutura no DSM)
const ring: number[] = [];
for (let i = 0; i < model.outerPolygon.length; i += 2) {
  const [x, z] = model.outerPolygon[i]!;
  const r = Math.hypot(x, z);
  for (const d of [15, 25, 35, 45]) ring.push(elevAtXZ((x * (r + d)) / r, (z * (r + d)) / r));
}
ring.sort((a, b) => a - b);
const ringElev = ring[Math.floor(ring.length / 2)]!;
// Com o MDT cobrindo o gramado, o nível 0 é o gramado medido (o MDT é só terreno e o gramado é chão).
const pitchSamples: number[] = [];
if (mdt) for (let x = -32; x <= 32; x += 4) for (let z = -50; z <= 50; z += 4) {
  const g = enuToGeo(geo, fieldToEnu(geo, [x, z]));
  pitchSamples.push(sampleDem(mdt, g.lat, g.lon));
}
const pitchMeasured = pitchSamples.length > 0 && pitchSamples.every((v) => Number.isFinite(v));
const pitchElev = pitchMeasured ? [...pitchSamples].sort((a, b) => a - b)[Math.floor(pitchSamples.length / 2)]! : NaN;
const refElev = pitchMeasured ? pitchElev : ringElev;
const STEP = mdt ? 4 : 8, HALF = 600, FLAT = 10, BLEND = 50;
const nGrid = Math.round((2 * HALF) / STEP) + 1;
const heightsDm: number[] = [];
const smooth = (u: number) => u * u * (3 - 2 * u);
for (let iz = 0; iz < nGrid; iz++) for (let ix = 0; ix < nGrid; ix++) {
  const x = -HALF + ix * STEP, z = -HALF + iz * STEP;
  const inside = model.insideOuter([x, z]);
  const d = inside ? 0 : distanceToCurve(model.outer, [x, z], 512).distance;
  const w = d <= FLAT ? 0 : d >= FLAT + BLEND ? 1 : smooth((d - FLAT) / BLEND);
  const raw = elevAtXZ(x, z) - refElev;
  // Com o gramado medido, o terreno real encosta na fachada onde é mais alto que o gramado (o estádio
  // é encaixado na encosta) e só desce em rampa onde é mais baixo, para a fachada não flutuar.
  const h = inside ? 0 : pitchMeasured && raw > 0 ? raw : w * raw;
  heightsDm.push(Math.round(h * 10));
}
console.log(`relevo: referência ${refElev.toFixed(2)} m (${pitchMeasured ? 'gramado medido no MDT' : 'mediana do anel externo'}); anel externo ${ringElev.toFixed(1)} m; faixa ${(Math.min(...heightsDm) / 10).toFixed(1)}…${(Math.max(...heightsDm) / 10).toFixed(1)} m`);
const terrain = {
  originXZ: [-HALF, -HALF] as Vec2, stepM: STEP, nx: nGrid, nz: nGrid, heightsDm, referenceElevationM: +refElev.toFixed(1), flattenMarginM: FLAT,
  attribution: mdt && dem.overlap > 0 ? `${mdt.attribution}; fora da cobertura: ${srtm.attribution}` : srtm.attribution,
  evidence: mdt && dem.overlap > 0
    ? { confidence: 'DOCUMENTED', sourceIds: ['geosampa-mdt-2020', 'terrain-tiles'], method: `MDT 2020 (GeoSampa, pontos de terreno, grade de ${mdt.stepM} m, lacunas sob prédios interpoladas) reamostrado a ${STEP} m onde há cobertura (${(dem.overlap * 100).toFixed(0)}% da área amostrada); fora dela, SRTM deslocado ${dem.offsetM.toFixed(2)} m (mediana da diferença). ${pitchMeasured ? `Nível 0 = gramado medido no MDT (${pitchElev.toFixed(2)} m, mediana de ${pitchSamples.length} pontos); terreno real encostado na fachada onde é mais alto e em rampa de ${BLEND} m onde é mais baixo.` : 'Nível 0 = mediana do terreno a 15–45 m da envoltória; estádio aplainado até 10 m fora da envoltória com transição de 50 m.'}`, uncertaintyM: dem.overlap > 0.95 ? 1 : 6, note: pitchMeasured ? `Gramado a ${pitchElev.toFixed(1)} m; anel a 15–45 m da fachada a ${ringElev.toFixed(1)} m (mediana). O gramado é abaulado (~0,15 m mais alto no centro) e fica ~0,3–0,4 m acima da pista nas laterais: detalhe não modelado (gramado plano em y=0). MDT 2020: obras posteriores não aparecem.` : 'O nível real do gramado em relação às ruas não foi medido; assumido igual ao entorno imediato.' }
    : { confidence: 'ESTIMATED', sourceIds: ['terrain-tiles'], method: 'DEM de ~30 m (SRTM via Terrain Tiles) reamostrado a 8 m; nível 0 = mediana do terreno a 15–45 m da envoltória; estádio aplainado até 10 m fora da envoltória com transição de 50 m.', uncertaintyM: 6, note: 'O nível real do gramado em relação às ruas não foi encontrado em fonte; assumido igual ao entorno imediato.' },
};

// ---- edificações e árvores do LiDAR (MDS 2020, tools/venue-build/lidar/mds_extract.py), quando houver ----
const surfacePath = join(dir, 'sources', 'lidar-surface.json');
const surface = existsSync(surfacePath)
  ? (JSON.parse(readFileSync(surfacePath, 'utf8')) as {
      attribution: string; method: string;
      buildings: { ring: [number, number][]; heightM: number; color: string }[];
      trees: { lat: number; lon: number; heightM: number; crownRadiusM: number; color: string }[];
    })
  : null;
const geoXZ = (lat: number, lon: number): Vec2 => { const f = enuToField(geo, geoToEnu(geo, lat, lon)); return [r1(f[0]), r1(f[1])]; };
const insidePoly = (pt: Vec2, poly: Vec2[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!, [xj, zj] = poly[j]!;
    if ((zi > pt[1]) !== (zj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
// o próprio estádio (e o que encosta nele) não entra: já é modelado
const nearStadium = (pt: Vec2) => model.insideOuter(pt) || distanceToCurve(model.outer, pt, 256).distance < 4;
const inGrid = (pt: Vec2) => Math.abs(pt[0]) < HALF && Math.abs(pt[1]) < HALF;
let buildings: ContextArea[] = [];
let trees: { atXZ: Vec2; heightM: number; crownRadiusM: number; color: string }[] | undefined;
if (surface) {
  const lidarBuildings: ContextArea[] = [];
  for (const b of surface.buildings) {
    const poly = b.ring.map(([la, lo]) => geoXZ(la, lo));
    const c = centroid(poly);
    if (!inGrid(c) || nearStadium(c)) continue;
    lidarBuildings.push({ kind: 'building', source: 'lidar', polygonXZ: poly, heightM: b.heightM, roofColor: b.color });
  }
  // Edificações vêm todas do LiDAR: nenhuma do OSM entra, nem para completar lacunas (ADR-031).
  const others = areas.filter((a) => a.kind !== 'building');
  const dropped = areas.length - others.length;
  areas.length = 0;
  areas.push(...others);
  buildings = lidarBuildings;
  trees = surface.trees
    .map((t) => ({ atXZ: geoXZ(t.lat, t.lon), heightM: t.heightM, crownRadiusM: t.crownRadiusM, color: t.color }))
    .filter((t) => t.heightM >= 2 && inGrid(t.atXZ) && !nearStadium(t.atXZ) && !lidarBuildings.some((l) => insidePoly(t.atXZ, l.polygonXZ)));
  console.log(`LiDAR: ${lidarBuildings.length} prédios (${dropped} do OSM substituídos), ${trees.length} árvores`);
}

const streets = ContextStreets.parse({
  schemaVersion: CONTEXT_SCHEMA_VERSION,
  venueId: pack.id,
  license: 'ODbL-1.0',
  attribution: `${raw.attribution} (ODbL)`,
  osmBaseTimestamp: raw.osmBaseTimestamp,
  radiusM: 520,
  evidence: { confidence: 'DOCUMENTED', sourceIds: ['osm'], method: `Extrato OSM (Overpass) convertido para o frame do campo.${surface ? '' : ' Alturas de prédios estimadas (6 m) quando ausentes.'}`, uncertaintyM: 3 },
  roads, areas, labels,
});
writeFileSync(join(dir, 'context-osm.json'), JSON.stringify(streets) + '\n');
console.log(`OK venues/morumbi/context-osm.json  ruas=${roads.length} áreas=${areas.length} rótulos=${labels.length}`);

if (surface && trees) {
  const out = ContextSurface.parse({
    schemaVersion: CONTEXT_SCHEMA_VERSION,
    venueId: pack.id,
    license: 'CC-BY-SA-4.0',
    attribution: surface.attribution,
    evidence: { confidence: 'RECONSTRUCTED', sourceIds: ['geosampa-mds-2020'], method: surface.method, uncertaintyM: 1, note: 'Situação de 2020: obras posteriores não aparecem. Prédios geminados podem sair como um bloco só, com uma altura.' },
    buildings, trees, terrain,
  });
  writeFileSync(join(dir, 'context-surface.json'), JSON.stringify(out) + '\n');
  console.log(`OK venues/morumbi/context-surface.json  prédios=${buildings.length} árvores=${trees.length}`);
}
