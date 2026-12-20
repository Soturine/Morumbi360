import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, 'validate.ts');
const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

describe('venue:validate (CLI genérica)', () => {
  it('aceita um pack por caminho e resume a evidência', () => {
    const r = run(join(here, '..', '..', 'venues', 'synthetic-oval'), '--json');
    expect(r.status).toBe(0);
    const rep = JSON.parse(r.stdout) as { valid: boolean; evidence: Record<string, number> }[];
    expect(rep.length).toBeGreaterThan(0);
    expect(rep.every((x) => x.valid)).toBe(true);
    expect(rep[0]!.evidence.SYNTHETIC).toBeGreaterThan(0);
  }, 60000);

  it('falha com saída ≠ 0 em pack inválido, JSON quebrado e arquivo inexistente', () => {
    const dir = mkdtempSync(join(tmpdir(), 'm360-validate-'));
    try {
      writeFileSync(join(dir, 'bad.json'), '{"schemaVersion":"0"}');
      writeFileSync(join(dir, 'broken.json'), 'nope{');
      for (const f of ['bad.json', 'broken.json', 'missing.json']) {
        const r = run(join(dir, f), '--json');
        expect(r.status, f).toBe(1);
        const rep = JSON.parse(r.stdout) as { valid: boolean; errors: unknown[] }[];
        expect(rep[0]!.valid).toBe(false);
        expect(rep[0]!.errors.length).toBeGreaterThan(0);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
