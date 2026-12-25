import type { Layout, Level, Sector, VenuePack } from '../contracts.ts';
import { arcContains } from '../contracts.ts';
import type { Vec2, Vec3 } from '../math.ts';
import {
  type ArcTable,
  type FourierCurve,
  buildArcTable,
  evalCurve,
  outwardNormal,
  tAtArc,
  tAtPolarAngle,
} from './curve.ts';

/** Azimute de campo (graus, 0 = +Z, crescendo para +X) de um ponto do plano. */
export function fieldAngleDeg(p: Vec2): number {
  const d = (Math.atan2(p[0], p[1]) * 180) / Math.PI;
  return (d + 360) % 360;
}

/** Fileira de um nível: deslocamento horizontal a partir da borda interna e altura do piso. */
export interface RowGeom {
  readonly levelId: string;
  readonly row: number; // 1-based
  readonly offsetM: number; // centro do degrau, ao longo da normal externa da borda interna
  readonly floorM: number; // altura do piso do degrau sobre o gramado
}

export function rowGeom(level: Level, row: number): RowGeom {
  const p = level.profile;
  if (!Number.isInteger(row) || row < 1 || row > p.rows) throw new RangeError(`fileira fora do perfil: ${row}`);
  return {
    levelId: level.id,
    row,
    offsetM: p.startOffsetM + (row - 0.5) * p.treadM,
    floorM: p.startHeightM + (row - 1) * p.riserM,
  };
}

export interface Posture {
  readonly kind: 'seated' | 'standing';
  /** Altura dos olhos acima do piso do degrau (m). */
  readonly eyeHeightM: number;
}
export const SEATED: Posture = { kind: 'seated', eyeHeightM: 1.2 };
export const STANDING: Posture = { kind: 'standing', eyeHeightM: 1.6 };

const CELL_M = 4;
const CELL_CLEARANCE_M = 1;

/**
 * Atalho exato para `insideOuter`: divide a área em células e guarda as que ficam inteiras dentro (com ao menos
 * CELL_CLEARANCE_M de folga até o contorno) ou inteiras fora. Perto do contorno devolve null e vale a conta completa.
 */
function classifyCells(poly: readonly Vec2[]): (p: Vec2) => boolean | null {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const nx = Math.ceil((x1 - x0) / CELL_M), nz = Math.ceil((z1 - z0) / CELL_M);
  // distância mínima do centro da célula às arestas para a célula inteira ter folga
  const clear2 = (CELL_M * Math.SQRT1_2 + CELL_CLEARANCE_M) ** 2;
  const cells = new Uint8Array(nx * nz); // 0 = perto do contorno, 1 = dentro, 2 = fora
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const cx = x0 + (i + 0.5) * CELL_M, cz = z0 + (j + 0.5) * CELL_M;
    let near = false;
    for (let k = 0, q = poly[poly.length - 1]!; k < poly.length && !near; q = poly[k++]!) {
      const a = poly[k]!, ex = q[0] - a[0], ez = q[1] - a[1];
      const l2 = ex * ex + ez * ez;
      const u = l2 > 0 ? Math.min(1, Math.max(0, ((cx - a[0]) * ex + (cz - a[1]) * ez) / l2)) : 0;
      const dx = a[0] + u * ex - cx, dz = a[1] + u * ez - cz;
      near = dx * dx + dz * dz <= clear2;
    }
    cells[i * nz + j] = near ? 0 : pointInPolygon([cx, cz], poly) ? 1 : 2;
  }
  return ([x, z]) => {
    const i = Math.floor((x - x0) / CELL_M), j = Math.floor((z - z0) / CELL_M);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return null;
    const c = cells[i * nz + j];
    return c === 0 ? null : c === 1;
  };
}

/**
 * Modelo derivado e determinístico de um layout. Não contém objetos de renderização.
 */
