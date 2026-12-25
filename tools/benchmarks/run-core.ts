/**
 * Benchmarks do core (Node, sem GPU), conforme docs/quality/benchmark-protocol.md.
 * Grava amostras brutas e resumo em docs/quality/benchmarks/core-<data>.json.
 * Uso: node tools/benchmarks/run-core.ts [--quick]
 *
 * Status: corretude diferencial → PASS/FAIL. Tempo sem meta acordada → INCONCLUSIVE (é baseline, não gate).
 * B01–B04, B06–B09, B12 dependem de navegador/GPU/dispositivo real ou de estudo com pessoas: NOT_RUN aqui.
 */
import { readFileSync, writeFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import os from 'node:os';
import {
  buildBowlModel, buildBvh, buildTierMesh, generateVisualSeats, makePosition, eyeOf, segmentHit, segmentHitBrute,
  visibility, findGroupSeats, recommend, validateVenuePack, mulberry32, SEATED, type Vec3, type RowSegment, type Candidate,
} from '../../packages/stadium-core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const quick = process.argv.includes('--quick');
const reps = quick ? 3 : 7;

function stats(samples: number[]) {
  const s = [...samples].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]!;
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const sd = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, s.length - 1));
  return { p50: +q(0.5).toFixed(4), p95: +q(0.95).toFixed(4), p99: +q(0.99).toFixed(4), mean: +mean.toFixed(4), sd: +sd.toFixed(4), n: s.length };
}
function time(fn: () => void, n: number, warmup = 1): number[] {
  for (let i = 0; i < warmup; i++) fn();
  const out: number[] = [];
  for (let i = 0; i < n; i++) { const t0 = performance.now(); fn(); out.push(+(performance.now() - t0).toFixed(4)); }
  return out;
}
const sh = (c: string) => { try { return execSync(c, { cwd: root, encoding: 'utf8' }).trim(); } catch { return null; } };

const raw = JSON.parse(readFileSync(join(root, 'venues/morumbi/venue.json'), 'utf8'));
const { pack } = validateVenuePack(raw);
if (!pack) throw new Error('pack inválido');
const model = buildBowlModel(pack);
const results: Record<string, unknown>[] = [];
const env = {
  node: process.version, platform: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0]?.model ?? null, cores: os.cpus().length,
  memGiB: +(os.totalmem() / 2 ** 30).toFixed(1), date: new Date().toISOString(), quick,
};
const commit = sh('git rev-parse HEAD');
const dirty = (sh('git status --porcelain') ?? '').length > 0;
// resultados só valem associados a um commit exato: árvore suja exige --allow-dirty e fica marcada no arquivo
if (dirty && !process.argv.includes('--allow-dirty')) {
  console.error('Árvore de trabalho suja: faça commit antes de medir (ou use --allow-dirty, que fica registrado).');
  process.exit(2);
}

// ---- preparação (também medida: custo de inicialização do worker) ----
const prep = { mesh: time(() => buildTierMesh(model, 256), reps, 0) };
const mesh = buildTierMesh(model, 256);
const prepBvh = time(() => buildBvh(mesh), reps, 0);
const bvh = buildBvh(mesh);
const seats = generateVisualSeats(model);
results.push({
  benchmarkId: 'B05-prep', title: 'Construção da malha de oclusão e da BVH (Morumbi, 256 amostras angulares)', status: 'INCONCLUSIVE',
  unit: 'ms', triangles: mesh.indices.length / 3, samples: { mesh: prep.mesh, bvh: prepBvh }, mesh: stats(prep.mesh), bvh: stats(prepBvh),
  threshold: null, limitations: ['Sem meta acordada: baseline.'],
});

