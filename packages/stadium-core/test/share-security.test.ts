import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { decodeShare, encodeShare } from '../src/planning/share.ts';

const current = { venue: 'morumbi', pack: '0.6.0', layouts: ['futebol'] };
/** Caracteres que um link forjado pode tentar fazer aparecer no aviso. */
const SAFE_ECHO = /^[\p{L}\p{N}\s.,;:()°–\-/]*$/u;

describe('revisão de segurança das entradas — links compartilháveis', () => {
  it('versão estranha não é ecoada no aviso (antes: até 500 caracteres do link iam para a tela)', () => {
    const r = decodeShare('#v=Clique%20em%20evil.example%20para%20continuar', current);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe('Versão de link não suportada.');
      expect(r.error).not.toContain('evil');
    }
    const r2 = decodeShare('#v=2', current);
    expect(!r2.ok && r2.error).toBe('Versão de link não suportada (2).');
  });

  it('propriedade: decodeShare nunca lança, e avisos não carregam texto livre do link', async () => {
    await fc.assert(fc.property(fc.string({ maxLength: 600 }), (s) => {
      const r = decodeShare(s, current);
      const msgs = r.ok ? r.warnings : [r.error];
      for (const m of msgs) {
        expect(m.length).toBeLessThan(200);
        expect(m).toMatch(SAFE_ECHO);
        expect(m).not.toMatch(/[<>"'`]/);
      }
    }), { numRuns: 2000 });
  });

  it('propriedade: campos forjados com chaves arbitrárias só produzem estado nos formatos esperados', async () => {
    const field = fc.oneof(fc.string({ maxLength: 40 }), fc.constantFrom('constructor', '__proto__', 'toString', '1e9', 'NaN', '-1', '90', 'seated'));
    await fc.assert(fc.property(field, field, field, field, (pos, post, fov, t) => {
      const q = new URLSearchParams({ v: '1', venue: 'morumbi', pack: '0.6.0', layout: 'futebol', pos, post, fov, t });
      const r = decodeShare(`#${q}`, current);
      if (!r.ok) return;
      const st = r.state;
      if (st.pos !== undefined) expect(st.pos).toMatch(/^[a-z0-9.-]{1,64}$/);
      if (st.posture !== undefined) expect(['seated', 'standing']).toContain(st.posture);
      if (st.fov !== undefined) expect(st.fov >= 30 && st.fov <= 90).toBe(true);
      if (st.when !== undefined) expect(st.when).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
      expect(Object.keys(st).every((k) => ['venue', 'pack', 'layout', 'pos', 'cmp', 'posture', 'fov', 'when'].includes(k))).toBe(true);
    }), { numRuns: 1000 });
  });

  it('ida e volta: o que o app codifica, o app decodifica igual', () => {
    const s = { venue: 'morumbi', pack: '0.6.0', layout: 'futebol', pos: 'v1.inferior.r12.t0.25', posture: 'standing' as const, fov: 60, when: '2026-12-20T21:30' };
    const r = decodeShare(`#${encodeShare(s)}`, current);
    expect(r.ok && r.state).toEqual(s);
  });
});

describe('revisão de segurança das entradas — links do venue pack', () => {
  it('só https passa; javascript:, data:, http: e lixo são recusados', async () => {
    const { HttpsUrl } = await import('../src/contracts.ts');
    expect(HttpsUrl.safeParse('https://www.saopaulofc.net/').success).toBe(true);
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'http://exemplo.com', 'vbscript:x', 'ftp://x', '//x.com', 'não é url']) {
      expect(HttpsUrl.safeParse(bad).success).toBe(false);
    }
  });
  it('os packs do repositório continuam válidos com a regra nova', async () => {
    const { validateVenuePack } = await import('../src/index.ts');
    const fs = await import('node:fs');
    for (const v of ['morumbi', 'synthetic-oval']) {
      const raw: unknown = JSON.parse(fs.readFileSync(new URL(`../../../venues/${v}/venue.json`, import.meta.url), 'utf8'));
      expect(validateVenuePack(raw).pack, v).toBeTruthy();
    }
  });
});