export interface BowlModel {
  readonly pack: VenuePack;
  readonly layout: Layout;
  readonly inner: FourierCurve;
  readonly outer: FourierCurve;
  readonly innerArc: ArcTable;
  readonly outerPolygon: readonly Vec2[];
  readonly levels: readonly Level[];
  readonly sectors: readonly Sector[];
  /** Curva de referência (e tabela de arco) usada pelas fileiras do nível. */
  curveFor(levelId: string): { readonly curve: FourierCurve; readonly arc: ArcTable };
  levelById(id: string): Level | undefined;
  sectorById(id: string): Sector | undefined;
  /** Setor que contém (nível, fileira, ângulo); undefined = região sem setor identificado. */
  sectorAt(levelId: string, row: number, angleDeg: number): Sector | undefined;
  /** Ponto no plano do campo para (nível, fileira, t da borda interna). */
  rowPoint(levelId: string, row: number, t: number): Vec2;
  /** Indica se o ponto está dentro da envoltória externa menos uma margem (m). */
  insideOuter(p: Vec2, marginM?: number): boolean;
}

export function buildBowlModel(pack: VenuePack, layoutId?: string): BowlModel {
  const layout = pack.layouts.find((l) => l.id === (layoutId ?? pack.defaultLayoutId));
  if (!layout) throw new Error(`layout inexistente: ${layoutId}`);
  const inner: FourierCurve = { coeffs: pack.bowl.inner.coeffs };
  const outer: FourierCurve = { coeffs: pack.bowl.outer.coeffs };
  const innerArc = buildArcTable(inner);
  const outerPolygon: Vec2[] = [];
  for (let i = 0; i < 720; i++) outerPolygon.push(evalCurve(outer, i / 720));
  const levels = [...layout.levels].sort((a, b) => a.order - b.order);
  const levelMap = new Map(levels.map((l) => [l.id, l]));
  const sectorMap = new Map(layout.sectors.map((s) => [s.id, s]));
  const innerRef = { curve: inner, arc: innerArc };
  let trackRef: { curve: FourierCurve; arc: ArcTable } | null = null;
  const curveFor = (levelId: string) => {
    const level = levelMap.get(levelId);
    if (!level) throw new Error(`nível inexistente: ${levelId}`);
    if (level.profile.reference === 'track-outer') {
      if (!pack.bowl.track) throw new Error('pista ausente no venue pack');
      if (!trackRef) {
        const c: FourierCurve = { coeffs: pack.bowl.track.outer.coeffs };
        trackRef = { curve: c, arc: buildArcTable(c) };
      }
      return trackRef;
    }
    return innerRef;
  };

  const rowPoint = (levelId: string, row: number, t: number): Vec2 => {
    const level = levelMap.get(levelId)!;
    const ref = curveFor(levelId);
    const g = rowGeom(level, row);
    const p = evalCurve(ref.curve, t);
    const n = outwardNormal(ref.curve, t);
    return [p[0] + n[0] * g.offsetM, p[1] + n[1] * g.offsetM];
  };

  let grid: ReturnType<typeof classifyCells> | null = null;
  const insideOuter = (p: Vec2, marginM = 0): boolean => {
    if (marginM <= CELL_CLEARANCE_M) {
      const known = (grid ??= classifyCells(outerPolygon))(p);
      if (known !== null) return known;
    }
    if (!pointInPolygon(p, outerPolygon)) return false;
    if (marginM <= 0) return true;
    let best = Infinity;
    for (const q of outerPolygon) best = Math.min(best, Math.hypot(q[0] - p[0], q[1] - p[1]));
    return best >= marginM;
  };

  return {
    pack,
    layout,
    inner,
    outer,
    innerArc,
    outerPolygon,
    levels,
    sectors: layout.sectors,
    curveFor,
    levelById: (id) => levelMap.get(id),
    sectorById: (id) => sectorMap.get(id),
    sectorAt(levelId, row, angleDeg) {
      for (const s of layout.sectors) {
        if (s.levelId !== levelId || !s.angularRangeDeg) continue;
        const level = levelMap.get(levelId);
        const rr = s.rowRange ?? [1, level?.profile.rows ?? 0];
        if (row < rr[0] || row > rr[1]) continue;
        if (arcContains(s.angularRangeDeg, angleDeg)) return s;
      }
      return undefined;
    },
    rowPoint,
    insideOuter,
  };
}

