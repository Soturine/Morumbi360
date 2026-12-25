import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { buildBvh, segmentHit, segmentHitBrute, decodeShare, isValidLocalDateTime, recommend, type Candidate, type TriMesh } from '../src/index.ts';

// Regressões da auditoria externa de 2026-12-19 (GAP-01, GAP-03, GAP-05). GAP-02 em frames.test.ts; GAP-04 no app.

const mesh = (pos: number[], idx: number[]): TriMesh => ({ positions: new Float32Array(pos), indices: new Uint32Array(idx) }) as TriMesh;

describe('GAP-01 — BVH com malha vazia ou degenerada', () => {
  it('malha vazia: consulta termina e retorna null', () => {
    const b = buildBvh(mesh([], []));
    expect(segmentHit(b, [0, 0, 0], [10, 10, 10])).toBeNull();
    expect(segmentHit(b, [-5, 1, 2], [5, -1, -2])).toBeNull();
  });
  it('um único triângulo e triângulos degenerados (área zero) concordam com a força bruta', () => {
    const one = mesh([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2]);
    expect(segmentHit(buildBvh(one), [0.2, 0.2, -1], [0.2, 0.2, 1])?.tri).toBe(0);
    const degen = mesh([0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0, 1, 1, 0, 1, 0, 1, 1], [0, 1, 2, 3, 4, 5]);
    const b = buildBvh(degen);
    expect(segmentHit(b, [0.2, 0.2, 0], [0.2, 0.2, 2])).toEqual(segmentHitBrute(degen, [0.2, 0.2, 0], [0.2, 0.2, 2]));
  });
  it('todos os centróides coincidentes (muitos triângulos sobrepostos) não travam e concordam com a força bruta', () => {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i < 50; i++) { pos.push(0, 0, 0, 1, 0, 0, 0, 1, 0); idx.push(i * 3, i * 3 + 1, i * 3 + 2); }
    const m = mesh(pos, idx);
    const h = segmentHit(buildBvh(m), [0.3, 0.3, -1], [0.3, 0.3, 1]);
    expect(h?.u).toBeCloseTo(segmentHitBrute(m, [0.3, 0.3, -1], [0.3, 0.3, 1])!.u, 9);
  });
  it('propriedade: BVH = força bruta em nuvens aleatórias de triângulos (inclui 0 triângulos)', async () => {
    const coord = fc.double({ min: -10, max: 10, noNaN: true });
    await fc.assert(fc.property(fc.array(fc.array(coord, { minLength: 9, maxLength: 9 }), { minLength: 0, maxLength: 40 }), fc.array(coord, { minLength: 6, maxLength: 6 }), (tris, s) => {
      const m = mesh(tris.flat(), tris.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]));
      const a = [s[0]!, s[1]!, s[2]!] as const, b = [s[3]!, s[4]!, s[5]!] as const;
      const h1 = segmentHit(buildBvh(m), [...a], [...b]);
      const h2 = segmentHitBrute(m, [...a], [...b]);
      if (!h1 || !h2) return h1 === h2;
      return Math.abs(h1.u - h2.u) < 1e-6;
    }), { numRuns: 300 });
  });
});

const cand = (id: string, v: Candidate['values'], price?: number): Candidate => ({ id, label: id, values: v, placement: 'lateral', ...(price !== undefined ? { priceMinor: price } : {}) });

