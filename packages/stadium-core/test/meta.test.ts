import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

// Desde o fast-check 5, `fc.assert` devolve uma Promise: sem `await`, uma propriedade quebrada deixa o teste "aprovado"
// e só aparece como erro solto no fim da execução.
it('todo fc.assert é aguardado', () => {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const files = ['packages', 'apps'].flatMap((d) => readdirSync(root + d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.test.ts') && !f.includes('node_modules')).map((f) => `${root}${d}/${f}`));
  const calls = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').map((l, i) => ({ at: `${f.slice(root.length)}:${i + 1}`, l })).filter((x) => /\bfc\.assert\(/.test(x.l) && !x.at.includes('meta.test')));
  expect(calls.length).toBeGreaterThan(20);
  expect(calls.filter((x) => !/(await|return) fc\.assert\(/.test(x.l)).map((x) => x.at)).toEqual([]);
});
