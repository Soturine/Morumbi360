import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { OCC_TAG_LABEL, UTILITY, recommend } from '@m360/stadium-core';
import { EN, CORE_EN } from './en.ts';
import { coreText } from './core.ts';
import { setLang, t } from './index.ts';

const src = fileURLToPath(new URL('..', import.meta.url));
const files = (d: string): string[] => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : [];
});
const used = new Set(files(src).filter((f) => !f.includes('i18n')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\btx?\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!)));
const fields = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

afterEach(() => setLang('pt'));

describe('idiomas da interface', () => {
  it('toda frase usada no código tem par em inglês', () => {
    expect(used.size).toBeGreaterThan(200);
    expect([...used].filter((k) => !Object.hasOwn(EN, k))).toEqual([]);
  });
  it('os campos {x} são os mesmos nos dois idiomas', () => {
    for (const [pt, en] of Object.entries(EN)) expect(fields(en), pt).toEqual(fields(pt));
  });
  it('não sobra frase em português em texto solto do JSX', () => {
    const loose = files(src).filter((f) => f.endsWith('.tsx')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/>\s*([A-ZÀ-Ú][a-zà-ú]+(?: [a-zà-ú]+)+)[^<>{}]*</g)].map((m) => `${f.slice(src.length)}: ${m[1]}`));
    expect(loose.filter((x) => !/Evidence notes/.test(x))).toEqual([]);
  });
  it('preenche campos e troca de idioma', () => {
    expect(t('Fileira {n}', { n: 7 })).toBe('Fileira 7');
    setLang('en');
    expect(t('Fileira {n}', { n: 7 })).toBe('Row 7');
    expect(t('frase sem par')).toBe('frase sem par');
  });
  it('mensagens do núcleo: obstáculos, critérios e avisos', () => {
    for (const label of Object.values(OCC_TAG_LABEL)) expect(CORE_EN, label).toHaveProperty([label]);
    setLang('en');
    const r = recommend([{ id: 'a', label: 'A', placement: 'lateral', values: { visibility: 1 } }], { weights: { visibility: 1, proximity: 1, centrality: 0, price: 0, shade: 0, height: 0 }, budgetMinor: 1, strictBudget: true, placement: 'any' });
    expect(coreText(r.excluded[0]!.reason)).toBe('price unknown (strict budget)');
    expect(coreText(`${UTILITY.price.label}: desconhecido`)).toBe('Savings: unknown');
    expect(coreText('Este link é de outro estádio (maracana).')).toBe('This link belongs to another stadium (maracana).');
  });
});
