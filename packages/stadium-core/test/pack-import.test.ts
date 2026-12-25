import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { IMPORT_LIMITS, importVenuePack, packBudgetViolations } from '../src/planning/pack-import.ts';
import { validateVenuePack, type VenuePack } from '../src/contracts.ts';

const text = (v: string) => readFileSync(new URL(`../../../venues/${v}/venue.json`, import.meta.url), 'utf8');
const synth = () => JSON.parse(text('synthetic-oval')) as Record<string, unknown> & VenuePack;

describe('importação de venue pack (M12)', () => {
  it('os dois packs do repositório são aceitos e cabem no orçamento', () => {
    for (const v of ['morumbi', 'synthetic-oval']) {
      const r = importVenuePack(text(v));
      expect(r.ok, v).toBe(true);
      if (r.ok) expect(packBudgetViolations(r.pack)).toEqual([]);
    }
  });

  it('recusa arquivo grande demais antes de ler o JSON', () => {
    const r = importVenuePack('{}', IMPORT_LIMITS.bytes + 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/grande demais/);
  });

  it('recusa JSON quebrado, array, número e null com mensagem clara', () => {
    for (const t of ['{"a":', '[]', '42', 'null', '']) {
      const r = importVenuePack(t);
      expect(r.ok, t).toBe(false);
    }
  });

  it('schema inválido: devolve no máximo 12 erros, com o caminho', () => {
    const p = synth();
    p.schemaVersion = 999 as never;
    p.layouts = [] as never;
    const r = importVenuePack(JSON.stringify(p));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.length).toBeGreaterThan(0);
      expect(r.errors.length).toBeLessThanOrEqual(12);
      expect(r.errors.some((e) => e.startsWith('layouts'))).toBe(true);
    }
  });

  it('válido no schema mas enorme: recusado pelo orçamento antes de gerar geometria', () => {
    const p = synth();
    // escala o contorno: raio de vários quilômetros
    p.bowl.outer.coeffs = p.bowl.outer.coeffs.map(([a, b]) => [a * 50, b * 50]) as never;
    expect(validateVenuePack(p).pack).toBeTruthy();
    const r = importVenuePack(JSON.stringify(p));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toMatch(/Raio de bowl\.outer/);
  });

  it('níveis e fileiras acima do teto são recusados', () => {
    const p = validateVenuePack(synth()).pack!;
    const l = p.layouts[0]! as { levels: unknown[] } & VenuePack['layouts'][number];
    const lv = l.levels[0]!;
    l.levels = Array.from({ length: IMPORT_LIMITS.levelsPerLayout + 1 }, (_, i) => ({ ...lv, id: `n${i}`, profile: { ...lv.profile, rows: 50 } })) as never;
    const v = packBudgetViolations(p);
    expect(v.some((m) => m.startsWith('Níveis'))).toBe(true);
    expect(v.some((m) => m.startsWith('Fileiras'))).toBe(true);
  });

  it('JSON fundo ou com números demais não estoura a pilha nem trava', () => {
    let deep = '0';
    for (let i = 0; i < 5000; i++) deep = `[${deep}]`;
    expect(importVenuePack(`{"x":${deep}}`).ok).toBe(false);
    const many = `{"x":[${Array.from({ length: IMPORT_LIMITS.numbers + 5 }, () => '1').join(',')}]}`;
    const r = importVenuePack(many);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/Dados demais/);
  });

  it('propriedade: nunca lança, para qualquer texto ou JSON', async () => {
    await fc.assert(fc.property(fc.oneof(fc.string({ maxLength: 300 }), fc.json()), (t) => {
      const r = importVenuePack(t);
      expect(typeof r.ok).toBe('boolean');
    }), { numRuns: 500 });
  });
});
