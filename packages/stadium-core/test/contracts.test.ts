import { describe, expect, it } from 'vitest';
import { arcContains, arcsOverlap, normalizeArc, validateVenuePack } from '../src/index.ts';
import { clone, loadRaw } from './helpers.ts';

const errors = (x: unknown) => validateVenuePack(x).issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('validação do venue pack', () => {
  it('packs versionados são válidos', () => {
    expect(errors(loadRaw('morumbi'))).toEqual([]);
    expect(errors(loadRaw('synthetic-oval'))).toEqual([]);
  });
  it('rejeita JSON não estruturado sem lançar exceção', () => {
    expect(validateVenuePack(null).pack).toBeNull();
    expect(validateVenuePack({ schemaVersion: '9.9.9' }).pack).toBeNull();
  });
  it('rejeita fonte inexistente', () => {
    const p = clone(loadRaw('morumbi')) as any;
    p.facts[0].evidence.sourceIds = ['nao-existe'];
    expect(errors(p).some((m) => m.includes('fonte inexistente'))).toBe(true);
  });
  it('rejeita evidência SYNTHETIC em venue real e real em sintético', () => {
    const p = clone(loadRaw('morumbi')) as any;
    p.facts[0].evidence = { confidence: 'SYNTHETIC', sourceIds: [], method: 'x' };
    expect(errors(p).some((m) => m.includes('venue real'))).toBe(true);
    const s = clone(loadRaw('synthetic-oval')) as any;
    s.geo.evidence = { confidence: 'ESTIMATED', sourceIds: [], method: 'x' };
    expect(errors(s).length).toBeGreaterThan(0);
  });
  it('rejeita IDs duplicados, setor sobreposto e nível inexistente', () => {
    const p = clone(loadRaw('morumbi')) as any;
    const sectors = p.layouts[0].sectors;
    sectors.push({ ...sectors[0] });
    expect(errors(p).some((m) => m.includes('duplicado'))).toBe(true);
    const q = clone(loadRaw('morumbi')) as any;
    q.layouts[0].sectors[0].angularRangeDeg = [300, 60];
    expect(errors(q).some((m) => m.includes('sobreposição'))).toBe(true);
    const r = clone(loadRaw('morumbi')) as any;
    r.layouts[0].sectors[0].levelId = 'subsolo';
    expect(errors(r).some((m) => m.includes('nível inexistente'))).toBe(true);
  });
  it('posição de portão exige evidência conhecida', () => {
    const p = clone(loadRaw('morumbi')) as any;
    const g = p.gates.find((x: any) => !x.positionXZ);
    g.positionXZ = [1, 2];
    expect(errors(p).some((m) => m.includes('UNKNOWN'))).toBe(true);
  });
  it('setor sem geometria precisa ser UNKNOWN', () => {
    const p = clone(loadRaw('morumbi')) as any;
    const s = p.layouts[0].sectors.find((x: any) => x.angularRangeDeg === null);
    s.geometryEvidence = { confidence: 'ESTIMATED', sourceIds: ['osm'], method: 'x' };
    expect(errors(p).some((m) => m.includes('sem geometria'))).toBe(true);
  });
});

describe('arcos angulares', () => {
  it('normaliza e trata a passagem por 0°', () => {
    expect(normalizeArc([323, 37])).toEqual([323, 397]);
    expect(arcContains([323, 37], 0)).toBe(true);
    expect(arcContains([323, 37], 36.9)).toBe(true);
    expect(arcContains([323, 37], 37)).toBe(false);
    expect(arcContains([323, 37], 180)).toBe(false);
  });
  it('arcos adjacentes não se sobrepõem; contidos sim', () => {
    expect(arcsOverlap([323, 37], [37, 143])).toBe(false);
    expect(arcsOverlap([217, 305], [305, 323])).toBe(false);
    expect(arcsOverlap([350, 10], [5, 20])).toBe(true);
    expect(arcsOverlap([0, 360], [100, 101])).toBe(true);
  });
});
