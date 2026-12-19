import { describe, expect, it } from 'vitest';
import { buildBowlModel, distanceToCurve, evalCurve, tAtPolarAngle, validateVenuePack } from '../src/index.ts';
import { clone, loadPack, loadRaw } from './helpers.ts';

// Conferências cruzadas entre fontes independentes (OSM × ficha/alvará × SPFC 2025). Se uma regeneração
// dos dados quebrar uma delas, a fidelidade piorou ou uma fonte mudou: investigar, não ajustar o teste.
const pack = loadPack('morumbi');
const track = pack.bowl.track!;
const perimeter = (c: typeof track.inner) => {
  let L = 0, prev = evalCurve(c, 0);
  for (let i = 1; i <= 4000; i++) { const q = evalCurve(c, i / 4000); L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
  return L;
};
const widthAt = (phiDeg: number) => distanceToCurve(track.outer, evalCurve(track.inner, tAtPolarAngle(track.inner, (phiDeg * Math.PI) / 180)), 2048).distance;

describe('pista: OSM (reconstruído) × ficha (documentado)', () => {
  it("perímetro interno OSM ≈ 450 m da ficha ('Pista de atletismo de 450m'), erro < 1%", () => {
    expect(Math.abs(perimeter(track.inner) - 450) / 450).toBeLessThan(0.01);
  });
  it("'quatro raias contínuas e oito na reta principal': lado oeste comporta 8 raias, o leste só 4", () => {
    for (const phi of [250, 270, 290]) expect(widthAt(phi)).toBeGreaterThan(8 * 1.22 - 1);
    for (const phi of [70, 90, 110]) {
      expect(widthAt(phi)).toBeGreaterThan(4 * 1.22);
      expect(widthAt(phi)).toBeLessThan(8 * 1.22 - 2);
    }
  });
  it('linhas de raia: 1–4 contínuas; 5–8 só na reta oeste', () => {
    const lanes = pack.features.filter((f) => f.kind === 'track-decoration' && f.id.startsWith('raia-'));
    for (let k = 1; k <= 8; k++) expect(lanes.some((f) => f.id === `raia-${k}`), `raia-${k}`).toBe(true);
    for (const f of lanes) {
      if (f.kind !== 'track-decoration') continue;
      const k = Number(f.id.split('-')[1]);
      if (k > 4) expect(f.pathXZ.every(([x]) => x < -40), f.id).toBe(true);
    }
  });
});

describe('cores antigas × lados (alvará × SPFC 2025 × site comunitário)', () => {
  const sectors = pack.layouts[0]!.sectors;
  const sideOf = (alias: string) => sectors.find((s) => s.historicalAliases.some((a) => a.toLowerCase().includes(alias)))?.cardinal;
  it('azul = Leste, vermelho = Oeste, laranja = Norte, amarelo = Sul (coerente com as tribunas)', () => {
    expect(sideOf('azul')).toBe('L');
    expect(sideOf('vermelh')).toBe('O');
    expect(sideOf('laranja')).toBe('N');
    expect(sideOf('amarel')).toBe('S');
    const trib = (p: string) => pack.features.find((f) => f.kind === 'tribune' && f.purpose === p);
    const angle = (p: string) => { const f = trib(p); return f && f.kind === 'tribune' ? f.angleDeg : NaN; };
    // imprensa: 'ala Leste do anel intermediário' (SPFC 2025) e 'Cabines setor azul' (alvará)
    expect(angle('press')).toBeGreaterThan(45);
    expect(angle('press')).toBeLessThan(135);
    // 'Tribunas setor vermelho' (alvará) e cobertura vermelha na lateral oeste (foto aérea)
    expect(angle('authorities')).toBeGreaterThan(225);
    expect(angle('authorities')).toBeLessThan(315);
  });
  it('capacidades do superior por setor somam a capacidade documentada do nível (37.539)', () => {
    const sup = sectors.filter((s) => s.levelId === 'superior' && s.documentedCapacity);
    const total = sup.reduce((s, x) => s + x.documentedCapacity!.value, 0);
    const level = pack.layouts[0]!.levels.find((l) => l.id === 'superior')!;
    expect(total).toBe(level.documentedCapacity!.value);
  });
  it('setor de capacidade compartilhada precisa existir', () => {
    const p = clone(loadRaw('morumbi')) as any;
    p.layouts[0].sectors.find((s: any) => s.id === 'arq-oeste').documentedCapacity.sharedWith = ['nao-existe'];
    expect(validateVenuePack(p).issues.some((i) => i.level === 'error' && i.message.includes('compartilhada'))).toBe(true);
  });
});

describe('tribunas', () => {
  const model = buildBowlModel(pack);
  it('ficam no fundo do intermediário, abaixo da laje do superior, e citam fontes existentes', () => {
    const tr = pack.features.filter((f) => f.kind === 'tribune');
    expect(tr).toHaveLength(2);
    for (const f of tr) {
      if (f.kind !== 'tribune') continue;
      const lv = model.levelById('intermediario')!.profile;
      const back = lv.startOffsetM + lv.rows * lv.treadM;
      expect(f.offsetM + f.depthM / 2).toBeCloseTo(back, 1);
      expect(f.topHeightM - f.bottomHeightM).toBeGreaterThan(2);
      expect(f.existenceEvidence.confidence).toBe('DOCUMENTED');
      expect(f.geometryEvidence.confidence).toBe('ESTIMATED');
    }
  });
  it('nível inexistente e alturas invertidas são rejeitados', () => {
    const p = clone(loadRaw('morumbi')) as any;
    const t = p.features.find((f: any) => f.kind === 'tribune');
    t.levelId = 'x';
    t.topHeightM = t.bottomHeightM - 1;
    const msgs = validateVenuePack(p).issues.filter((i) => i.level === 'error').map((i) => i.message);
    expect(msgs.some((m) => m.includes('nível desconhecido'))).toBe(true);
    expect(msgs.some((m) => m.includes('topHeightM'))).toBe(true);
  });
});
