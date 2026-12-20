import { describe, expect, it } from 'vitest';
import { cloudAlpha } from './sky.ts';

describe('nuvens ilustrativas', () => {
  it('determinísticas, em [0, 1], com céu aberto e nuvens, e periódicas em x', () => {
    const w = 128, h = 32;
    const a = cloudAlpha(w, h, 7), b = cloudAlpha(w, h, 7);
    expect(a).toEqual(b);
    let min = 1, max = 0, clear = 0;
    for (const v of a) { min = Math.min(min, v); max = Math.max(max, v); if (v === 0) clear++; }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThanOrEqual(1);
    expect(clear / a.length).toBeGreaterThan(0.2); // parte do céu fica limpa
    expect(max).toBeGreaterThan(0.5); // e há nuvens densas
    // costura: a última coluna emenda na primeira sem salto grande
    let seam = 0;
    for (let j = 0; j < h; j++) seam = Math.max(seam, Math.abs(a[j * w + w - 1]! - a[j * w]!));
    expect(seam).toBeLessThan(0.35);
  });
});
