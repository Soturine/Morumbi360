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
  SCHEMA_VERSION,
  buildBowlModel,
  buildArcTable,
  tAtArc,
  arcAt,
  outwardNormal,
  tAtPolarAngle,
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
  schemaVersion: SCHEMA_VERSION,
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
  features: [] as unknown[],
  facts: cur.facts,
  officialLinks: cur.officialLinks,
  sources: cur.sources,
};

pack.features = buildFeatures(pack);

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

/** Converte as especificações (ângulo de campo) em elementos com coordenadas XZ, usando curvas e perfis. */
function buildFeatures(p: typeof pack): unknown[] {
  const fs = cur.featureSpecs;
  const pre = validateVenuePack({ ...p, features: [] });
  if (!pre.pack) throw new Error('pack base inválido');
  const model = buildBowlModel(pre.pack);
  const out: unknown[] = [];
  const r2 = (v: number) => round(v, 2);
  const outer = model.outer;
  const outerArc = buildArcTable(outer);
  const superior = model.levelById('superior')!.profile;
  const facadeTop = pre.pack.bowl.facadeHeightM.value;
  const onOuter = (angleDeg: number, inset: number, alongM = 0): Vec2 => {
    let t = tAtPolarAngle(outer, (angleDeg * Math.PI) / 180);
    if (alongM !== 0) {
      const s0 = arcAt(outerArc, t);
      t = tAtArc(outerArc, (((s0 + alongM) % outerArc.length) + outerArc.length) % outerArc.length);
    }
    const q = evalCurve(outer, t);
    const n = outwardNormal(outer, t);
    return [r2(q[0] - n[0] * inset), r2(q[1] - n[1] * inset)];
  };
  // Telões: na borda traseira do nível superior (topo do perfil), voltados para o campo.
  const supBackInsetM = 1.5;
  for (const v of fs.videoBoards) {
    out.push({
      kind: 'video-board', id: v.id, label: v.label,
      description: `${v.widthM} × ${v.heightM} m (dimensão documentada). Posição e altura estimadas.`,
      centerXZ: onOuter(v.angleDeg, supBackInsetM), baseHeightM: r2(facadeTop + 0.6), widthM: v.widthM, heightM: v.heightM, occludes: false,
      existenceEvidence: fs.videoBoardEvidence.existence, geometryEvidence: fs.videoBoardEvidence.geometry,
    });
  }
  const lr = fs.lightRig;
  for (const r of fs.lightRigs) {
    const path: Vec2[] = [];
    for (let i = 0; i <= 8; i++) path.push(onOuter(r.angleDeg, lr.insetM, -lr.lengthM / 2 + (lr.lengthM * i) / 8));
    out.push({
      kind: 'light-rig', id: r.id, label: r.label,
      description: `Treliça metálica de ~${lr.lengthM} m acompanhando a curva, sobre mastros duplos externos. Geometria estimada a partir de fotos.`,
      pathXZ: path, heightM: r2(facadeTop + lr.aboveFacadeM),
      mastsXZ: [onOuter(r.angleDeg, -lr.mastOutsideM, -lr.mastOffsetM), onOuter(r.angleDeg, -lr.mastOutsideM, lr.mastOffsetM)],
      existenceEvidence: fs.lightRigEvidence.existence, geometryEvidence: fs.lightRigEvidence.geometry,
    });
  }
  // Bancos: entre a linha lateral e a pista no lado indicado.
  const halfW = pre.pack.field.widthM / 2;
  for (const b of fs.benches) {
    out.push({
      kind: 'bench', id: b.id, label: b.label, description: `${b.seats} assentos, cobertura de vidro (ficha). Posição estimada.`,
      centerXZ: [r2(fs.benchSideX * (halfW + 3.5)), b.zM], lengthM: b.lengthM, depthM: 2.4, seats: b.seats,
      existenceEvidence: fs.benchEvidence.existence, geometryEvidence: fs.benchEvidence.geometry,
    });
  }
  const e = fs.emblem;
  out.push({
    kind: 'emblem', id: e.id, label: e.label,
    description: e.artwork === 'none' ? 'Placa em relevo com o escudo do clube (mostrada como volume neutro).' : 'Placa em relevo com o escudo do clube. Desenho próprio simplificado, não oficial, autorizado pelo dono do projeto para uso não comercial.',
    centerXZ: [e.xM, e.zM], widthM: e.widthM, depthM: e.depthM, rotationDeg: e.rotationDeg, artwork: e.artwork, ...(e.artworkDecision ? { artworkDecision: e.artworkDecision } : {}),
    existenceEvidence: fs.emblemEvidence.existence, geometryEvidence: fs.emblemEvidence.geometry,
  });
  const lt = fs.lettering;
  out.push({
    kind: 'facade-lettering', id: lt.id, label: lt.label, description: 'Letreiro sobre o parapeito da fachada (texto lido em fotos; posição estimada na foto aérea).',
    angleDeg: lt.angleDeg, lengthM: lt.lengthM, lines: lt.lines, artwork: lt.artwork, ...(lt.artworkDecision ? { artworkDecision: lt.artworkDecision } : {}),
    existenceEvidence: fs.letteringEvidence.existence, geometryEvidence: fs.letteringEvidence.geometry,
  });
  for (const h of fs.hospitality) {
    const lv = model.levelById(h.levelId)!.profile;
    const back = lv.startOffsetM + lv.rows * lv.treadM;
    const top = lv.startHeightM + (lv.rows - 1) * lv.riserM;
    const offsetM = back + h.offsetAfterBackM;
    let topH: number;
    if (h.topBelowUpperSlabM !== undefined) {
      // altura da face inferior da laje do superior neste deslocamento (mesma curva de referência bowl-inner)
      const rowsIn = Math.max(0, (offsetM - superior.startOffsetM) / superior.treadM);
      topH = superior.startHeightM + rowsIn * superior.riserM - 0.8 - h.topBelowUpperSlabM;
    } else topH = top + h.bottomAboveTopM + h.heightM;
    out.push({
      kind: 'hospitality-band', id: h.id, label: h.label,
      description: 'Faixa envidraçada de camarotes atrás da última fileira (simplificação contínua).',
      levelId: h.levelId, angularRangeDeg: h.angularRangeDeg, bottomHeightM: r2(top + h.bottomAboveTopM), topHeightM: r2(topH), offsetM: r2(offsetM),
      existenceEvidence: fs.hospitalityEvidence.existence, geometryEvidence: fs.hospitalityEvidence.geometry,
    });
  }
  const td = fs.trackDecorations;
  const trackIn = pre.pack.bowl.track!.inner;
  const halfL = pre.pack.field.lengthM / 2;
  const tiArc0 = buildArcTable(trackIn);
  // Áreas pintadas atrás dos gols (camadas: a última desenhada fica por cima).
  // Cada camada vai da borda interna da pista até uma curva ondulada a profundidade d(x) para dentro.
  for (const zs of td.zSign) {
    const endName = zs > 0 ? 'norte' : 'sul';
    const goalZ = zs * (halfL + 1.2);
    // trecho da borda interna da pista além da linha de fundo
    const edge: { p: Vec2; n: Vec2 }[] = [];
    for (let i = 0; i <= 400; i++) {
      const t = tAtArc(tiArc0, (i / 400) * tiArc0.length);
      const p = evalCurve(trackIn, t);
      if (p[1] * zs > Math.abs(goalZ) + 0.5) edge.push({ p, n: outwardNormal(trackIn, t) });
    }
    // ordena da esquerda para a direita em x
    edge.sort((u, v) => u.p[0] - v.p[0]);
    td.layers.forEach((L: { id: string; color: string; depthM: number; ampM: number; phase: number }, k: number) => {
      const inner: Vec2[] = edge.map(({ p, n }) => {
        const wave = L.ampM * Math.sin((2 * Math.PI * p[0]) / td.wavelengthM + L.phase);
        let d = L.depthM + wave;
        let q: Vec2 = [p[0] - n[0] * d, p[1] - n[1] * d];
        // não cruza a área de jogo (1,2 m além da linha de fundo)
        if (q[1] * zs < Math.abs(goalZ)) { d = (p[1] - goalZ) / n[1]; q = [p[0] - n[0] * d, p[1] - n[1] * d]; }
        return [r2(q[0]), r2(q[1])];
      });
      const poly: Vec2[] = [...edge.map(({ p }) => [r2(p[0]), r2(p[1])] as Vec2), ...inner.reverse()];
      out.push({
        kind: 'ground-paint', id: `ondas-${endName}-${k}`, label: `Pintura atrás do gol ${endName}`,
        description: 'Áreas pintadas em preto/branco/vermelho atrás do gol, lidas na foto aérea (forma aproximada).',
        polygonXZ: poly, color: L.color,
        existenceEvidence: fs.trackDecorationEvidence.existence, geometryEvidence: fs.trackDecorationEvidence.geometry,
      });
    });
  }
  // Faixas contínuas entre a pista e o gramado
  const tiArc = tiArc0;
  for (const b of fs.pitchSurround.bands) {
    const mid = (b.fromM + b.toM) / 2;
    const path: Vec2[] = [];
    for (let i = 0; i <= 160; i++) {
      const t = tAtArc(tiArc, (i / 160) * tiArc.length);
      const q = evalCurve(trackIn, t);
      const n = outwardNormal(trackIn, t);
      path.push([r2(q[0] - n[0] * mid), r2(q[1] - n[1] * mid)]);
    }
    out.push({
      kind: 'track-decoration', id: b.id, label: b.label, description: 'Faixa entre a pista e o gramado, lida em fotos (largura estimada).',
      pathXZ: path, widthM: r2(b.toM - b.fromM), colors: [b.color],
      existenceEvidence: fs.trackDecorationEvidence.existence, geometryEvidence: fs.trackDecorationEvidence.geometry,
    });
  }
  return out;
}
