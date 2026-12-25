/**
 * Edição de medidas de um venue pack (M12). Só muda o perfil dos degraus; contornos, setores e fatos continuam como
 * estão. O nível editado perde a evidência original: um valor digitado à mão não pode herdar "medido no LiDAR".
 */
import type { Level, TierProfile, VenuePack } from '../contracts.ts';

export type ProfileField = 'startHeightM' | 'startOffsetM' | 'rows' | 'treadM' | 'riserM' | 'frontWallM';
export type ProfilePatch = Partial<Record<ProfileField, number>>;

/** Limites da edição: mais estreitos que os do schema, para o resultado ainda ser uma arquibancada. */
export const PROFILE_FIELDS: Readonly<Record<ProfileField, { readonly min: number; readonly max: number; readonly step: number }>> = {
  startHeightM: { min: 0, max: 60, step: 0.1 },
  startOffsetM: { min: -10, max: 80, step: 0.1 },
  rows: { min: 1, max: 80, step: 1 },
  treadM: { min: 0.6, max: 1.5, step: 0.01 },
  riserM: { min: 0, max: 0.8, step: 0.01 },
  frontWallM: { min: 0, max: 3, step: 0.1 },
};

export const EDIT_METHOD = 'Valor digitado à mão no editor do app, sem fonte.';

/** Pack com o perfil de um nível alterado. Valores fora do limite são recusados com RangeError. */
export function editLevelProfile(pack: VenuePack, layoutId: string, levelId: string, patch: ProfilePatch): VenuePack {
  for (const [k, v] of Object.entries(patch) as [ProfileField, number][]) {
    const f = PROFILE_FIELDS[k];
    if (!f) throw new RangeError(`campo não editável: ${k}`);
    if (!Number.isFinite(v) || v < f.min || v > f.max) throw new RangeError(`${k} fora de ${f.min} a ${f.max}`);
    if (k === 'rows' && !Number.isInteger(v)) throw new RangeError('rows precisa ser inteiro');
  }
  let found = false;
  const layouts = pack.layouts.map((l) => {
    if (l.id !== layoutId) return l;
    const levels = l.levels.map((lv): Level => {
      if (lv.id !== levelId) return lv;
      found = true;
      const changed = (Object.keys(patch) as ProfileField[]).some((k) => patch[k] !== lv.profile[k]);
      if (!changed) return lv;
      const profile: TierProfile = { ...lv.profile, ...patch, evidence: { confidence: pack.kind === 'synthetic' ? 'SYNTHETIC' : 'UNKNOWN', sourceIds: [], method: EDIT_METHOD } };
      return { ...lv, profile };
    });
    const rows = levels.find((x) => x.id === levelId)?.profile.rows ?? 0;
    // setor limitado a certas fileiras não pode apontar para fileira que deixou de existir
    const sectors = l.sectors.map((s) => (s.levelId === levelId && s.rowRange && s.rowRange[1] > rows ? { ...s, rowRange: [Math.min(s.rowRange[0], rows), rows] as [number, number] } : s));
    return { ...l, levels, sectors };
  });
  if (!found) throw new RangeError(`nível inexistente: ${layoutId}/${levelId}`);
  return { ...pack, layouts };
}

/** Histórico de edição imutável, com desfazer e refazer. */
export interface EditHistory<T> { readonly past: readonly T[]; readonly now: T; readonly future: readonly T[] }
export const HISTORY_LIMIT = 50;
export const startHistory = <T>(now: T): EditHistory<T> => ({ past: [], now, future: [] });
export const pushHistory = <T>(h: EditHistory<T>, next: T): EditHistory<T> => (next === h.now ? h : { past: [...h.past, h.now].slice(-HISTORY_LIMIT), now: next, future: [] });
export const undo = <T>(h: EditHistory<T>): EditHistory<T> => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1]!, future: [h.now, ...h.future] } : h);
export const redo = <T>(h: EditHistory<T>): EditHistory<T> => (h.future.length ? { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1) } : h);