// ---- B05: corretude diferencial BVH × força bruta + tempo ----
const rnd = mulberry32(20261219);
const nSeg = quick ? 300 : 1000;
const segs: [Vec3, Vec3][] = [];
for (let i = 0; i < nSeg; i++) {
  const k = Math.floor(rnd() * seats.count);
  const lv = model.levels[seats.levelIndex[k]!]!;
  const pos = makePosition(model, lv.id, seats.row[k]!, seats.t[k]!);
  const eye = eyeOf(pos, SEATED);
  const target: Vec3 = [(rnd() - 0.5) * 105, 0, (rnd() - 0.5) * 68];
  segs.push([eye, target]);
}
let mismatches = 0;
for (const [a, b] of segs) if ((segmentHit(bvh, a, b) === null) !== (segmentHitBrute(mesh, a, b) === null)) mismatches++;
const tB = time(() => { for (const [a, b] of segs) segmentHit(bvh, a, b); }, reps).map((ms) => +(ms / nSeg * 1000).toFixed(3));
const bruteN = Math.min(nSeg, quick ? 50 : 150);
const tF = time(() => { for (let i = 0; i < bruteN; i++) segmentHitBrute(mesh, segs[i]![0], segs[i]![1]); }, Math.min(reps, 3), 0).map((ms) => +(ms / bruteN * 1000).toFixed(3));
results.push({
  benchmarkId: 'B05', title: 'Raycasting: BVH própria × força bruta (segmentos olho→gramado de posições aleatórias)',
  status: mismatches === 0 ? 'PASS' : 'FAIL', criterion: 'mesmo resultado (ocluído/livre) em 100% dos segmentos',
  segments: nSeg, mismatches, unit: 'µs/segmento', samples: { bvh: tB, brute: tF }, bvh: stats(tB), brute: stats(tF),
  speedupP50: +(stats(tF).p50 / stats(tB).p50).toFixed(1), seed: 20261219,
  limitations: ['Corretude PASS; tempos são baseline (INCONCLUSIVE como gate).', 'Node na CPU; o worker do navegador pode diferir.'],
});

// ---- visibilidade por posição (custo do painel "Lugar") ----
const visPos = [['superior', 15, 0.25], ['intermediario', 9, 0.75], ['terreo', 6, 0.5], ['superior', 28, 0.0]] as const;
const visRes = visPos.map(([l, r, t]) => {
  const pos = makePosition(model, l, r, t);
  const eye = eyeOf(pos, SEATED);
  const f = { lengthM: pack.field.lengthM, widthM: pack.field.widthM };
  const sm = time(() => visibility(f, bvh, eye, { nx: 24, nz: 16, withConvergence: true }), reps);
  const v = visibility(f, bvh, eye, { nx: 24, nz: 16, withConvergence: true });
  return { position: pos.id, visibleFraction: +v.physicalVisibility.toFixed(4), convergenceDelta: v.convergenceDelta ?? null, samples: sm, ...stats(sm) };
});
results.push({ benchmarkId: 'B05-vis', title: 'Visibilidade física por posição (grade 24×16 + convergência)', status: 'INCONCLUSIVE', unit: 'ms', positions: visRes, threshold: null, limitations: ['Sem meta acordada.'] });

// ---- B10: grupos e recomendação em escala ----
const segments: RowSegment[] = [];
{
  const r = mulberry32(7);
  let i = 0;
  while (i < seats.count) {
    const len = 18 + Math.floor(r() * 20);
    const seatsArr = [];
    for (let k = 0; k < len && i < seats.count; k++, i++) seatsArr.push({ id: `s${i}`, state: (r() < 0.6 ? 'available' : 'unavailable') as 'available' | 'unavailable', priceMinor: 5000 + Math.floor(r() * 20000), accessible: r() < 0.02 });
    segments.push({ id: `seg${segments.length}`, sectorId: 'x', row: segments.length % 30, seats: seatsArr });
  }
}
const groupCases = [{ size: 2 }, { size: 6, budgetPerPersonMinor: 12000 }, { size: 12, accessibleNeeded: 1, allowSplitAdjacentRows: true }];
const groupRes = groupCases.map((req) => {
  const sm = time(() => findGroupSeats(segments, req, 5), reps);
  const out = findGroupSeats(segments, req, 5);
  // checagem de corretude: opções contíguas, disponíveis e do tamanho pedido
  let ok = true;
  for (const o of out.options) {
    const n = o.segments.reduce((s, x) => s + x.seatIds.length, 0);
    if (n !== req.size) ok = false;
    for (const sg of o.segments) {
      const seg = segments.find((s) => s.id === sg.segmentId)!;
      const idx = sg.seatIds.map((id) => seg.seats.findIndex((s) => s.id === id));
      if (idx.some((v, j) => v < 0 || (j > 0 && v !== idx[j - 1]! + 1))) ok = false;
      if (idx.some((v) => seg.seats[v]!.state !== 'available')) ok = false;
    }
  }
  return { request: req, status: out.status, options: out.options.length, invariantsOk: ok, samples: sm, ...stats(sm) };
});
const cands: Candidate[] = Array.from({ length: 5000 }, (_, k) => ({ id: `c${k}`, label: `c${k}`, values: { visibility: rnd(), proximity: 20 + rnd() * 100, height: rnd() * 30, ...(rnd() < 0.8 ? { shade: rnd() } : {}) }, ...(rnd() < 0.5 ? { priceMinor: 3000 + Math.floor(rnd() * 30000) } : {}) }));
const recS = time(() => recommend(cands, { weights: { visibility: 3, proximity: 1, height: 1, shade: 1, price: 2 }, budgetMinor: 15000 }), reps);
results.push({
  benchmarkId: 'B10', title: `Busca de grupos em ${seats.count.toLocaleString('pt-BR')} posições (inventário SINTÉTICO) e recomendação com 5.000 candidatos`,
  status: groupRes.every((g) => g.invariantsOk) ? 'PASS' : 'FAIL', criterion: 'invariantes de contiguidade/disponibilidade/tamanho; tempos como baseline',
  unit: 'ms', groups: groupRes, recommend: { samples: recS, ...stats(recS) },
  limitations: ['Inventário de assentos é sintético (não há inventário real do Morumbi).', 'Tempos sem meta: baseline.'],
});

