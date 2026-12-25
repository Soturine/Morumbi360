import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import * as SunCalcNs from 'suncalc';
import {
  buildBowlModel, buildBvh, buildTierMesh, decodeShare, encodeShare, enuUpToField, findGroupSeats, inShadow,
  recommend, type Candidate, type RowSegment, solarPosition, sunDirectionEnu, tzOffsetMinutes, zonedToUtc,
} from '../src/index.ts';
import { loadPack } from './helpers.ts';

const SunCalc: typeof import('suncalc') = (SunCalcNs as any).default ?? SunCalcNs;

describe('posição solar', () => {
  it('confere com SunCalc 2.x (oráculo independente) em São Paulo ao longo do ano (≤0,05°)', () => {
    const lat = -23.6001, lon = -46.7201;
    let checked = 0;
    for (let m = 0; m < 12; m++) {
      for (const h of [10, 13, 16, 19]) {
        const d = new Date(Date.UTC(2026, m, 15, h, 30));
        const ours = solarPosition(d, lat, lon);
        const sc = SunCalc.getPosition(d, lat, lon);
        // SunCalc 2.x: graus; azimute a partir do norte, horário (verificado no código-fonte do pacote).
        const scAlt = sc.altitude;
        const scAz = (sc.azimuth + 360) % 360;
        if (scAlt > 2) {
          expect(Math.abs(ours.elevationDeg - scAlt)).toBeLessThan(0.05);
          const daz = Math.abs(((ours.azimuthDeg - scAz + 540) % 360) - 180);
          expect(daz).toBeLessThan(0.05);
          checked++;
        }
      }
    }
    // a comparação só vale com o sol acima de 2°: garante que ela de fato aconteceu na maior parte das 48 amostras
    expect(checked).toBeGreaterThanOrEqual(36);
  });
  it('solstício de dezembro ao meio-dia solar em SP: sol quase a pino (~89,8°)', () => {
    // Trópico de Capricórnio ≈ -23,44°; meio-dia solar ≈ 15:07 UTC em lon -46,72
    let best = 0;
    for (let mi = 0; mi < 120; mi++) best = Math.max(best, solarPosition(new Date(Date.UTC(2026, 11, 21, 14, mi)), -23.6, -46.72).elevationDeg);
    expect(best).toBeGreaterThan(89.5);
  });
  it('fuso America/Sao_Paulo é UTC−3 em 2026 (sem horário de verão desde 2019)', () => {
    expect(tzOffsetMinutes(new Date(Date.UTC(2026, 0, 15)), 'America/Sao_Paulo')).toBe(-180);
    expect(zonedToUtc(2026, 12, 19, 16, 0, 'America/Sao_Paulo').toISOString()).toBe('2026-12-19T19:00:00.000Z');
  });
  it('data inválida lança erro', () => {
    expect(() => solarPosition(new Date(Number.NaN), 0, 0)).toThrow(new RangeError('solarPosition: data inválida'));
  });
});

describe('sombra geométrica', () => {
  const pack = loadPack('morumbi');
  const m = buildBowlModel(pack);
  const bvh = buildBvh(buildTierMesh(m, 128));
  it('sol a pino ilumina o centro do gramado; sol abaixo do horizonte = noite', () => {
    expect(inShadow(bvh, [0, 0, 0], [0, 1, 0])).toBe('sun');
    expect(inShadow(bvh, [0, 0, 0], [0, -0.1, 1])).toBe('night');
  });
  it('sol baixo a leste sombreia a lateral leste junto à arquibancada', () => {
    // 12°: raio da lateral leste (x=33) cruza o anel superior leste (~x 84–108 m, até ~30 m de altura).
    const low = enuUpToField(pack.geo, sunDirectionEnu({ azimuthDeg: 90, elevationDeg: 12 }));
    expect(inShadow(bvh, [33, 0, 0], low)).toBe('shade');
    // 25°: partindo da lateral oeste (x=−33), a ~141 m o raio já está a ~65 m de altura, acima do bowl (~31 m).
    const high = enuUpToField(pack.geo, sunDirectionEnu({ azimuthDeg: 90, elevationDeg: 25 }));
    expect(inShadow(bvh, [-33, 0, 0], high)).toBe('sun');
  });
});

const cand = (id: string, v: Partial<Candidate['values']>, price?: number, placement: Candidate['placement'] = 'lateral'): Candidate =>
  ({ id, label: id, values: v, placement, ...(price !== undefined ? { priceMinor: price } : {}) });

