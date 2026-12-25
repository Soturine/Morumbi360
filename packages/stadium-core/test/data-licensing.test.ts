import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Guarda de licença dos dados versionados (auditoria de 2026-12-19, item 9; ADR-022).
// Todo dado gerado que vai para o repositório só pode citar fontes com licença conhecida.
// Os dados GeoSampa (MDT/MDS 2020) têm licença conhecida (CC BY-SA, ADR-028); uma fonte nova sem licença
// explícita faz este teste falhar até ser resolvida.
const root = join(__dirname, '..', '..', '..');
const venues = ['morumbi'];

describe('licença dos dados versionados', () => {
  for (const id of venues) {
    it(`${id}: os arquivos gerados só citam fontes com licença conhecida`, () => {
      const curated = JSON.parse(readFileSync(join(root, 'venues', id, 'curated.json'), 'utf8')) as { sources: { id: string; license: string }[] };
      const unknown = new Set(curated.sources.filter((s) => s.license === 'unknown').map((s) => s.id));
      const used: { where: string; src: string }[] = [];
      const walk = (x: unknown, where: string) => {
        if (Array.isArray(x)) x.forEach((v, i) => walk(v, `${where}[${i}]`));
        else if (x && typeof x === 'object') {
          for (const [k, v] of Object.entries(x)) {
            if (k === 'sourceIds' && Array.isArray(v)) for (const s of v) if (unknown.has(s)) used.push({ where, src: s });
            walk(v, `${where}.${k}`);
          }
        }
      };
      for (const f of ['venue.json', 'context-osm.json', 'context-surface.json']) {
        const p = join(root, 'venues', id, f);
        expect(existsSync(p), `falta ${f}`).toBe(true);
        walk(JSON.parse(readFileSync(p, 'utf8')), f);
      }
      expect(used, `dado versionado derivado de fonte sem licença explícita: ${JSON.stringify(used)}`).toEqual([]);
    });
  }
});
