import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { recommend, topSensitivity, type Candidate } from '../src/index.ts';

const c = (id: string, visibility?: number, proximity?: number): Candidate => ({
  id, label: id, values: { ...(visibility !== undefined ? { visibility } : {}), ...(proximity !== undefined ? { proximity } : {}) },
});

describe('RF08 — sensibilidade do 1º lugar', () => {
  it('vencedor claro em todos os critérios é estável', () => {
    const s = topSensitivity([c('a', 0.9, 20), c('b', 0.5, 60), c('c', 0.4, 70)], { weights: { visibility: 3, proximity: 2 } });
    expect(s.topId).toBe('a');
    expect(s.stable).toBe(true);
    expect(s.flippingCriteria).toEqual([]);
    expect(s.missingDataCouldFlip).toBe(false);
    expect(s.probes).toHaveLength(6); // 2 critérios × 3 fatores
  });

  it('troca de vencedor quando um peso decide a disputa', () => {
    // a: melhor visibilidade; b: mais perto. Com pesos iguais, a vence por pouco.
    const cands = [c('a', 0.9, 50), c('b', 0.5, 30), c('z', 0.1, 90)];
    const prefs = { weights: { visibility: 3, proximity: 2 } };
    expect(recommend(cands, prefs).ranked[0]!.candidate.id).toBe('a');
    const s = topSensitivity(cands, prefs);
    expect(s.stable).toBe(false);
    expect(s.flippingCriteria).toContain('visibility'); // reduzir/zerar a visibilidade entrega a b
    const zeroVis = s.probes.find((p) => p.criterion === 'visibility' && p.factor === 0)!;
    expect(zeroVis.topId).toBe('b');
  });

  it('dado ausente que pode inverter a ordem é sinalizado', () => {
    const s = topSensitivity([c('a', 0.8, 40), c('b', undefined, 35), c('z', 0.2, 90)], { weights: { visibility: 3, proximity: 1 } });
    expect(s.missingDataCouldFlip).toBe(true);
  });

  it('propriedade: com um só critério ativo, multiplicar o peso por 0,5 ou 1,5 nunca troca o vencedor', async () => {
    await fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 2, maxLength: 8 }), fc.integer({ min: 1, max: 5 }), (vals, w) => {
      const cands = vals.map((v, i) => c(`s${i}`, v));
      const s = topSensitivity(cands, { weights: { visibility: w } }, [0.5, 1.5]);
      return s.stable;
    }));
  });

  it('sem pesos ativos não há sondagens', () => {
    const s = topSensitivity([c('a', 0.9), c('b', 0.1)], { weights: {} });
    expect(s.probes).toEqual([]);
    expect(s.stable).toBe(true);
  });
});
