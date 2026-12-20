/**
 * Valida venue packs e imprime relatório de consistência (sem alterar arquivos).
 * Saída ≠ 0 se algum pack for inválido.
 *
 * Uso:
 *   node tools/venue-build/validate.ts                  # todos os packs em venues/
 *   node tools/venue-build/validate.ts <arquivo|pasta>  # qualquer venue.json (pasta: procura venue.json dentro)
 *   ... --json                                          # relatório em JSON
 *
 * Serve para packs de outros estádios: depende só do contrato do stadium-core.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join, resolve } from 'node:path';
import { buildBowlModel, generateVisualSeats, rowCValue, SEATED, sectorReferencePositions, validateVenuePack } from '../../packages/stadium-core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const targets = args.filter((a) => !a.startsWith('--'));

function packFiles(): { name: string; file: string }[] {
  if (targets.length === 0) {
    return readdirSync(join(root, 'venues'))
      .map((dir) => ({ name: dir, file: join(root, 'venues', dir, 'venue.json') }))
      .filter((v) => existsSync(v.file));
  }
  return targets.map((t) => {
    const p = resolve(t);
    const file = existsSync(p) && statSync(p).isDirectory() ? join(p, 'venue.json') : p;
    return { name: `${basename(dirname(file))}/${basename(file)}`, file };
  });
}

/** Conta as classes de evidência de todo objeto `{ confidence, method|sourceIds }` do pack. */
function evidenceSummary(value: unknown): Record<string, number> {
  const counts: Record<string, number> = {};
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.confidence === 'string' && ('method' in o || 'sourceIds' in o)) counts[o.confidence] = (counts[o.confidence] ?? 0) + 1;
      Object.values(o).forEach(walk);
    }
  };
  walk(value);
  return counts;
}

type Issue = { level: string; path: string; message: string };
let failed = false;
const report: Record<string, unknown>[] = [];
for (const { name, file } of packFiles()) {
  if (!existsSync(file)) {
    failed = true;
    report.push({ venue: name, valid: false, errors: [{ level: 'error', path: file, message: 'arquivo não encontrado' }], warnings: [] });
    continue;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    failed = true;
    report.push({ venue: name, valid: false, errors: [{ level: 'error', path: '', message: `JSON inválido: ${(e as Error).message}` }], warnings: [] });
    continue;
  }
  const { pack, issues } = validateVenuePack(raw);
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  if (!pack || errors.length > 0) {
    failed = true;
    report.push({ venue: name, valid: false, errors, warnings });
    continue;
  }
  const evidence = evidenceSummary(pack);
  for (const layout of pack.layouts) {
    const model = buildBowlModel(pack, layout.id);
    const seats = generateVisualSeats(model);
    const perLevel = model.levels.map((l, li) => {
      let n = 0;
      for (let i = 0; i < seats.count; i++) if (seats.levelIndex[i] === li) n++;
      const cvals: number[] = [];
      for (let r = 2; r <= l.profile.rows; r++) {
        for (const t of [0, 0.125, 0.25, 0.375]) {
          const c = rowCValue(model, l.id, r, t, SEATED);
          if (c !== null) cvals.push(c);
        }
      }
      return {
        level: l.id,
        visualPositions: n,
        documentedCapacity: l.documentedCapacity?.value ?? null,
        ratio: l.documentedCapacity ? Math.round((n / l.documentedCapacity.value) * 100) / 100 : null,
        cValueMinM: cvals.length ? Math.round(Math.min(...cvals) * 1000) / 1000 : null,
        cValueMaxM: cvals.length ? Math.round(Math.max(...cvals) * 1000) / 1000 : null,
      };
    });
    const refs = model.sectors.map((s) => ({ sector: s.id, referencePositions: sectorReferencePositions(model, s).length, geometry: s.geometryEvidence.confidence }));
    report.push({
      venue: name, kind: pack.kind, packVersion: pack.packVersion, layout: layout.id, valid: true,
      warnings: warnings.map((w) => `${w.path}: ${w.message}`), evidence,
      visualPositionsTotal: seats.count, perLevel, sectors: refs,
    });
  }
}

if (asJson) {
  console.log(JSON.stringify(report, null, 1));
} else {
  for (const r of report) {
    if (r.valid) { console.dir(r, { depth: 4 }); continue; }
    console.error(`✗ ${r.venue as string}: inválido`);
    for (const i of r.errors as Issue[]) console.error(`  erro  ${i.path || '(raiz)'}: ${i.message}`);
    for (const i of r.warnings as Issue[]) console.error(`  aviso ${i.path || '(raiz)'}: ${i.message}`);
  }
  console.log(failed ? 'Resultado: há packs inválidos.' : `Resultado: ${report.length} layout(s) válido(s).`);
}
process.exit(failed ? 1 : 0);