describe('recomendação', () => {
  const cands = [
    cand('a', { visibility: 0.99, proximity: 40 }, 8000),
    cand('b', { visibility: 0.9, proximity: 60 }, 4000, 'behind-goal'),
    cand('c', { visibility: 0.95 }, undefined),
  ];
  it('preço desconhecido não é excluído nem tratado como barato (orçamento não estrito)', () => {
    const r = recommend(cands, { weights: { price: 1 }, budgetMinor: 9000 });
    const c = r.ranked.find((x) => x.candidate.id === 'c')!;
    expect(c.score).toBeNull();
    expect(c.flags.some((f) => f.includes('preço desconhecido'))).toBe(true);
    expect(r.ranked[r.ranked.length - 1]!.candidate.id).toBe('c');
  });
  it('orçamento estrito exclui desconhecido; acima do orçamento é excluído', () => {
    const r = recommend(cands, { weights: { visibility: 1 }, budgetMinor: 5000, strictBudget: true });
    expect(r.ranked.map((x) => x.candidate.id)).toEqual(['b']);
    expect(r.excluded.map((x) => x.reason).sort()).toEqual(['acima do orçamento', 'preço desconhecido (orçamento estrito)']);
  });
  it('filtro de posição e mensagem sem resultado', () => {
    expect(recommend(cands, { weights: { visibility: 1 }, placement: 'behind-goal' }).ranked.map((x) => x.candidate.id)).toEqual(['b']);
    expect(recommend(cands, { weights: {}, requireAccessible: true }).message).toMatch(/Nenhuma opção/);
  });
  it('pesos zerados: mensagem explícita e ordem estável por ID', () => {
    const r = recommend([cand('z', {}), cand('y', {})], { weights: {} });
    expect(r.message).toMatch(/pesos/);
    expect(r.ranked.map((x) => x.candidate.id)).toEqual(['y', 'z']);
  });
  it('monotonicidade: melhorar um critério nunca piora o score', async () => {
    await fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 3, maxLength: 8 }), fc.nat({ max: 7 }), (vis, k) => {
      const i = k % vis.length;
      const base = vis.map((v, j) => cand(`p${j}`, { visibility: v }));
      const s0 = recommend(base, { weights: { visibility: 1 } }).ranked.find((x) => x.candidate.id === `p${i}`)!.score!;
      const better = base.map((c, j) => (j === i ? cand(c.id, { visibility: Math.min(1, vis[i]! + 0.1) }) : c));
      const s1 = recommend(better, { weights: { visibility: 1 } }).ranked.find((x) => x.candidate.id === `p${i}`)!.score!;
      return s1 >= s0 - 1e-12 && s0 >= 0 && s0 <= 1;
    }));
  });
});

const seg = (id: string, row: number, states: string, price = 5000): RowSegment => ({
  id, sectorId: 's', row,
  seats: [...states].map((c, i) => ({ id: `${id}-${i + 1}`, state: c === 'o' ? 'available' : c === '?' ? 'unknown' : 'unavailable', priceMinor: price })),
});

describe('grupos contíguos', () => {
  it('encontra bloco contíguo sem atravessar corredor (segmentos separados)', () => {
    const r = findGroupSeats([seg('A', 1, 'oox'), seg('B', 1, 'oo')], { size: 3 });
    expect(r.status).toBe('none'); // 2 + 2 em segmentos diferentes não formam 3 juntos
    const r2 = findGroupSeats([seg('A', 1, 'xooo')], { size: 3 });
    expect(r2.options[0]!.segments[0]!.seatIds).toEqual(['A-2', 'A-3', 'A-4']);
    expect(r2.options[0]!.totalMinor).toBe(15000);
  });
  it('confere com busca exaustiva em segmentos aleatórios', async () => {
    await fc.assert(fc.property(fc.array(fc.stringMatching(/^[ox]{1,10}$/), { minLength: 1, maxLength: 5 }), fc.integer({ min: 1, max: 6 }), (rows, size) => {
      const segs = rows.map((s, i) => seg(`S${i}`, i + 1, s));
      const exists = rows.some((s) => s.includes('o'.repeat(size)));
      const r = findGroupSeats(segs, { size });
      return (r.status === 'found') === exists && r.options.every((o) => o.segments[0]!.seatIds.length === size);
    }));
  });
  it('estado desconhecido → só região; tamanho inválido → erro; orçamento é respeitado', () => {
    expect(findGroupSeats([seg('A', 1, '????')], { size: 2 }).status).toBe('region-only');
    expect(findGroupSeats([seg('A', 1, 'oo')], { size: 0 }).status).toBe('invalid');
    expect(findGroupSeats([seg('A', 1, 'oo', 9000)], { size: 2, budgetPerPersonMinor: 5000 }).status).toBe('none');
  });
  it('divisão em fileiras adjacentes só com consentimento', () => {
    const segs = [seg('A', 1, 'oox'), seg('B', 2, 'xoo')];
    expect(findGroupSeats(segs, { size: 4 }).status).toBe('none');
    const r = findGroupSeats(segs, { size: 4, allowSplitAdjacentRows: true });
    expect(r.status).toBe('found');
    expect(r.options[0]!.split).toBe(true);
  });
});

describe('links compartilháveis', () => {
  const cur = { venue: 'morumbi', pack: '0.2.0', layouts: ['futebol-2024'] };
  it('ida e volta preserva o estado', () => {
    const s = { venue: 'morumbi', pack: '0.2.0', layout: 'futebol-2024', pos: 'v.superior.f3.t25000', posture: 'standing' as const, fov: 55, when: '2026-12-19T16:00' };
    const r = decodeShare('#' + encodeShare(s), cur);
    expect(r.ok && r.state).toEqual(s);
  });
  it('versão de dados diferente gera aviso; outro estádio e layout inexistente geram erro', () => {
    const r = decodeShare(encodeShare({ venue: 'morumbi', pack: '0.1.0', layout: 'futebol-2024' }), cur);
    expect(r.ok && r.warnings.length).toBe(1);
    expect(decodeShare(encodeShare({ venue: 'maracana', pack: '1.0.0', layout: 'x' }), cur).ok).toBe(false);
    expect(decodeShare(encodeShare({ venue: 'morumbi', pack: '0.2.0', layout: 'show' }), cur).ok).toBe(false);
  });
  it('entradas malformadas são rejeitadas ou descartadas sem exceção', () => {
    expect(decodeShare('', cur).ok).toBe(false);
    expect(decodeShare('v=2&venue=morumbi', cur).ok).toBe(false);
    expect(decodeShare('v=1&venue=morumbi&pack=0.2.0&layout=futebol-2024&pos=<script>', cur).ok).toBe(false);
    const r = decodeShare('v=1&venue=morumbi&pack=0.2.0&layout=futebol-2024&fov=999&t=ontem', cur);
    expect(r.ok && r.state.fov).toBeUndefined();
    expect(decodeShare('v=1&' + 'x'.repeat(600), cur).ok).toBe(false);
  });
});
