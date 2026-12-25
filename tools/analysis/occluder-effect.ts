/**
 * Mede quanto cada tipo de obstáculo do pack muda a visão do gramado e a sombra, nas posições de referência de cada
 * nível. Base da decisão do que entra no cálculo (ADR-033). Uso: node tools/analysis/occluder-effect.ts [arquivo.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildBowlModel, buildBvh, buildFeatureOccluders, buildTierMesh, enuUpToField, eyeOf, fieldSamples, inShadow, mergeTriMeshes, SEATED, segmentHit,
  sectorReferencePositions, solarPosition, sunDirectionEnu, validateVenuePack, zonedToUtc, type VenueFeature,
} from '../../packages/stadium-core/src/index.ts';

const pack = validateVenuePack(JSON.parse(readFileSync(join(import.meta.dirname, '../../venues/morumbi/venue.json'), 'utf8'))).pack!;
const model = buildBowlModel(pack);
const tiers = buildTierMesh(model, 256);
const base = buildBvh(tiers);
const positions = model.sectors.flatMap((s) => sectorReferencePositions(model, s, 14));
const eyes = positions.map((p) => ({ p, eye: eyeOf(p, SEATED) }));
const grid = { nx: 24, nz: 36 };
// só os raios livres nas arquibancadas podem ser tapados por um obstáculo: os demais não precisam de novo teste
const samples = fieldSamples(pack.field, grid.nx, grid.nz);
const free = eyes.map(({ eye }) => samples.filter((q) => !segmentHit(base, eye, q.p, 0.05)));
// sol: solstícios e equinócio, 8h–18h de hora em hora
const suns = ['2026-06-21', '2026-09-22', '2026-12-21'].flatMap((d) => Array.from({ length: 11 }, (_, k) => {
  const [y, m, dd] = d.split('-').map(Number);
  const sp = solarPosition(zonedToUtc(y!, m!, dd!, 8 + k, 0, pack.geo.timezone), pack.geo.lat, pack.geo.lon);
  return enuUpToField(pack.geo, sunDirectionEnu(sp));
}));
const shade0 = eyes.map(({ eye }) => suns.map((d) => inShadow(base, eye, d)));

const kinds: VenueFeature['kind'][] = ['bench', 'ad-boards', 'video-board', 'light-rig', 'pole-set', 'led-ribbon', 'emblem'];
const rows = kinds.map((kind) => {
  const f = buildFeatureOccluders(pack, model, new Set([kind]));
  const bvh = buildBvh(mergeTriMeshes(f.fixed, f.matchday));
  const perLevel = Object.fromEntries(model.levels.map((l) => {
    const d = eyes.flatMap(({ p, eye }, i) => (p.levelId === l.id ? [free[i]!.filter((q) => segmentHit(bvh, eye, q.p, 0.05)).length / samples.length] : [])).sort((a, b) => a - b);
    return [l.id, { n: d.length, meanPp: +((d.reduce((a, b) => a + b, 0) / d.length) * 100).toFixed(2), p95Pp: +(d[Math.floor(d.length * 0.95)]! * 100).toFixed(2), maxPp: +(d.at(-1)! * 100).toFixed(2) }];
  }));
  let flips = 0;
  eyes.forEach(({ eye }, i) => suns.forEach((dir, k) => { if (shade0[i]![k] === 'sun' && inShadow(bvh, eye, dir) === 'shade') flips++; }));
  return { kind, triangles: (f.fixed.indices.length + f.matchday.indices.length) / 3, visibilityLoss: perLevel, shadeFlipsPct: +((100 * flips) / (eyes.length * suns.length)).toFixed(2) };
});
for (const r of rows) console.log(r.kind.padEnd(12), String(r.triangles).padStart(5), JSON.stringify(r.visibilityLoss), `sombra muda em ${r.shadeFlipsPct}%`);
console.log(`posições=${eyes.length} sóis=${suns.length}`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ pack: pack.packVersion, grid, positions: eyes.length, suns: suns.length, rows }, null, 1) + '\n');
