import { describe, expect, it } from 'vitest';
import { distanceToCurve, validateVenuePack } from '../src/index.ts';
import { clone, loadPack } from './helpers.ts';

const errors = (x: unknown) => validateVenuePack(x).issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('portões do Morumbi', () => {
  const pack = loadPack('morumbi');
  const byId = new Map(pack.gates.map((g) => [g.id, g]));

  it('ponto só com fonte; sem fonte de posição, no máximo um trecho de rua', () => {
    for (const g of pack.gates) {
      if (g.positionXZ) expect(g.positionEvidence.confidence).not.toBe('UNKNOWN');
      else expect(g.positionEvidence.confidence).toBe('UNKNOWN');
      expect(g.positionXZ && g.frontageXZ).toBeFalsy();
    }
  });

  it('logradouros da fonte de 2024: 2/4/6 na Jules Rimet, 15–18 na Giovanni Gronchi', () => {
    for (const id of ['portao-2', 'portao-4', 'portao-6']) expect(byId.get(id)?.street).toMatch(/Jules Rimet/);
    for (const id of ['portao-15', 'portao-16', 'portao-17', 'portao-18']) expect(byId.get(id)?.street).toMatch(/Giovanni Gronchi/);
    for (const g of pack.gates) if (g.street) expect(g.streetEvidence?.sourceIds).toContain('lance-portoes-2024');
  });

  it('trechos de rua ficam junto da envoltória do estádio, do lado da rua certa', () => {
    const near = (g: (typeof pack.gates)[number]) => {
      expect(g.frontageXZ!.length).toBeGreaterThanOrEqual(2);
      for (const q of g.frontageXZ!) expect(distanceToCurve(pack.bowl.outer, q, 512).distance).toBeLessThanOrEqual(60.5);
    };
    for (const id of ['portao-15', 'portao-16', 'portao-18']) {
      const g = byId.get(id)!;
      near(g);
      // Gronchi: frente noroeste/norte (x ≤ ~20, z > 0)
      for (const [x, z] of g.frontageXZ!) { expect(x).toBeLessThan(25); expect(z).toBeGreaterThan(0); }
    }
    const p2 = byId.get('portao-2')!;
    near(p2);
    // Jules Rimet: frente leste
    for (const [x] of p2.frontageXZ!) expect(x).toBeGreaterThan(50);
  });

  it('Portão 12 vem do OSM e não inventa setores', () => {
    const g = byId.get('portao-12')!;
    expect(g.positionXZ).toBeDefined();
    expect(g.servesEvidence.confidence).toBe('UNKNOWN');
    expect(pack.layouts.some((l) => l.sectors.some((s) => s.gateIds.includes('portao-12')))).toBe(false);
  });

  it('validador recusa logradouro ou trecho sem evidência', () => {
    const p = clone(pack);
    const g = p.gates.find((x) => x.id === 'portao-15')!;
    delete g.streetEvidence;
    const e = errors(p);
    expect(e).toContain('logradouro sem evidência');
    expect(e).toContain('trecho de rua sem logradouro documentado');
  });
});
