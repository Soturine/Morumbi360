import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { formatBrl, HISTORY_MAX, isHistoryList, parseBrlToMinor, pushHistory } from './local.ts';

describe('GAP-04 — preços em reais', () => {
  it('casos da auditoria: ambíguos e inválidos são rejeitados, não reinterpretados', () => {
    expect(parseBrlToMinor('100,50')).toBe(10050);
    expect(parseBrlToMinor('100.50')).toBeNull(); // antes: R$ 10.050,00
    expect(parseBrlToMinor('1.2.3')).toBeNull(); // antes: R$ 123,00
    expect(parseBrlToMinor('1.234,56')).toBe(123456);
  });
  it('formatos brasileiros aceitos', () => {
    expect(parseBrlToMinor('110')).toBe(11000);
    expect(parseBrlToMinor('R$ 110,5')).toBe(11050);
    expect(parseBrlToMinor('r$110,05')).toBe(11005);
    expect(parseBrlToMinor('1.234')).toBe(123400);
    expect(parseBrlToMinor('999.999,99')).toBe(99999999);
    expect(parseBrlToMinor('0,99')).toBe(99);
  });
  it('rejeita: casas demais, grupos errados, sinais, vazio, acima do limite', () => {
    for (const bad of ['10,999', '12.34', '1234.567', '1.23,4', '-10', '+10', '', ' ', ',50', '10,', '1.000.000', '1000000', '10 000', '1e3', 'abc', '10,5,0'])
      expect(parseBrlToMinor(bad), JSON.stringify(bad)).toBeNull();
  });
  it('propriedade: formatar e reler devolve o mesmo valor', async () => {
    await fc.assert(fc.property(fc.integer({ min: 0, max: 99_999_999 }), (minor) => {
      const s = formatBrl(minor).replace(/\u00a0/g, ' ');
      return parseBrlToMinor(s) === minor;
    }));
  });
});

describe('RF10 — histórico opcional', () => {
  const e = (id: string, t = '2026-12-20T10:00:00Z') => ({ positionId: id, venueId: 'morumbi', label: id, viewedAt: t });
  it('põe no topo, não repete a mesma posição e corta em HISTORY_MAX', () => {
    let h: ReturnType<typeof pushHistory> = [];
    for (let i = 0; i < HISTORY_MAX + 5; i++) h = pushHistory(h, e(`p${i}`));
    expect(h).toHaveLength(HISTORY_MAX);
    expect(h[0]!.positionId).toBe(`p${HISTORY_MAX + 4}`);
    h = pushHistory(h, e('p10', '2026-12-20T11:00:00Z'));
    expect(h).toHaveLength(HISTORY_MAX);
    expect(h[0]!.positionId).toBe('p10');
    expect(h.filter((x) => x.positionId === 'p10')).toHaveLength(1);
    expect(isHistoryList(h)).toBe(true);
  });
  it('rejeita listas malformadas ou longas demais', () => {
    expect(isHistoryList([{ positionId: 1 }])).toBe(false);
    expect(isHistoryList(Array.from({ length: HISTORY_MAX + 1 }, (_, i) => e(`p${i}`)))).toBe(false);
    expect(isHistoryList('x')).toBe(false);
  });
});