export function pointInPolygon(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Posição de observação. `virtual` nunca é um assento comercial numerado. */
export interface ObservationPosition {
  readonly id: string;
  readonly kind: 'virtual' | 'numbered';
  readonly venueId: string;
  readonly layoutId: string;
  readonly levelId: string;
  readonly sectorId: string | null;
  readonly row: number;
  /** Parâmetro na borda interna (identifica o raio do anel). */
  readonly t: number;
  /** Ponto no piso do degrau (frame de campo). */
  readonly floor: Vec3;
  readonly angleDeg: number;
}

const T_QUANT = 100000;

/** ID estável de posição virtual: depende apenas de layout, nível, fileira e t quantizado. */
export function virtualPositionId(levelId: string, row: number, t: number): string {
  const q = Math.round((((t % 1) + 1) % 1) * T_QUANT) % T_QUANT;
  return `v.${levelId}.f${row}.t${q}`;
}

export function parseVirtualPositionId(id: string): { levelId: string; row: number; t: number } | null {
  const m = /^v\.([a-z0-9-]+)\.f(\d{1,3})\.t(\d{1,6})$/.exec(id);
  if (!m) return null;
  const q = Number(m[3]);
  if (q >= T_QUANT) return null;
  return { levelId: m[1]!, row: Number(m[2]), t: q / T_QUANT };
}

export function makePosition(model: BowlModel, levelId: string, row: number, t: number): ObservationPosition {
  const level = model.levelById(levelId);
  if (!level) throw new Error(`nível inexistente: ${levelId}`);
  const tq = (Math.round((((t % 1) + 1) % 1) * T_QUANT) % T_QUANT) / T_QUANT;
  const g = rowGeom(level, row);
  const p = model.rowPoint(levelId, row, tq);
  const angleDeg = fieldAngleDeg(p);
  const sector = model.sectorAt(levelId, row, angleDeg);
  return {
    id: virtualPositionId(levelId, row, tq),
    kind: 'virtual',
    venueId: model.pack.id,
    layoutId: model.layout.id,
    levelId,
    sectorId: sector?.id ?? null,
    row,
    t: tq,
    floor: [p[0], g.floorM, p[1]],
    angleDeg,
  };
}

export function resolvePosition(model: BowlModel, id: string): ObservationPosition | null {
  const parsed = parseVirtualPositionId(id);
  if (!parsed) return null;
  const level = model.levelById(parsed.levelId);
  if (!level || parsed.row > level.profile.rows) return null;
  const pos = makePosition(model, parsed.levelId, parsed.row, parsed.t);
  if (!model.insideOuter([pos.floor[0], pos.floor[2]], 0.3)) return null;
  return pos;
}

/** Faixa de t (borda interna) coberta por um setor, para amostragem. */
export function sectorTRange(model: BowlModel, sector: Sector): [number, number] | null {
  if (!sector.angularRangeDeg) return null;
  const [a, b] = sector.angularRangeDeg;
  // A borda interna é anti-horária no plano x→z (t crescente = ângulo de campo decrescente).
  const ref = model.curveFor(sector.levelId).curve;
  const tStart = tAtPolarAngle(ref, (b * Math.PI) / 180);
  let tEnd = tAtPolarAngle(ref, (a * Math.PI) / 180);
  if (tEnd <= tStart) tEnd += 1;
  return [tStart, tEnd];
}

/**
 * Posições de referência de um setor: fileiras representativas × pontos ao longo do arco.
 * São pontos de observação virtuais para comparação, não inventário de assentos.
 */
export function sectorReferencePositions(model: BowlModel, sector: Sector, spacingM = 14): ObservationPosition[] {
  const level = model.levelById(sector.levelId);
  const range = sectorTRange(model, sector);
  if (!level || !range) return [];
  const rr = sector.rowRange ?? [1, level.profile.rows];
  const rowsSet = new Set<number>();
  for (const f of [0, 0.25, 0.5, 0.75, 1]) rowsSet.add(Math.round(rr[0] + f * (rr[1] - rr[0])));
  const rows = [...rowsSet].sort((a, b) => a - b);
  const arc = model.curveFor(sector.levelId).arc;
  const L = arc.length;
  const s0 = sToArc(arc, range[0]);
  let s1 = sToArc(arc, range[1] % 1);
  if (s1 <= s0) s1 += L;
  const span = s1 - s0;
  const k = Math.max(1, Math.round(span / spacingM));
  const out: ObservationPosition[] = [];
  for (const row of rows) {
    for (let i = 0; i < k; i++) {
      const s = s0 + ((i + 0.5) / k) * span;
      const t = tAtArc(arc, s);
      const pos = makePosition(model, level.id, row, t);
      if (pos.sectorId !== sector.id) continue; // borda do setor pode cair fora após quantização
      if (!model.insideOuter([pos.floor[0], pos.floor[2]], 0.3)) continue;
      out.push(pos);
    }
  }
  return out;
}

function sToArc(table: ArcTable, t: number): number {
  // inversa de tAtArc por busca binária na tabela t (monótona)
  let lo = 0;
  let hi = table.t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table.t[mid]! <= t) lo = mid;
    else hi = mid;
  }
  const f = (t - table.t[lo]!) / (table.t[hi]! - table.t[lo]! || 1);
  return table.s[lo]! + f * (table.s[hi]! - table.s[lo]!);
}

