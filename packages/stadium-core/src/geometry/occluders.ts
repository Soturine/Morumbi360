import type { VenueFeature, VenuePack } from '../contracts.ts';
import type { Vec2, Vec3 } from '../math.ts';
import { type BowlModel, buildTierMesh, OCC_TAG_LABEL, type TriMesh } from './bowl.ts';
import { evalCurve, outwardNormal, tAtPolarAngle } from './curve.ts';

/**
 * Obstáculos físicos fora das arquibancadas (bancos, placas, telões, treliças…), como malhas simples para a análise de
 * visão. As medidas vêm do venue pack; aqui só se escolhe a forma. Vidro (tribunas e camarotes) e treliças vazadas
 * não entram.
 *
 * Dois grupos, porque um deles é montado só em dia de jogo:
 *  - `fixed`: sempre no estádio;
 *  - `matchday`: placas móveis à beira do campo.
 */
export const FEATURE_TAG = { bench: 6, board: 7, videoBoard: 8, rig: 9, pole: 10, ribbon: 11, plaque: 12 } as const;
Object.assign(OCC_TAG_LABEL, {
  6: 'bancos de reservas',
  7: 'placas à beira do campo',
  8: 'telão',
  9: 'mastros dos refletores',
  10: 'postes',
  11: 'anel de LED',
  12: 'placa em relevo',
});

/** Altura típica de uma cobertura de banco quando o pack não traz a medida. */
const DEFAULT_BENCH_ROOF_M = 1.8;
/** Altura da cobertura do banco acima do gramado (a mesma usada no desenho 3D). */
export const benchRoofM = (f: { readonly roofHeightM?: number | undefined }) => f.roofHeightM ?? DEFAULT_BENCH_ROOF_M;

class Soup {
  private readonly p: number[] = [];
  private readonly i: number[] = [];
  private readonly t: number[] = [];
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, tag: number) {
    const k = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    this.t.push(tag, tag);
  }
  /** Prisma vertical fechado: contorno em planta (qualquer sentido) entre duas alturas. */
  prism(plan: readonly Vec2[], y0: number, y1: number, tag: number) {
    plan.forEach(([x, z], k) => {
      const [u, w] = plan[(k + 1) % plan.length]!;
      this.quad([x, y0, z], [u, y0, w], [u, y1, w], [x, y1, z], tag);
    });
    for (const y of [y0, y1]) for (let k = 1; k + 1 < plan.length; k += 2) {
      const [a, b, c, d] = [plan[0]!, plan[k]!, plan[k + 1]!, plan[Math.min(k + 2, plan.length - 1)]!];
      this.quad([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]], tag);
    }
  }
  /** Caixa vertical ao longo do segmento a→b, com `width` de espessura. */
  bar(a: Vec2, b: Vec2, width: number, y0: number, y1: number, tag: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / l) * (width / 2), nz = ((b[0] - a[0]) / l) * (width / 2);
    this.prism([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], y0, y1, tag);
  }
  mesh(): TriMesh {
    return { positions: new Float32Array(this.p), indices: new Uint32Array(this.i), triTags: new Uint8Array(this.t) };
  }
}

