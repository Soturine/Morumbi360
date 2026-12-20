/**
 * Gera venues/morumbi/venue.json a partir de:
 *   - venues/morumbi/sources/osm-extract.json (ODbL, coordenadas brutas)
 *   - venues/morumbi/curated.json (dados curados com evidência)
 * Determinístico: mesma entrada → mesma saída (sem relógio, sem aleatoriedade).
 * Uso: node tools/venue-build/build-morumbi.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
  method: `${what}: polígono OSM projetado (ENU elipsoidal WGS84, ADR-023) no frame do campo e ajustado por série de Fourier com ${HARMONICS} harmônicos.`,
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
// medido quando houver (LiDAR); senão derivado do topo do perfil superior + parapeito
const facadeTop = cur.facadeHeight.valueM ?? p.startHeightM + (p.rows - 1) * p.riserM + 1.2;

const gateByRef = new Map<string, { coord: [number, number]; osm: string }>(osm.gates.map((g: { ref: string; coord: [number, number]; osm: string }) => [g.ref, g]));
const pointToField = (lat: number, lon: number): Vec2 => { const q = enuToField(geo, geoToEnu(geo, lat, lon)); return [round(q[0], 2), round(q[1], 2)]; };
// Trecho de uma rua do OSM em frente ao terreno: pontos a até 60 m da envoltória, ordenados pelo ângulo em volta do campo.
const osmContextPath = join(venueDir, 'sources', 'osm-context.json');
const osmContext = existsSync(osmContextPath) ? JSON.parse(readFileSync(osmContextPath, 'utf8')) : { elements: [] };
const FRONTAGE_MAX_M = 60;
function frontage(roadName: string): Vec2[] | undefined {
  const pts: Vec2[] = [];
  for (const e of osmContext.elements as { tags?: { name?: string; highway?: string }; coords?: [number, number][] }[]) {
    if (e.tags?.name !== roadName || !e.tags.highway || !e.coords) continue;
    for (const [lat, lon] of e.coords) {
      const q = pointToField(lat, lon);
      if (distanceToCurve(outer, q, 512).distance <= FRONTAGE_MAX_M) pts.push(q);
    }
  }
  if (pts.length < 2) return undefined;
  const uniq = [...new Map(pts.map((q) => [`${q[0]},${q[1]}`, q])).values()];
  return uniq.sort((a, b) => Math.atan2(a[0], a[1]) - Math.atan2(b[0], b[1]));
}
type CuratedGate = { id: string; label: string; osmRef: string | null; notes?: string; street?: string; frontageRoad?: string; subGates?: string[]; servesUnknown?: boolean };
const gates = cur.gates.map((g: CuratedGate) => {
  const o = g.osmRef ? gateByRef.get(g.osmRef) : undefined;
  const servesEvidence = g.servesUnknown
    ? { confidence: 'UNKNOWN', sourceIds: [], method: 'Portão ausente das tabelas setor–portão consultadas.' }
    : { confidence: 'DOCUMENTED', sourceIds: ['estadiodomorumbi-setores'], method: 'Tabela setor–portão–anel de site comunitário não oficial.' };
  const streetEvidence = g.street ? { confidence: 'DOCUMENTED', sourceIds: ['lance-portoes-2024'], method: 'Logradouro do portão citado pela fonte; não é posição.' } : undefined;
  const line = !o && g.frontageRoad ? frontage(g.frontageRoad) : undefined;
  const extra = {
    ...(g.street ? { street: g.street, streetEvidence } : {}),
    ...(line ? { frontageXZ: line } : {}),
    ...(g.subGates ? { subGates: g.subGates } : {}),
    ...(g.notes ? { notes: g.notes } : {}),
  };
  if (!o) {
    return { id: g.id, label: g.label, positionEvidence: { confidence: 'UNKNOWN', sourceIds: [], method: line ? `Posição exata desconhecida; fica em algum ponto da frente do terreno na ${g.frontageRoad}.` : 'Portão sem posição mapeada em fonte aberta verificada.' }, servesEvidence, ...extra };
  }
  return {
    id: g.id,
    label: g.label,
    positionXZ: pointToField(o.coord[0], o.coord[1]),
    positionEvidence: { confidence: 'DOCUMENTED', sourceIds: ['osm'], method: `Elemento OSM ${o.osm} (entrance/ref).`, uncertaintyM: 5 },
    servesEvidence,
    ...extra,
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
      description: v.measuredCenterXZ ? `${v.widthM} × ${v.heightM} m (dimensão documentada). Centro medido no LiDAR 2020; altura estimada.` : `${v.widthM} × ${v.heightM} m (dimensão documentada). Posição e altura estimadas.`,
      centerXZ: (v.measuredCenterXZ as Vec2 | undefined) ?? onOuter(v.angleDeg, supBackInsetM), baseHeightM: r2(facadeTop + 0.6), widthM: v.widthM, heightM: v.heightM, occludes: false,
      existenceEvidence: fs.videoBoardEvidence.existence, geometryEvidence: fs.videoBoardEvidence.geometry,
    });
  }
  const lr = fs.lightRig;
  for (const r of fs.lightRigs) {
    const ms = r.measured as { pathXZ: Vec2[]; topM: number; topRangeM: [number, number]; mastsXZ: Vec2[] } | undefined;
    const path: Vec2[] = [];
    if (ms) path.push(...ms.pathXZ);
    else for (let i = 0; i <= 8; i++) path.push(onOuter(r.angleDeg, lr.insetM, -lr.lengthM / 2 + (lr.lengthM * i) / 8));
    const lenM = path.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - path[i]![0], q[1] - path[i]![1]), 0);
    out.push({
      kind: 'light-rig', id: r.id, label: r.label,
      description: ms
        ? `Treliça metálica de ~${Math.round(lenM)} m acompanhando a curva, topo a ${ms.topRangeM[0]}–${ms.topRangeM[1]} m (medido no LiDAR 2020). Apoios estimados.`
        : `Treliça metálica de ~${lr.lengthM} m acompanhando a curva, sobre mastros duplos externos. Geometria estimada a partir de fotos.`,
      pathXZ: path, heightM: r2(ms ? ms.topM : facadeTop + lr.aboveFacadeM),
      mastsXZ: ms ? ms.mastsXZ : [onOuter(r.angleDeg, -lr.mastOutsideM, -lr.mastOffsetM), onOuter(r.angleDeg, -lr.mastOutsideM, lr.mastOffsetM)],
      existenceEvidence: fs.lightRigEvidence.existence, geometryEvidence: fs.lightRigEvidence.geometry,
    });
  }
  if (fs.rimPoles) {
    const rp = fs.rimPoles;
    out.push({
      kind: 'pole-set', id: rp.id, label: rp.label,
      description: `${rp.positionsXZ.length} postes de ~${rp.topHeightM} m na borda da fachada, medidos no LiDAR 2020. Função não confirmada.`,
      positionsXZ: rp.positionsXZ, topHeightM: rp.topHeightM, radiusM: rp.radiusM,
      existenceEvidence: fs.rimPolesEvidence.existence, geometryEvidence: fs.rimPolesEvidence.geometry,
    });
  }
  // Bancos: posição medida (xM) quando houver; senão entre a linha lateral e a pista no lado indicado.
  const halfW = pre.pack.field.widthM / 2;
  for (const b of fs.benches) {
    out.push({
      kind: 'bench', id: b.id, label: b.label,
      description: b.description ?? `${b.seats} assentos, cobertura de vidro (ficha). Posição medida no LiDAR de 2020.`,
      centerXZ: [r2(b.xM ?? fs.benchSideX * (halfW + 3.5)), b.zM], lengthM: b.lengthM, depthM: b.depthM ?? 2.4, ...(b.seats ? { seats: b.seats } : {}),
      existenceEvidence: fs.benchEvidence.existence, geometryEvidence: fs.benchEvidence.geometry,
    });
  }
  // Rampas dos túneis (medidas no LiDAR): todas com o mesmo trecho em z.
  if (fs.tunnelRamps) {
    const g = fs.tunnelRampGeometry;
    for (const t of fs.tunnelRamps) {
      out.push({
        kind: 'tunnel-ramp', id: t.id, label: t.label,
        description: `Rampa aberta de ~${t.widthM} m de largura que desce ~${g.dropM} m do nível do gramado até a entrada coberta do túnel, atrás do gol norte.`,
        centerXZ: [t.xM, r2((g.zStartM + g.zEndM) / 2)], widthM: t.widthM, lengthM: r2(g.zEndM - g.zStartM), dropM: g.dropM, headingDeg: g.headingDeg,
        existenceEvidence: fs.tunnelEvidence.existence, geometryEvidence: fs.tunnelEvidence.geometry,
      });
    }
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
  // Anel de LED: na face da mureta frontal do nível, logo abaixo do topo dela.
  if (fs.ledRibbon) {
    const lr = fs.ledRibbon;
    const lv = model.levelById(lr.levelId)!.profile;
    const top = lv.startHeightM + lv.frontWallM - lr.belowParapetTopM;
    out.push({
      kind: 'led-ribbon', id: lr.id, label: lr.label,
      description: 'Anel de LED em volta do estádio (2023). Posição no nível documentada; altura estimada; conteúdo ilustrativo, sem anúncios.',
      levelId: lr.levelId, angularRangeDeg: lr.angularRangeDeg, bottomHeightM: r2(top - lr.heightM), topHeightM: r2(top), offsetM: r2(lv.startOffsetM - lr.frontGapM),
      existenceEvidence: fs.ledRibbonEvidence.existence, geometryEvidence: fs.ledRibbonEvidence.geometry,
    });
  }
  // Placas de publicidade à beira do campo: móveis (dia de jogo); posição e altura estimadas.
  if (fs.adBoards) {
    const ab = fs.adBoards;
    const total = (ab.segmentsXZ as [Vec2, Vec2][]).reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    out.push({
      kind: 'ad-boards', id: ab.id, label: ab.label,
      description: `Placas de LED de dia de jogo em volta do gramado (~${Math.round(total)} m). Existência documentada; posição e altura estimadas; conteúdo ilustrativo, sem anunciantes.`,
      segmentsXZ: ab.segmentsXZ, heightM: ab.heightM, baseHeightM: ab.baseHeightM,
      existenceEvidence: fs.adBoardsEvidence.existence, geometryEvidence: fs.adBoardsEvidence.geometry,
    });
  }
  // Tribunas: ocupam o fundo do nível (últimos `depthM` metros), cobertas, sob a laje do superior.
  for (const tb of fs.tribunes) {
    const lv = model.levelById(tb.levelId)!.profile;
    const back = lv.startOffsetM + lv.rows * lv.treadM;
    const front = back - tb.depthM;
    const rowAtFront = Math.max(0, (front - lv.startOffsetM) / lv.treadM);
    const bottom = lv.startHeightM + rowAtFront * lv.riserM;
    const rowsIn = Math.max(0, (back - superior.startOffsetM) / superior.treadM);
    const top = superior.startHeightM + rowsIn * superior.riserM - 0.8 - 0.3;
    out.push({
      kind: 'tribune', id: tb.id, label: tb.label, purpose: tb.purpose,
      description: tb.purpose === 'press' ? 'Tribuna de imprensa (documentada no lado leste do intermediário). Posição ao longo da lateral e tamanho estimados.' : 'Tribunas não comercializáveis do setor vermelho (alvará), com cobertura vermelha vista na foto aérea. Tamanho estimado.',
      levelId: tb.levelId, angleDeg: tb.angleDeg, lengthM: tb.lengthM, depthM: tb.depthM, offsetM: r2(back - tb.depthM / 2),
      bottomHeightM: r2(bottom), topHeightM: r2(Math.max(bottom + 2.5, Math.min(top, bottom + tb.heightM))), roofColor: tb.roofColor, ...(tb.places ? { places: tb.places } : {}),
      existenceEvidence: tb.existence, geometryEvidence: tb.geometry,
    });
  }
  // Raias: linhas a k·laneWidth da borda interna onde a largura local (até a borda externa OSM) comporta a raia.
  {
    const tl = fs.trackLanes;
    const ti = pre.pack.bowl.track!.inner, to = pre.pack.bowl.track!.outer;
    const arc = buildArcTable(ti);
    const N = 720;
    const samples = Array.from({ length: N }, (_, i) => {
      const t = tAtArc(arc, (i / N) * arc.length);
      return { q: evalCurve(ti, t), n: outwardNormal(ti, t), w: distanceToCurve(to, evalCurve(ti, t), 1024).distance };
    });
    // Trecho da reta principal: largura ≥ 8 raias. Fecha lacunas < 12 m (oscilação do ajuste da borda externa)
    // e descarta trechos < 25 m; o mesmo trecho vale para as linhas 5–8.
    const wideNeed = tl.mainStraightLanes * tl.laneWidthM - 1.0; // tolera a ondulação do ajuste da borda externa (±0,4 m)
    const step = arc.length / N;
    const wide = samples.map((x) => x.w >= wideNeed);
    const runs = (mask: boolean[]) => {
      const r: [number, number][] = []; // [início, comprimento] circulares
      if (mask.every(Boolean)) return [[0, N] as [number, number]];
      const s0 = mask.findIndex((v, i) => !v && mask[(i + 1) % N]);
      if (s0 < 0) return r;
      let cur = -1;
      for (let j = 1; j <= N; j++) {
        const i = (s0 + j) % N;
        if (mask[i] && cur < 0) cur = j;
        if ((!mask[i] || j === N) && cur >= 0) { r.push([(s0 + cur) % N, j - cur + (mask[i] ? 1 : 0)]); cur = -1; }
      }
      return r;
    };
    for (const [st, len] of runs(wide.map((v) => !v))) if (len * step < 12) for (let j = 0; j < len; j++) wide[(st + j) % N] = true;
    const mainRuns = runs(wide).filter(([, len]) => len * step >= 25);
    console.log(`raias: reta principal ${mainRuns.map(([, len]) => (len * step).toFixed(0) + ' m').join(', ') || 'não encontrada'}; lado x≈${mainRuns.map(([st, len]) => samples[(st + (len >> 1)) % N]!.q[0].toFixed(0)).join(',')}`);
    const line = (id: string, label: string, desc: string, k: number, st: number, len: number) => {
      const off = k * tl.laneWidthM;
      const pts: Vec2[] = [];
      for (let j = 0; j <= len; j++) { const { q, n } = samples[(st + j) % N]!; pts.push([r2(q[0] + n[0] * off), r2(q[1] + n[1] * off)]); }
      out.push({ kind: 'track-decoration', id, label, description: desc, pathXZ: pts, widthM: tl.lineWidthM, colors: [tl.color], existenceEvidence: tl.existence, geometryEvidence: tl.geometry });
    };
    for (let k = 1; k <= tl.continuousLanes; k++) line(`raia-${k}`, `Linha da raia ${k}`, 'Linha de raia contínua (4 raias contínuas, ficha).', k, 0, N);
    mainRuns.forEach(([st, len], r) => {
      for (let k = tl.continuousLanes + 1; k <= tl.mainStraightLanes; k++) line(`raia-${k}${r ? `-${r + 1}` : ''}`, `Linha da raia ${k}`, 'Linha de raia só na reta principal (8 raias, ficha), onde a pista OSM é mais larga.', k, st, len);
    });
  }
  const td = fs.trackDecorations;
  const trackIn = pre.pack.bowl.track!.inner;
  const halfL = pre.pack.field.lengthM / 2;
  const tiArc0 = buildArcTable(trackIn);
  // Áreas pintadas atrás dos gols (camadas: a última desenhada fica por cima).
  // Cada camada vai da borda interna da pista até uma curva ondulada a profundidade d(x) para dentro.
  // Pintura e fosso medidos no LiDAR MDS 2020 (tools/venue-build/lidar/infield_paint.py), quando houver;
  // senão, ondas aproximadas lidas na foto aérea de 2022.
  const infieldPath = join(venueDir, 'sources', 'lidar-infield.json');
  const infield = existsSync(infieldPath) ? JSON.parse(readFileSync(infieldPath, 'utf8')) : null;
  if (infield) {
    const ev = fs.infieldPaintEvidence;
    // tom canônico por classe (a cor da imagem aérea de 2020 vem lavada); a forma e a classe são medidas
    const tone: Record<string, string> = fs.infieldPaintTones;
    const ring = (poly: number[][]) => poly.map(([x, z]) => [r2(x!), r2(z!)] as Vec2);
    infield.base.forEach((b: { polygon: number[][] }, k: number) => out.push({
      kind: 'ground-paint', id: `faixa-grama-${k}`, label: 'Grama entre a pista e o fosso',
      description: 'Faixa de grama fora da pista e nas cabeceiras, medida no LiDAR de 2020.',
      polygonXZ: ring(b.polygon), color: tone.grass!, existenceEvidence: ev.existence, geometryEvidence: ev.geometry,
    }));
    const label: Record<string, string> = { white: 'Pintura branca', black: 'Pintura preta', red: 'Pintura vermelha', concrete: 'Piso de concreto' };
    infield.paints.forEach((q: { cls: string; polygon: number[][] }, k: number) => out.push({
      kind: 'ground-paint', id: `pintura-${q.cls}-${k}`, label: label[q.cls] ?? q.cls,
      description: 'Área pintada (ondas em preto, branco e vermelho) ou piso, medida pela cor da nuvem LiDAR de 2020.',
      polygonXZ: ring(q.polygon), color: tone[q.cls] ?? '#888888', existenceEvidence: ev.existence, geometryEvidence: ev.geometry,
    }));
    infield.moat.parts.forEach((poly: number[][], k: number) => out.push({
      kind: 'ground-paint', id: `fosso-${k}`, label: 'Fosso',
      description: `Fosso junto à arquibancada, ~${Math.abs(infield.moat.depthM).toFixed(1)} m abaixo do gramado (medido no LiDAR de 2020; desenhado como faixa escura).`,
      polygonXZ: ring(poly), color: tone.moat!, existenceEvidence: ev.existence, geometryEvidence: ev.geometry,
    }));
  }
  if (!infield) for (const zs of td.zSign) {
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