// ---- B14 (adaptado): bytes de dados e do build web ----
const size = (p: string) => (existsSync(p) ? statSync(p).size : null);
const dist = join(root, 'apps/web/dist/assets');
const assets = existsSync(dist) ? readdirSync(dist).filter((f) => !f.endsWith('.map')).map((f) => ({ file: f, bytes: statSync(join(dist, f)).size })).sort((a, b) => b.bytes - a.bytes) : [];
results.push({
  benchmarkId: 'B14', title: 'Tamanho de dados e do build (não há GLB: geometria é procedural)', status: 'NOT_APPLICABLE',
  note: 'O protocolo B14 mede GLB cru × comprimido; o produto não usa GLB. Registro de bytes apenas como baseline.',
  data: { 'venues/morumbi/venue.json': size(join(root, 'venues/morumbi/venue.json')), 'venues/morumbi/context-osm.json': size(join(root, 'venues/morumbi/context-osm.json')), 'venues/morumbi/context-surface.json': size(join(root, 'venues/morumbi/context-surface.json')) },
  distAssets: assets, distBuiltFromCommit: commit,
});
for (const id of ['B01', 'B02', 'B03', 'B04', 'B06', 'B07', 'B08', 'B09']) results.push({ benchmarkId: id, status: 'NOT_RUN', reason: 'Exige navegador com GPU real/dispositivo; headless usa SwiftShader (software) e seria INCONCLUSIVE.' });
for (const id of ['B11']) results.push({ benchmarkId: id, status: 'BLOCKED', reason: 'Não há fotos calibradas nem medidas verificadas autorizadas.' });
for (const id of ['B12']) results.push({ benchmarkId: id, status: 'NOT_RUN', reason: 'Exige estudo com participantes consentidos.' });
for (const id of ['B13']) results.push({ benchmarkId: id, status: 'NOT_APPLICABLE', reason: 'Não existe sandbox de bilheteria.' });

const day = env.date.slice(0, 10);
const out = { schema: 'm360-bench-1', commit, dirty, venueVersion: pack.packVersion, environment: env, results };
const file = join(root, 'docs/quality/benchmarks', `core-${day}-${String(commit).slice(0, 7)}${dirty ? '-dirty' : ''}.json`);
writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
for (const r of results) console.log(`${String(r.benchmarkId).padEnd(9)} ${String(r.status).padEnd(15)} ${r.title ?? r.reason ?? ''}`);
console.log(`B05 BVH p50 ${(results[1] as { bvh: { p50: number } }).bvh.p50} µs/seg; força bruta p50 ${(results[1] as { brute: { p50: number } }).brute.p50} µs/seg; divergências ${mismatches}`);
console.log(`OK ${file}`);