function add(s: Soup, f: VenueFeature, model: BowlModel) {
  switch (f.kind) {
    case 'bench': {
      // volume cheio até a cobertura: fundo e gente sentada tapam a vista, mesmo com partes de vidro
      const [x, z] = f.centerXZ;
      s.bar([x, z - f.lengthM / 2], [x, z + f.lengthM / 2], f.depthM, 0, benchRoofM(f), FEATURE_TAG.bench);
      return;
    }
    case 'ad-boards':
      for (const [a, b] of f.segmentsXZ) s.bar(a, b, 0.25, f.baseHeightM, f.baseHeightM + f.heightM, FEATURE_TAG.board);
      return;
    case 'video-board': {
      const [x, z] = f.centerXZ;
      const l = Math.hypot(x, z) || 1, tx = -z / l, tz = x / l, h = f.widthM / 2;
      s.bar([x - tx * h, z - tz * h], [x + tx * h, z + tz * h], 0.9, f.baseHeightM, f.baseHeightM + f.heightM, FEATURE_TAG.videoBoard);
      return;
    }
    case 'light-rig': {
      // só os mastros: a treliça é vazada, fica acima de qualquer linha de visão e deixa passar quase todo o sol
      for (const [x, z] of f.mastsXZ) {
        const l = Math.hypot(x, z) || 1;
        for (const o of [-1.6, 1.6]) {
          const cx = x - (z / l) * o, cz = z + (x / l) * o;
          s.bar([cx - 0.55, cz], [cx + 0.55, cz], 1.1, 0, f.heightM + 2, FEATURE_TAG.rig);
        }
      }
      return;
    }
    case 'pole-set':
      for (const [x, z] of f.positionsXZ) s.bar([x - f.radiusM, z], [x + f.radiusM, z], 2 * f.radiusM, 0, f.topHeightM, FEATURE_TAG.pole);
      return;
    case 'led-ribbon': {
      if (!model.levelById(f.levelId)) return;
      const curve = model.curveFor(f.levelId).curve;
      const [a0, a1] = f.angularRangeDeg;
      let t0 = 0, t1 = 1;
      if (Math.abs(a1 - a0) < 360) {
        t0 = tAtPolarAngle(curve, (a1 * Math.PI) / 180);
        t1 = tAtPolarAngle(curve, (a0 * Math.PI) / 180);
        if (t1 < t0) t1 += 1;
      }
      const n = 180;
      const at = (k: number): Vec2 => {
        const t = (t0 + ((t1 - t0) * k) / n) % 1;
        const p = evalCurve(curve, t), nn = outwardNormal(curve, t);
        return [p[0] + nn[0] * f.offsetM, p[1] + nn[1] * f.offsetM];
      };
      for (let k = 0; k < n; k++) {
        const a = at(k), b = at(k + 1);
        s.quad([a[0], f.bottomHeightM, a[1]], [b[0], f.bottomHeightM, b[1]], [b[0], f.topHeightM, b[1]], [a[0], f.topHeightM, a[1]], FEATURE_TAG.ribbon);
      }
      return;
    }
    case 'emblem': {
      const [x, z] = f.centerXZ, r = Math.max(f.widthM, f.depthM) / 2;
      s.prism([[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], 0, 0.4, FEATURE_TAG.plaque);
      return;
    }
    default: // pinturas e raias não têm altura; tribunas e camarotes têm frente de vidro; rampas ficam abaixo do piso
  }
}

export interface FeatureOccluders {
  readonly fixed: TriMesh;
  readonly matchday: TriMesh;
}

export function buildFeatureOccluders(pack: VenuePack, model: BowlModel, only?: ReadonlySet<VenueFeature['kind']>): FeatureOccluders {
  const fixed = new Soup(), matchday = new Soup();
  for (const f of pack.features) if (!only || only.has(f.kind)) add(f.kind === 'ad-boards' ? matchday : fixed, f, model);
  return { fixed: fixed.mesh(), matchday: matchday.mesh() };
}

/** Une malhas preservando as etiquetas dos triângulos. */
export function mergeTriMeshes(...ms: readonly TriMesh[]): TriMesh {
  const positions = new Float32Array(ms.reduce((n, m) => n + m.positions.length, 0));
  const indices = new Uint32Array(ms.reduce((n, m) => n + m.indices.length, 0));
  const triTags = new Uint8Array(ms.reduce((n, m) => n + m.triTags.length, 0));
  let p = 0, i = 0, t = 0;
  for (const m of ms) {
    positions.set(m.positions, p);
    for (let k = 0; k < m.indices.length; k++) indices[i + k] = m.indices[k]! + p / 3;
    triTags.set(m.triTags, t);
    p += m.positions.length;
    i += m.indices.length;
    t += m.triTags.length;
  }
  return { positions, indices, triTags };
}

/**
 * O mesmo pack com a arquibancada inteira mais baixa ou mais alta (`sign` −1 ou +1) pela incerteza do perfil do nível de
 * quem olha, para saber quanto a visibilidade muda. O conjunto se move junto, mantendo os vãos entre os anéis: mover um
 * nível só punha a laje de cima na frente dos olhos de quem está embaixo, o que o estádio real não permite. O anel de
 * LED, preso ao nível dele por altura absoluta, acompanha; o que nasce do chão fica no lugar. Por isso a faixa NÃO cobre erro no vão entre níveis. Não é um intervalo estatístico: é a sensibilidade a um único parâmetro.
 * Retorna null se o nível não informa incerteza.
 */
export function shiftProfile(pack: VenuePack, levelId: string, sign: -1 | 1): VenuePack | null {
  const moved = new Map<string, number>();
  const layouts = pack.layouts.map((l) => {
    const u = l.levels.find((lv) => lv.id === levelId)?.profile.evidence.uncertaintyM;
    if (!u) return l;
    return {
      ...l,
      levels: l.levels.map((lv) => {
        const startHeightM = Math.max(0, lv.profile.startHeightM + sign * u);
        moved.set(lv.id, startHeightM - lv.profile.startHeightM);
        return { ...lv, profile: { ...lv.profile, startHeightM } };
      }),
    };
  });
  if (!moved.size) return null;
  const features = pack.features.map((f) => {
    const d = f.kind === 'led-ribbon' ? moved.get(f.levelId) : undefined;
    return f.kind === 'led-ribbon' && d ? { ...f, bottomHeightM: f.bottomHeightM + d, topHeightM: f.topHeightM + d } : f;
  });
  return { ...pack, layouts, features };
}

/**
 * Malhas usadas na análise de visão e sombra. `structure` é o que está sempre no estádio (arquibancadas + obstáculos
 * fixos); `matchday` acrescenta as placas de dia de jogo (igual a `structure` se o pack não tem placas).
 */
export function buildOcclusionMeshes(model: BowlModel, angularSamples = 256): { structure: TriMesh; matchday: TriMesh } {
  const tiers = buildTierMesh(model, angularSamples);
  const f = buildFeatureOccluders(model.pack, model);
  const structure = f.fixed.indices.length ? mergeTriMeshes(tiers, f.fixed) : tiers;
  return { structure, matchday: f.matchday.indices.length ? mergeTriMeshes(structure, f.matchday) : structure };
}