describe('GAP-03 — recomendador e dados incompletos', () => {
  it('caso da auditoria: mesma visibilidade, só um com preço → quem tem o dado não é punido', () => {
    const r = recommend([cand('sem', { visibility: 0.9 }), cand('com', { visibility: 0.9 }, 8000)], { weights: { visibility: 1, price: 1 } });
    // nenhum critério discrimina: ninguém ganha score, a ordem vem da cobertura
    expect([...r.constantCriteria].sort()).toEqual(['price', 'visibility']);
    expect(r.ranked.map((x) => [x.candidate.id, x.score, x.coverage])).toEqual([['com', null, 1], ['sem', null, 0.5]]);
  });
  it('preço único com variação em outro critério: o preço não entra no score de ninguém', () => {
    const r = recommend([cand('a', { visibility: 0.95 }, 8000), cand('b', { visibility: 0.9 })], { weights: { visibility: 1, price: 1 } });
    expect(r.ranked[0]!.candidate.id).toBe('a');
    expect(r.ranked[0]!.score).toBe(1);
    expect(r.ranked[0]!.contributions.find((c) => c.criterion === 'price')!.status).toBe('constant');
  });
  it('dado ausente vale neutro (0,5) e o intervalo mostra pior/melhor caso', () => {
    const r = recommend([cand('a', { visibility: 1 }, 1000), cand('b', { visibility: 0 }, 2000), cand('c', { visibility: 1 })], { weights: { visibility: 1, price: 1 } });
    const c = r.ranked.find((x) => x.candidate.id === 'c')!;
    expect(c.score).toBeCloseTo(0.75);
    expect(c.scoreRange![0]).toBeCloseTo(0.5);
    expect(c.scoreRange![1]).toBeCloseTo(1);
    const a = r.ranked.find((x) => x.candidate.id === 'a')!;
    expect(a.score).toBe(1);
    expect(a.scoreRange).toEqual([1, 1]);
    // quem tem tudo conhecido e é o melhor fica à frente de quem só "poderia" ser o melhor
    expect(r.ranked[0]!.candidate.id).toBe('a');
  });
  it('cobertura mínima exclui com motivo explícito', () => {
    const r = recommend([cand('a', { visibility: 1 }, 1000), cand('b', { visibility: 0 })], { weights: { visibility: 1, price: 1 }, minCoverage: 1 });
    expect(r.ranked.map((x) => x.candidate.id)).toEqual(['a']);
    expect(r.excluded[0]!.reason).toMatch(/cobertura 50%/);
  });
  it('metamórfico: multiplicar todos os pesos por k não muda scores nem ordem', async () => {
    const vals = fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: undefined });
    await fc.assert(fc.property(fc.array(fc.tuple(vals, vals, fc.option(fc.integer({ min: 0, max: 50000 }), { nil: undefined })), { minLength: 1, maxLength: 8 }), fc.double({ min: 0.1, max: 10, noNaN: true }), (rows, k) => {
      const cs = rows.map(([v, p, price], i) => cand(`c${i}`, { ...(v !== undefined ? { visibility: v } : {}), ...(p !== undefined ? { proximity: p } : {}) }, price));
      const w = { visibility: 2, proximity: 1, price: 1 };
      const r1 = recommend(cs, { weights: w });
      const r2 = recommend(cs, { weights: { visibility: 2 * k, proximity: k, price: k } });
      return r1.ranked.every((x, i) => x.candidate.id === r2.ranked[i]!.candidate.id && (x.score === null ? r2.ranked[i]!.score === null : Math.abs(x.score - r2.ranked[i]!.score!) < 1e-9));
    }));
  });
  it('metamórfico: acrescentar um critério constante para todos não muda a ordem', async () => {
    await fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 2, maxLength: 8 }), (vis) => {
      const base = vis.map((v, i) => cand(`c${i}`, { visibility: v }));
      const withConst = vis.map((v, i) => cand(`c${i}`, { visibility: v, height: 7 }));
      const a = recommend(base, { weights: { visibility: 1 } }).ranked.map((x) => x.candidate.id);
      const b = recommend(withConst, { weights: { visibility: 1, height: 3 } }).ranked.map((x) => x.candidate.id);
      return a.join() === b.join();
    }));
  });
  it('propriedade: score dentro do intervalo, intervalo em [0,1], cobertura em [0,1]', async () => {
    const vals = fc.option(fc.double({ min: -100, max: 100, noNaN: true }), { nil: undefined });
    await fc.assert(fc.property(fc.array(fc.tuple(vals, vals, vals), { minLength: 1, maxLength: 10 }), (rows) => {
      const cs = rows.map(([a, b, c], i) => cand(`c${i}`, { ...(a !== undefined ? { visibility: a } : {}), ...(b !== undefined ? { proximity: b } : {}), ...(c !== undefined ? { shade: c } : {}) }));
      return recommend(cs, { weights: { visibility: 1, proximity: 2, shade: 0.5 } }).ranked.every((r) =>
        r.coverage >= 0 && r.coverage <= 1 &&
        (r.score === null ? r.scoreRange === null : r.scoreRange![0] - 1e-12 <= r.score && r.score <= r.scoreRange![1] + 1e-12 && r.scoreRange![0] >= -1e-12 && r.scoreRange![1] <= 1 + 1e-12));
    }));
  });
});

describe('GAP-05 — datas dos links', () => {
  const cur = { venue: 'morumbi', pack: '0.3.0', layouts: ['futebol-2024'] };
  it('rejeita datas impossíveis e aceita válidas (inclui 29/02 bissexto)', () => {
    for (const bad of ['2026-99-99T99:99', '2026-02-29T10:00', '2026-04-31T10:00', '2026-12-19T24:00', '2026-12-19T23:60', '2026-00-10T10:00', '1800-01-01T00:00'])
      expect(isValidLocalDateTime(bad), bad).toBe(false);
    for (const ok of ['2028-02-29T10:00', '2000-02-29T00:00', '2026-12-19T23:59', '2026-01-31T00:00'])
      expect(isValidLocalDateTime(ok), ok).toBe(true);
    expect(isValidLocalDateTime('1900-02-29T00:00')).toBe(false);
  });
  it('link com data impossível: ignora a data e avisa', () => {
    const r = decodeShare('v=1&venue=morumbi&pack=0.3.0&layout=futebol-2024&t=2026-99-99T99:99', cur);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.when).toBeUndefined();
      expect(r.warnings.some((w) => w.includes('Data/hora'))).toBe(true);
    }
  });
  it('propriedade: aceita exatamente as datas que o calendário (Date UTC) reconhece', async () => {
    await fc.assert(fc.property(fc.integer({ min: 1900, max: 2200 }), fc.integer({ min: 0, max: 13 }), fc.integer({ min: 0, max: 32 }), fc.integer({ min: 0, max: 25 }), fc.integer({ min: 0, max: 61 }), (y, mo, d, h, mi) => {
      const p = (n: number, w = 2) => String(n).padStart(w, '0');
      const s = `${p(y, 4)}-${p(mo)}-${p(d)}T${p(h)}:${p(mi)}`;
      const dt = new Date(Date.UTC(y, mo - 1, d, h, mi));
      const real = mo >= 1 && mo <= 12 && h <= 23 && mi <= 59 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
      return isValidLocalDateTime(s) === real;
    }), { numRuns: 2000 });
  });
});