/** Instâncias visuais de assentos/posições: SoA compacta para o renderer. */
export interface VisualSeats {
  readonly count: number;
  /** x, y(piso), z por instância. */
  readonly positions: Float32Array;
  /** Ângulo de yaw (rad) para olhar para o centro do campo ao longo da normal. */
  readonly yaw: Float32Array;
  readonly levelIndex: Uint8Array;
  readonly row: Uint16Array;
  readonly t: Float32Array;
  /** Índice do setor em layout.sectors, ou 65535 = sem setor. */
  readonly sectorIndex: Uint16Array;
}

export const NO_SECTOR = 65535;

/**
 * Gera instâncias visuais por comprimento de arco ao longo de cada fileira.
 * A contagem resultante NÃO é capacidade: depende de espaçamento visual estimado.
 */
export function generateVisualSeats(model: BowlModel, opts: { aisleEveryM?: number; aisleWidthM?: number } = {}): VisualSeats {
  const aisleEvery = opts.aisleEveryM ?? 14;
  const aisleWidth = opts.aisleWidthM ?? 1.2;
  const pos: number[] = [];
  const yaw: number[] = [];
  const lvl: number[] = [];
  const rowA: number[] = [];
  const tA: number[] = [];
  const sec: number[] = [];
  const sectorIndex = new Map(model.sectors.map((s, i) => [s.id, i]));
  model.levels.forEach((level, li) => {
    const pitch = level.profile.visualSeatPitchM;
    const ref = model.curveFor(level.id);
    for (let row = 1; row <= level.profile.rows; row++) {
      const g = rowGeom(level, row);
      // comprimento da fileira deslocada ≈ L_ref + 2π·offset (curva convexa)
      const L = ref.arc.length + 2 * Math.PI * g.offsetM;
      const scale = ref.arc.length / L;
      let s = 0;
      while (s < L) {
        const inAisle = s % aisleEvery > aisleEvery - aisleWidth;
        if (!inAisle) {
          const t = tAtArc(ref.arc, s * scale);
          // o mesmo que model.rowPoint, mas aproveitando a normal (são dezenas de milhares de lugares)
          const c = evalCurve(ref.curve, t), n = outwardNormal(ref.curve, t);
          const p: Vec2 = [c[0] + n[0] * g.offsetM, c[1] + n[1] * g.offsetM];
          if (model.insideOuter(p, 0.5)) {
            const angle = fieldAngleDeg(p);
            const sector = model.sectorAt(level.id, row, angle);
            pos.push(p[0], g.floorM, p[1]);
            yaw.push(Math.atan2(-n[0], -n[1]));
            lvl.push(li);
            rowA.push(row);
            tA.push(t);
            sec.push(sector ? sectorIndex.get(sector.id)! : NO_SECTOR);
          }
        }
        s += pitch;
      }
    }
  });
  return {
    count: lvl.length,
    positions: new Float32Array(pos),
    yaw: new Float32Array(yaw),
    levelIndex: new Uint8Array(lvl),
    row: new Uint16Array(rowA),
    t: new Float32Array(tA),
    sectorIndex: new Uint16Array(sec),
  };
}

/** Malha indexada (frame de campo). Usada para oclusão e para o concreto renderizado. */
export interface TriMesh {
  readonly positions: Float32Array; // xyz
  readonly indices: Uint32Array;
  /** Tag por triângulo (para diagnóstico de obstrução). */
  readonly triTags: Uint8Array;
}

export const OCC_TAG = { tier: 1, frontWall: 2, slab: 3, facade: 4, backWall: 5 } as const;
export const OCC_TAG_LABEL: Record<number, string> = {
  1: 'degraus',
  2: 'parapeito frontal',
  3: 'laje do nível superior',
  4: 'fachada',
  5: 'parede do fundo',
};

