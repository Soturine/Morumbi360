import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { formatBrl, parseBrlToMinor } from './local.ts';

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
  it('propriedade: formatar e reler devolve o mesmo valor', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 99_999_999 }), (minor) => {
      const s = formatBrl(minor).replace(/\u00a0/g, ' ');
      return parseBrlToMinor(s) === minor;
    }));
  });
});
