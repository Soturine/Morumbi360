import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  buildBowlModel, editLevelProfile, EDIT_METHOD, HISTORY_LIMIT, importVenuePack, PROFILE_FIELDS, pushHistory, redo, startHistory, undo, validateVenuePack,
  type ProfileField, type ProfilePatch,
} from '../src/index.ts';
import { loadPack } from './helpers.ts';

const pack = loadPack('morumbi');
const layoutId = pack.defaultLayoutId;
const level = (p: typeof pack, id: string) => p.layouts.find((l) => l.id === layoutId)!.levels.find((l) => l.id === id)!;

describe('edição de perfil', () => {
  it('muda só o nível pedido, não toca no pack original e troca a evidência por uma sem fonte', () => {
    const before = JSON.stringify(pack);
    const p = editLevelProfile(pack, layoutId, 'superior', { startHeightM: 13, riserM: 0.5 });
    expect(JSON.stringify(pack)).toBe(before);
    expect(level(p, 'superior').profile).toMatchObject({ startHeightM: 13, riserM: 0.5, rows: level(pack, 'superior').profile.rows });
    expect(level(p, 'superior').profile.evidence).toEqual({ confidence: 'UNKNOWN', sourceIds: [], method: EDIT_METHOD });
    expect(level(p, 'terreo')).toBe(level(pack, 'terreo'));
  });
  it('num estádio fictício o valor continua marcado como SYNTHETIC, e o pack segue válido', () => {
    const s = loadPack('synthetic-oval'), id = s.layouts[0]!.levels[0]!.id;
    const p = editLevelProfile(s, s.defaultLayoutId, id, { rows: 7 });
    expect(p.layouts[0]!.levels[0]!.profile.evidence.confidence).toBe('SYNTHETIC');
    expect(validateVenuePack(p).pack).not.toBeNull();
  });
  it('digitar o mesmo valor mantém a evidência original', () => {
    const pr = level(pack, 'superior').profile;
    expect(level(editLevelProfile(pack, layoutId, 'superior', { rows: pr.rows }), 'superior').profile).toBe(pr);
  });
  it('recusa valor fora do limite, fração em fileiras, campo e nível desconhecidos', () => {
    for (const bad of [{ rows: 0 }, { rows: 2.5 }, { treadM: 5 }, { riserM: -0.1 }, { startHeightM: Number.NaN }, { evidence: 1 } as ProfilePatch]) {
      expect(() => editLevelProfile(pack, layoutId, 'superior', bad)).toThrow(RangeError);
    }
    expect(() => editLevelProfile(pack, layoutId, 'nada', { rows: 3 })).toThrow(RangeError);
  });
  it('qualquer edição dentro dos limites gera um pack que valida, sobrevive a exportar e importar, e vira geometria', async () => {
    const field = (k: ProfileField) => (k === 'rows' ? fc.integer({ min: PROFILE_FIELDS.rows.min, max: PROFILE_FIELDS.rows.max }) : fc.double({ min: PROFILE_FIELDS[k].min, max: PROFILE_FIELDS[k].max, noNaN: true }));
    const patch = fc.record({ startHeightM: field('startHeightM'), startOffsetM: field('startOffsetM'), rows: field('rows'), treadM: field('treadM'), riserM: field('riserM'), frontWallM: field('frontWallM') }, { requiredKeys: [] });
    await fc.assert(fc.property(patch, fc.constantFrom('terreo', 'intermediario', 'superior'), (x, id) => {
      const p = editLevelProfile(pack, layoutId, id, x as ProfilePatch);
      expect(validateVenuePack(p).issues.filter((i) => i.level === 'error')).toEqual([]);
      const r = importVenuePack(JSON.stringify(p));
      expect(r.ok && r.pack.layouts).toEqual(JSON.parse(JSON.stringify(p.layouts)));
      expect(buildBowlModel(p).levelById(id)!.profile.rows).toBe(level(p, id).profile.rows);
    }), { numRuns: 25 });
  });
});

describe('histórico de edição', () => {
  it('desfazer e refazer são inversos; editar depois de desfazer descarta o futuro', () => {
    let h = startHistory(0);
    for (const n of [1, 2, 3]) h = pushHistory(h, n);
    h = undo(undo(h));
    expect(h.now).toBe(1);
    expect(redo(h).now).toBe(2);
    h = pushHistory(h, 9);
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
    expect(undo(undo(undo(h))).now).toBe(0);
  });
  it('valor igual não entra no histórico, e o tamanho é limitado', () => {
    let h = startHistory(0);
    expect(pushHistory(h, 0)).toBe(h);
    for (let n = 1; n <= HISTORY_LIMIT + 10; n++) h = pushHistory(h, n);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]).toBe(10);
  });
});