class MeshBuilder {
  readonly p: number[] = [];
  readonly idx: number[] = [];
  readonly tags: number[] = [];
  vertex(v: Vec3): number {
    this.p.push(v[0], v[1], v[2]);
    return this.p.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number, tag: number) {
    this.idx.push(a, b, c, a, c, d);
    this.tags.push(tag, tag);
  }
  build(): TriMesh {
    return { positions: new Float32Array(this.p), indices: new Uint32Array(this.idx), triTags: new Uint8Array(this.tags) };
  }
}

/** Altura da parede do fundo acima da última fileira nos níveis que não são o mais alto (circulação/camarotes). */
export const BACK_WALL_ABOVE_TOP_ROW_M = 3;

/**
 * Gera a superfície em degraus de cada nível (piso + espelho), parapeitos frontais,
 * a face inferior (laje) de cada nível suspenso e a parede do fundo de cada nível (do chão até
 * BACK_WALL_ABOVE_TOP_ROW_M m acima da última fileira; no nível mais alto, até o topo da fachada), que fecha a
 * estrutura entre os anéis. No nível mais alto a parede fica no parapeito, depois do passeio medido
 * (`bowl.rimWalkway`). Por baixo do balanço o estádio real é aberto; aqui o volume fica fechado, porque o interior
 * não tem medida pública. O desenho 3D omite esse trecho (tag `facade`) e mostra as vigas. Amostragem por comprimento de arco da borda interna.
 */
export function buildTierMesh(model: BowlModel, angularSamples = 256, slabThicknessM = 0.8): TriMesh {
  const topLevel = model.levels.reduce((a, b) => (b.profile.startHeightM > a.profile.startHeightM ? b : a));
  const mb = new MeshBuilder();
  for (const level of model.levels) {
    const ref = model.curveFor(level.id);
    const frame: { p: Vec2; n: Vec2 }[] = [];
    for (let i = 0; i < angularSamples; i++) {
      const t = tAtArc(ref.arc, (i / angularSamples) * ref.arc.length);
      frame.push({ p: evalCurve(ref.curve, t), n: outwardNormal(ref.curve, t) });
    }
    const at = (i: number, off: number, y: number): Vec3 => {
      const f = frame[i % angularSamples]!;
      return [f.p[0] + f.n[0] * off, y, f.p[1] + f.n[1] * off];
    };
    const pr = level.profile;
    // perfil 2D (offset, y) do nível, começando pelo topo do parapeito frontal
    const prof: [number, number, number][] = []; // offset, y, tag do segmento que termina aqui
    const y0 = pr.startHeightM;
    prof.push([pr.startOffsetM, y0 + pr.frontWallM, 0]);
    prof.push([pr.startOffsetM, y0, OCC_TAG.frontWall]);
    for (let r = 0; r < pr.rows; r++) {
      const y = y0 + r * pr.riserM;
      const off0 = pr.startOffsetM + r * pr.treadM;
      if (r > 0) prof.push([off0, y, OCC_TAG.tier]); // espelho
      prof.push([off0 + pr.treadM, y, OCC_TAG.tier]); // piso
    }
    const backOff = pr.startOffsetM + pr.rows * pr.treadM;
    const topY = y0 + (pr.rows - 1) * pr.riserM;
    // laje inferior (fecha o volume por baixo, de trás para frente) apenas para níveis suspensos
    if (y0 > 0.5) {
      prof.push([backOff, topY - slabThicknessM, OCC_TAG.slab]);
      prof.push([pr.startOffsetM, y0 - slabThicknessM, OCC_TAG.slab]);
      prof.push([pr.startOffsetM, y0 + pr.frontWallM, OCC_TAG.frontWall]);
    } else {
      prof.push([backOff, 0, OCC_TAG.tier]);
    }
    const base = mb.p.length / 3;
    for (let i = 0; i < angularSamples; i++) {
      for (const [off, y] of prof) mb.vertex(at(i, off, y));
    }
    // parede do fundo (vertical em backOff)
    const isTop = level === topLevel;
    const wallTop = isTop ? Math.max(topY + 1, model.pack.bowl.facadeHeightM.value) : topY + BACK_WALL_ABOVE_TOP_ROW_M;
    const rim = isTop ? model.pack.bowl.rimWalkway?.widthM ?? 0 : 0;
    if (rim > 0) {
      const rb = mb.p.length / 3;
      for (let i = 0; i < angularSamples; i++) { mb.vertex(at(i, backOff, topY)); mb.vertex(at(i, backOff + rim, topY)); }
      for (let i = 0; i < angularSamples; i++) {
        const j = (i + 1) % angularSamples;
        mb.quad(rb + i * 2, rb + j * 2, rb + j * 2 + 1, rb + i * 2 + 1, OCC_TAG.slab);
      }
    }
    const wb = mb.p.length / 3;
    for (let i = 0; i < angularSamples; i++) {
      mb.vertex(at(i, backOff + rim, 0));
      mb.vertex(at(i, backOff + rim, wallTop));
    }
    for (let i = 0; i < angularSamples; i++) {
      const j = (i + 1) % angularSamples;
      mb.quad(wb + i * 2, wb + j * 2, wb + j * 2 + 1, wb + i * 2 + 1, isTop ? OCC_TAG.facade : OCC_TAG.backWall);
    }
    const m = prof.length;
    for (let i = 0; i < angularSamples; i++) {
      const j = (i + 1) % angularSamples;
      for (let k = 1; k < m; k++) {
        const tag = prof[k]![2];
        // orientação: vértices i (anti-horário) → j
        mb.quad(base + i * m + k - 1, base + j * m + k - 1, base + j * m + k, base + i * m + k, tag);
      }
    }
  }
  return mb.build();
}

