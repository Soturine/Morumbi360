/**
 * Valida todos os venue packs e imprime relatório de consistência (sem alterar arquivos).
 * Saída ≠ 0 se algum pack for inválido. Uso: node tools/venue-build/validate.ts [--json]
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildBowlModel, generateVisualSeats, rowCValue, SEATED, sectorReferencePositions, validateVenuePack } from '../../packages/stadium-core/src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const asJson = process.argv.includes('--json');
let failed = false;
const report: Record<string, unknown>[] = [];
for (const dir of readdirSync(join(root, 'venues'))) {
  const file = join(root, 'venues', dir, 'venue.json');
  if (!existsSync(file)) continue;
  const { pack, issues } = validateVenuePack(JSON.parse(readFileSync(file, 'utf8')));
  const errors = issues.filter((i) => i.level === 'error');
  if (!pack) {
    failed = true;
    report.push({ venue: dir, valid: false, errors });
    continue;
  }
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
        cValueMinM: Math.round(Math.min(...cvals) * 1000) / 1000,
        cValueMaxM: Math.round(Math.max(...cvals) * 1000) / 1000,
      };
    });
    const refs = model.sectors.map((s) => ({ sector: s.id, referencePositions: sectorReferencePositions(model, s).length, geometry: s.geometryEvidence.confidence }));
    report.push({ venue: dir, kind: pack.kind, packVersion: pack.packVersion, layout: layout.id, valid: true, warnings: issues.filter((i) => i.level === 'warning').length, visualPositionsTotal: seats.count, perLevel, sectors: refs });
  }
}
if (asJson) console.log(JSON.stringify(report, null, 1));
else for (const r of report) console.dir(r, { depth: 4 });
process.exit(failed ? 1 : 0);
