import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  isUserPrice, parseBrlToMinor, PRICE_MAX_MINOR, readList, sanitizeSettings, isFavorite, isHistoryEntry, writeJson,
} from './local.ts';
import { venueIdFromLocation } from '../data/venues.ts';

/** localStorage mínimo em memória (o ambiente de teste é Node). */
function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  };
}

const g = globalThis as { localStorage?: Storage | undefined };
let saved: Storage | undefined;
beforeEach(() => { saved = g.localStorage; g.localStorage = fakeStorage(); });
afterEach(() => { g.localStorage = saved; });

const price = (sectorId: string, amountMinor: number) => ({ sectorId, amountMinor, note: 'informado pelo usuário', enteredAt: '2026-12-20T10:00:00.000Z' });

describe('revisão de segurança das entradas — armazenamento local', () => {
  it('preço alto aceito pela tela também é aceito na leitura (antes: R$ 100.000,00 apagava todos os preços)', () => {
    const top = parseBrlToMinor('999.999,99')!;
    expect(top).toBe(PRICE_MAX_MINOR);
    expect(isUserPrice(price('a', top))).toBe(true);
    expect(isUserPrice(price('a', parseBrlToMinor('150.000')!))).toBe(true);
    expect(isUserPrice(price('a', PRICE_MAX_MINOR + 1))).toBe(false);
  });

  it('propriedade: todo valor que parseBrlToMinor aceita passa na validação de leitura', async () => {
    await fc.assert(fc.property(fc.integer({ min: 0, max: 999_999 }), fc.integer({ min: 0, max: 99 }), (reais, cent) => {
      const s = `${reais.toLocaleString('pt-BR')},${String(cent).padStart(2, '0')}`;
      const v = parseBrlToMinor(s);
      expect(v).not.toBeNull();
      expect(isUserPrice(price('x', v!))).toBe(true);
    }));
  });

  it('uma entrada corrompida é descartada sozinha; as válidas ficam', () => {
    writeJson('prices', [price('a', 1000), { sectorId: 'b', amountMinor: 'mil' }, null, 7, price('c', 2000)]);
    expect(readList('prices', isUserPrice, 200).map((p) => p.sectorId)).toEqual(['a', 'c']);
  });

  it('lista que não é array, JSON quebrado ou texto enorme vira lista vazia, sem exceção', () => {
    g.localStorage!.setItem('m360:v1:favorites', '{"positionId":"x"}');
    expect(readList('favorites', isFavorite, 200)).toEqual([]);
    g.localStorage!.setItem('m360:v1:favorites', '[{"positionId":');
    expect(readList('favorites', isFavorite, 200)).toEqual([]);
    g.localStorage!.setItem('m360:v1:favorites', `["${'x'.repeat(70_000)}"]`);
    expect(readList('favorites', isFavorite, 200)).toEqual([]);
  });

  it('respeita o teto de entradas e o tamanho dos textos', () => {
    const e = (i: number) => ({ positionId: `p${i}`, venueId: 'morumbi', label: 'L', viewedAt: '2026-12-20T10:00:00Z' });
    writeJson('history', Array.from({ length: 50 }, (_, i) => e(i)));
    expect(readList('history', isHistoryEntry, 20)).toHaveLength(20);
    expect(isHistoryEntry({ ...e(0), label: 'x'.repeat(201) })).toBe(false);
    expect(isHistoryEntry({ ...e(0), positionId: 'x'.repeat(65) })).toBe(false);
  });

  it('propriedade: readList nunca lança e só devolve entradas válidas, para qualquer JSON guardado', async () => {
    await fc.assert(fc.property(fc.jsonValue(), (v) => {
      g.localStorage!.setItem('m360:v1:prices', JSON.stringify(v));
      const out = readList('prices', isUserPrice, 200);
      expect(out.every(isUserPrice)).toBe(true);
    }));
  });

  it('configurações: campo inválido volta ao padrão sem derrubar os outros', () => {
    const d = { quality: 'media' as const, reducedMotion: false, audioEnabled: false, volume: 0.5, highContrast: false };
    expect(sanitizeSettings({ quality: 'alta', volume: 1e9, highContrast: true, historyEnabled: 'sim' }, d))
      .toEqual({ ...d, quality: 'alta', highContrast: true });
    expect(sanitizeSettings({ volume: Number.NaN, quality: 'ultra' }, d)).toEqual(d);
    expect(sanitizeSettings('lixo', d)).toEqual(d);
    expect(sanitizeSettings({ historyEnabled: true, extra: '<script>' }, d)).toEqual({ ...d, historyEnabled: true });
  });
});

describe('revisão de segurança das entradas — escolha do estádio pela URL', () => {
  it('só aceita venues registrados; chaves do protótipo caem no padrão', () => {
    expect(venueIdFromLocation('?venue=synthetic-oval')).toBe('synthetic-oval');
    for (const bad of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', '', 'MORUMBI', '../x']) {
      expect(venueIdFromLocation(`?venue=${encodeURIComponent(bad)}`)).toBe('morumbi');
    }
    expect(venueIdFromLocation('')).toBe('morumbi');
  });
});