/**
 * Polígono do setor em planta (frame do campo [x, z]): borda frontal + borda traseira do nível,
 * amostradas ao longo da faixa angular. Pontos fora da envoltória são projetados para dentro dela.
 */
export function sectorPlanPolygon(model: BowlModel, sector: Sector, steps = 48): Vec2[] | null {
  const level = model.levelById(sector.levelId);
  const range = sectorTRange(model, sector);
  if (!level || !range) return null;
  const pr = level.profile;
  const rr = sector.rowRange ?? [1, pr.rows];
  const front = pr.startOffsetM + (rr[0] - 1) * pr.treadM;
  const back = pr.startOffsetM + rr[1] * pr.treadM;
  return bandPolygon(model, sector.levelId, range, front, back, steps);
}

/** Faixa completa de um nível (anel) em planta, para desenho do mapa 2D. */
export function levelPlanPolygon(model: BowlModel, levelId: string, steps = 180): Vec2[] {
  const level = model.levelById(levelId)!;
  const pr = level.profile;
  return bandPolygon(model, levelId, [0, 1], pr.startOffsetM, pr.startOffsetM + pr.rows * pr.treadM, steps);
}

function bandPolygon(model: BowlModel, levelId: string, range: [number, number], front: number, back: number, steps: number): Vec2[] {
  const ref = model.curveFor(levelId).curve;
  const at = (t: number, off: number): Vec2 => {
    const p = evalCurve(ref, t);
    const n = outwardNormal(ref, t);
    let q: Vec2 = [p[0] + n[0] * off, p[1] + n[1] * off];
    // limita à envoltória: recua ao longo da normal até ficar dentro
    for (let k = 0; k < 40 && !model.insideOuter(q); k++) q = [q[0] - n[0] * 0.5, q[1] - n[1] * 0.5];
    return q;
  };
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) pts.push(at(range[0] + ((range[1] - range[0]) * i) / steps, front));
  for (let i = steps; i >= 0; i--) pts.push(at(range[0] + ((range[1] - range[0]) * i) / steps, back));
  return pts;
}

/** Posição representativa de um setor: fileira central, meio do arco. */
export function representativePosition(model: BowlModel, sector: Sector): ObservationPosition | null {
  const level = model.levelById(sector.levelId);
  const range = sectorTRange(model, sector);
  if (!level || !range) return null;
  const rr = sector.rowRange ?? [1, level.profile.rows];
  let row = Math.round((rr[0] + rr[1]) / 2);
  const t = (((range[0] + range[1]) / 2) % 1 + 1) % 1;
  // se a fileira central cair fora da envoltória, desce até caber
  for (; row >= rr[0]; row--) {
    const p = makePosition(model, level.id, row, t);
    if (model.insideOuter([p.floor[0], p.floor[2]], 0.3) && p.sectorId === sector.id) return p;
  }
  return null;
}
