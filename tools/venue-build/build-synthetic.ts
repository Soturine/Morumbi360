/**
 * Gera venues/synthetic-oval/venue.json: venue 100% SINTÉTICO para testes e desenvolvimento.
 * Geometria deliberadamente diferente do Morumbi (superelipse quase retangular, 2 níveis).
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { type Vec2, SCHEMA_VERSION, distanceToCurve, fitFourier, validateVenuePack } from '../../packages/stadium-core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SYN = { confidence: 'SYNTHETIC', sourceIds: [], method: 'Gerado analiticamente para testes (não representa estádio real).' } as const;

function superellipse(a: number, b: number, n: number, count = 256): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const th = (i / count) * 2 * Math.PI;
    const c = Math.cos(th), s = Math.sin(th);
    pts.push([a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n)]);
  }
  return pts;
}
function fit(pts: Vec2[]) {
  const c = fitFourier(pts, 12);
  let se = 0, mx = 0;
  for (const p of pts) { const d = distanceToCurve(c, p).distance; se += d * d; mx = Math.max(mx, d); }
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  return { coeffs: c.coeffs.map(([x, z]) => [r(x), r(z)]), fitRmseM: r(Math.sqrt(se / pts.length)), fitMaxErrorM: r(mx), evidence: SYN };
}

const pack = {
  schemaVersion: SCHEMA_VERSION,
  packVersion: '1.0.0',
  id: 'synthetic-oval',
  kind: 'synthetic',
  name: 'Arena Sintética de Teste',
  disclaimer: 'Venue SINTÉTICO para testes. Não corresponde a nenhum estádio real.',
  attribution: [],
  geo: { lat: -10, lon: -50, fieldBearingDeg: 30, timezone: 'America/Sao_Paulo', evidence: SYN },
  field: { lengthM: 100, widthM: 64, evidence: SYN },
  bowl: {
    inner: fit(superellipse(42, 60, 4)),
    outer: fit(superellipse(78, 96, 4)),
    facadeHeightM: { value: 20, evidence: SYN },
  },
  layouts: [
    {
      id: 'padrao',
      name: 'Padrão (sintético)',
      eventType: 'football',
      validFrom: '2000-01-01',
      validTo: null,
      levels: [
        { id: 'baixo', name: 'Anel baixo', order: 0, profile: { reference: 'bowl-inner', startOffsetM: 0, startHeightM: 0.8, rows: 20, treadM: 0.8, riserM: 0.35, frontWallM: 1.0, visualSeatPitchM: 0.5, evidence: SYN } },
        { id: 'alto', name: 'Anel alto', order: 1, profile: { reference: 'bowl-inner', startOffsetM: 14, startHeightM: 9, rows: 22, treadM: 0.8, riserM: 0.5, frontWallM: 1.0, visualSeatPitchM: 0.5, evidence: SYN } },
      ],
      sectors: [
        { id: 'a', levelId: 'baixo', name: 'Setor A', placement: 'lateral', angularRangeDeg: [45, 135], occupancy: 'numbered', geometryEvidence: SYN, namingEvidence: SYN },
        { id: 'b', levelId: 'baixo', name: 'Setor B', placement: 'behind-goal', angularRangeDeg: [135, 225], occupancy: 'general-admission', geometryEvidence: SYN, namingEvidence: SYN },
        { id: 'c', levelId: 'baixo', name: 'Setor C', placement: 'lateral', angularRangeDeg: [225, 315], occupancy: 'numbered', geometryEvidence: SYN, namingEvidence: SYN },
        { id: 'd', levelId: 'alto', name: 'Setor D', placement: 'behind-goal', angularRangeDeg: [315, 45], occupancy: 'unknown', geometryEvidence: SYN, namingEvidence: SYN },
        { id: 'e', levelId: 'alto', name: 'Setor E (fileiras 1–10)', placement: 'lateral', angularRangeDeg: [45, 135], rowRange: [1, 10], occupancy: 'numbered', geometryEvidence: SYN, namingEvidence: SYN },
      ],
    },
  ],
  defaultLayoutId: 'padrao',
  gates: [{ id: 'g1', label: 'Portão Sintético 1', positionXZ: [80, 0], positionEvidence: SYN, servesEvidence: SYN }],
  pois: [],
  facts: [],
  officialLinks: [],
  sources: [],
};

const { pack: valid, issues } = validateVenuePack(pack);
for (const i of issues) console.log(`[${i.level}] ${i.path}: ${i.message}`);
if (!valid) process.exit(1);
writeFileSync(join(root, 'venues', 'synthetic-oval', 'venue.json'), JSON.stringify(pack, null, 1) + '\n');
console.log('OK venues/synthetic-oval/venue.json', 'fit RMSE', pack.bowl.inner.fitRmseM, pack.bowl.outer.fitRmseM);
