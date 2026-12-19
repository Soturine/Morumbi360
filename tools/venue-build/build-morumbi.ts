/**
 * Gera venues/morumbi/venue.json a partir de:
 *   - venues/morumbi/sources/osm-extract.json (ODbL, coordenadas brutas)
 *   - venues/morumbi/curated.json (dados curados com evidência)
 * Determinístico: mesma entrada → mesma saída (sem relógio, sem aleatoriedade).
 * Uso: node tools/venue-build/build-morumbi.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  type GeoOrigin,
  type Vec2,
  distanceToCurve,
  enuToField,
  evalCurve,
  fitFourier,
  geoToEnu,
  validateVenuePack,
} from '../../packages/stadium-core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const venueDir = join(root, 'venues', 'morumbi');
const osm = JSON.parse(readFileSync(join(venueDir, 'sources', 'osm-extract.json'), 'utf8'));
const cur = JSON.parse(readFileSync(join(venueDir, 'curated.json'), 'utf8'));

const HARMONICS = 10;
const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

// 1) Origem: centróide do polígono do gramado (OSM); eixo: média das arestas longas.
const pitchLL: [number, number][] = osm.pitch.coords.slice(0, -1);
const lat0 = pitchLL.reduce((s, p) => s + p[0], 0) / pitchLL.length;
const lon0 = pitchLL.reduce((s, p) => s + p[1], 0) / pitchLL.length;
const pre: GeoOrigin = { lat: lat0, lon: lon0, fieldBearingDeg: 0 };
const pitchEnu = pitchLL.map((p) => geoToEnu(pre, p[0], p[1]));
const edges = pitchEnu.map((a, i) => {
  const b = pitchEnu[(i + 1) % pitchEnu.length]!;
  return { len: Math.hypot(b[0] - a[0], b[1] - a[1]), bearing: ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360 };
});
const longEdges = [...edges].sort((a, b) => b.len - a.len).slice(0, 2);
const shortEdges = [...edges].sort((a, b) => a.len - b.len).slice(0, 2);
// Orientar o eixo para o semicírculo norte (azimute em [270, 90)).
const axisBearings = longEdges.map((e) => (e.bearing > 90 && e.bearing < 270 ? (e.bearing + 180) % 360 : e.bearing));
const toSigned = (b: number) => (b > 180 ? b - 360 : b);
const bearing = (axisBearings.map(toSigned).reduce((s, b) => s + b, 0) / axisBearings.length + 360) % 360;
const geo: GeoOrigin = { lat: round(lat0, 7), lon: round(lon0, 7), fieldBearingDeg: round(bearing, 3) };
const measuredLength = longEdges.reduce((s, e) => s + e.len, 0) / 2;
const measuredWidth = shortEdges.reduce((s, e) => s + e.len, 0) / 2;

const toField = (coords: [number, number][]): Vec2[] => {
  const pts = coords.map((p) => enuToField(geo, geoToEnu(geo, p[0], p[1])));
  const f = pts[0]!;
  const l = pts[pts.length - 1]!;
  return f[0] === l[0] && f[1] === l[1] ? pts.slice(0, -1) : pts;
};

function fitWithStats(name: string, coords: [number, number][], evidence: unknown) {
  const pts = toField(coords);
  const curve = fitFourier(pts, HARMONICS);
  let se = 0;
  let max = 0;
  for (const p of pts) {
    const d = distanceToCurve(curve, p).distance;
    se += d * d;
    max = Math.max(max, d);
  }
  const rmse = Math.sqrt(se / pts.length);
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  console.log(
    `${name.padEnd(14)} vértices=${pts.length} extensão X=${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} m Z=${(Math.max(...zs) - Math.min(...zs)).toFixed(1)} m  ajuste RMSE=${rmse.toFixed(2)} m máx=${max.toFixed(2)} m`,
  );
  return {
    coeffs: curve.coeffs.map(([a, b]) => [round(a), round(b)] as [number, number]),
    fitRmseM: round(rmse, 3),
    fitMaxErrorM: round(max, 3),
    evidence,
  };
}

const osmEv = (what: string, extra: Record<string, unknown> = {}) => ({
  confidence: 'RECONSTRUCTED',
  sourceIds: ['osm'],
  method: `${what}: polígono OSM projetado (equiretangular local) no frame do campo e ajustado por série de Fourier com ${HARMONICS} harmônicos.`,
  uncertaintyM: 2,
  ...extra,
});

console.log(`Origem (centro do gramado OSM): lat=${geo.lat} lon=${geo.lon}; eixo +Z azimute ${geo.fieldBearingDeg}°`);
console.log(`Gramado OSM: ${measuredLength.toFixed(2)} × ${measuredWidth.toFixed(2)} m (oficial 105 × 68 m)`);

const inner = fitWithStats('anel interno', osm.buildingInner.coords, osmEv('Anel interno do edifício (relação 9943539, inner)', { note: 'Interpretado como borda interna da estrutura dos níveis superiores; o nível térreo pode avançar para dentro dele (hipótese H-PROF-1).' }));
const outer = fitWithStats('envoltória', osm.buildingOuter.coords, osmEv('Envoltória externa do edifício (relação 9943539, outer)'));
const trackInner = fitWithStats('pista interna', osm.trackInner.coords, osmEv('Pista (relação 6768396, inner)'));
const trackOuter = fitWithStats('pista externa', osm.trackOuter.coords, osmEv('Pista (relação 6768396, outer)'));

const superior = cur.levels.find((l: { id: string }) => l.id === 'superior');
const p = superior.profile;
const facadeTop = p.startHeightM + (p.rows - 1) * p.riserM + 1.2;

const gateByRef = new Map<string, { coord: [number, number]; osm: string }>(osm.gates.map((g: { ref: string; coord: [number, number]; osm: string }) => [g.ref, g]));
const gates = cur.gates.map((g: { id: string; label: string; osmRef: string | null; notes?: string }) => {
  const o = g.osmRef ? gateByRef.get(g.osmRef) : undefined;
  const servesEvidence = { confidence: 'DOCUMENTED', sourceIds: ['estadiodomorumbi-setores'], method: 'Tabela setor–portão–anel de site comunitário não oficial.' };
  if (!o) {
    return { id: g.id, label: g.label, positionEvidence: { confidence: 'UNKNOWN', sourceIds: [], method: 'Portão sem posição mapeada em fonte aberta verificada.' }, servesEvidence, ...(g.notes ? { notes: g.notes } : {}) };
  }
  const xz = enuToField(geo, geoToEnu(geo, o.coord[0], o.coord[1]));
  return {
    id: g.id,
    label: g.label,
    positionXZ: [round(xz[0], 2), round(xz[1], 2)],
    positionEvidence: { confidence: 'DOCUMENTED', sourceIds: ['osm'], method: `Elemento OSM ${o.osm} (entrance/ref).`, uncertaintyM: 5 },
    servesEvidence,
    ...(g.notes ? { notes: g.notes } : {}),
  };
});

const d = cur.sectorEvidenceDefaults;
const sectors = cur.sectors.map((s: Record<string, unknown>) => ({
  ...s,
  geometryEvidence: s.angularRangeDeg ? d.geometry : d.geometryUnknown,
  namingEvidence: d.naming,
}));

const pack = {
  schemaVersion: '1.0.0',
  packVersion: cur.packVersion,
  id: cur.id,
  kind: cur.kind,
  name: cur.name,
  officialName: cur.officialName,
  disclaimer: cur.disclaimer,
  attribution: cur.attribution,
  geo: {
    ...geo,
    timezone: cur.timezone,
    evidence: { confidence: 'RECONSTRUCTED', sourceIds: ['osm'], method: 'Centróide e eixo longitudinal do polígono do gramado (OSM way 457901486).', uncertaintyM: 1.5 },
  },
  field: {
    ...cur.field,
    measured: {
      lengthM: round(measuredLength, 2),
      widthM: round(measuredWidth, 2),
      evidence: { confidence: 'RECONSTRUCTED', sourceIds: ['osm'], method: 'Comprimento médio das arestas do polígono do gramado OSM.', uncertaintyM: 1.5 },
    },
  },
  bowl: {
    inner,
    outer,
    track: { inner: trackInner, outer: trackOuter },
    facadeHeightM: { value: round(facadeTop, 2), evidence: cur.facadeHeight.evidence },
  },
  layouts: [
    {
      id: 'futebol-2024',
      name: 'Futebol — nomenclatura a partir de 2024',
      eventType: 'football',
      validFrom: '2024-01-01',
      validTo: null,
      levels: cur.levels,
      sectors,
    },
  ],
  defaultLayoutId: 'futebol-2024',
  gates,
  pois: cur.pois,
  facts: cur.facts,
  officialLinks: cur.officialLinks,
  sources: cur.sources,
};

const { pack: valid, issues } = validateVenuePack(pack);
for (const i of issues) console.log(`[${i.level}] ${i.path}: ${i.message}`);
if (!valid) {
  console.error('Venue pack inválido; nada foi escrito.');
  process.exit(1);
}
// Checagem de consistência: perfis dentro da envoltória externa nos eixos.
for (const t of [0, 0.25, 0.5, 0.75]) {
  const a = evalCurve({ coeffs: inner.coeffs }, t);
  const b = evalCurve({ coeffs: outer.coeffs }, t);
  console.log(`profundidade em planta (borda interna → envoltória) em t=${t}: ${Math.hypot(b[0] - a[0], b[1] - a[1]).toFixed(1)} m`);
}
writeFileSync(join(venueDir, 'venue.json'), JSON.stringify(pack, null, 1) + '\n');
console.log('OK venues/morumbi/venue.json');
