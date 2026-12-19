import type { BowlModel, ObservationPosition, Posture } from '../geometry/bowl.ts';
import { OCC_TAG_LABEL, rowGeom } from '../geometry/bowl.ts';
import { evalCurve, outwardNormal } from '../geometry/curve.ts';
import { type CameraPose, projectToNdc } from '../camera/pose.ts';
import { DEG, type Vec3 } from '../math.ts';
import { type Bvh, segmentHit } from './bvh.ts';

export const METHODOLOGY_VERSION = 'm360-vis-1.0.0';

export interface FieldDims {
  readonly lengthM: number; // eixo Z
  readonly widthM: number; // eixo X
}

/** Ponto mais próximo do retângulo do gramado (plano y=0). */
export function nearestFieldPoint(f: FieldDims, x: number, z: number): Vec3 {
  const hx = f.widthM / 2;
  const hz = f.lengthM / 2;
  return [Math.max(-hx, Math.min(hx, x)), 0, Math.max(-hz, Math.min(hz, z))];
}

export interface DistanceMetrics {
  /** Distância euclidiana olho → centro do campo. */
  readonly toCenterM: number;
  /** Distância horizontal (planta) ao centro. */
  readonly toCenterHorizontalM: number;
  readonly toNearGoalM: number;
  readonly toFarGoalM: number;
  /** Distância euclidiana ao ponto mais próximo do gramado. */
  readonly toNearestFieldM: number;
  readonly toNearestFieldHorizontalM: number;
  /** Altura dos olhos sobre o gramado. */
  readonly eyeHeightM: number;
  /** Ângulo de depressão até o centro (graus, positivo = olhando para baixo). */
  readonly depressionToCenterDeg: number;
  /** Azimute de campo do observador (0 = atrás do gol +Z, 90 = lateral +X). */
  readonly bearingDeg: number;
  /** Ângulo horizontal subentendido pelas duas metas (graus) — amplitude lateral do jogo. */
  readonly goalsSubtendedDeg: number;
}

export function distanceMetrics(f: FieldDims, eye: Vec3): DistanceMetrics {
  const hz = f.lengthM / 2;
  const goalN: Vec3 = [0, 0, hz];
  const goalS: Vec3 = [0, 0, -hz];
  const dN = Math.hypot(eye[0] - goalN[0], eye[1], eye[2] - goalN[2]);
  const dS = Math.hypot(eye[0] - goalS[0], eye[1], eye[2] - goalS[2]);
  const nf = nearestFieldPoint(f, eye[0], eye[2]);
  const horiz = Math.hypot(eye[0], eye[2]);
  const a1 = Math.atan2(goalN[0] - eye[0], goalN[2] - eye[2]);
  const a2 = Math.atan2(goalS[0] - eye[0], goalS[2] - eye[2]);
  let sub = Math.abs(a1 - a2);
  if (sub > Math.PI) sub = 2 * Math.PI - sub;
  return {
    toCenterM: Math.hypot(eye[0], eye[1], eye[2]),
    toCenterHorizontalM: horiz,
    toNearGoalM: Math.min(dN, dS),
    toFarGoalM: Math.max(dN, dS),
    toNearestFieldM: Math.hypot(eye[0] - nf[0], eye[1], eye[2] - nf[2]),
    toNearestFieldHorizontalM: Math.hypot(eye[0] - nf[0], eye[2] - nf[2]),
    eyeHeightM: eye[1],
    depressionToCenterDeg: Math.atan2(eye[1], horiz) / DEG,
    bearingDeg: ((Math.atan2(eye[0], eye[2]) / DEG) + 360) % 360,
    goalsSubtendedDeg: sub / DEG,
  };
}

/**
 * C-value (FIFA Football Stadiums Guidelines — sightlines):
 *   C = D·(N + R)/(D + T) − R
 * D: distância horizontal dos olhos da fileira da frente ao ponto focal;
 * T: profundidade da fileira (distância horizontal entre olhos de fileiras consecutivas);
 * N: diferença de altura entre olhos de fileiras consecutivas (riser);
 * R: altura dos olhos da fileira da frente acima do ponto focal.
 * É a folga (m) da linha de visão sobre os OLHOS da pessoa à frente — não sobre a cabeça.
 */
export function cValue(D: number, T: number, N: number, R: number): number {
  if (!(D > 0) || !(T > 0) || !Number.isFinite(N) || !Number.isFinite(R)) {
    throw new RangeError('cValue: exige D>0, T>0 e N,R finitos');
  }
  return (D * (N + R)) / (D + T) - R;
}

/**
 * C-value de uma fileira em relação ao ponto focal mais próximo do gramado (linha lateral/de fundo),
 * no plano vertical da normal do anel. Retorna null para a primeira fileira (sem fileira à frente;
 * limitada pelo parapeito, tratado na visibilidade).
 */
export function rowCValue(model: BowlModel, levelId: string, row: number, t: number, posture: Posture): number | null {
  const level = model.levelById(levelId);
  if (!level || row <= 1) return null;
  const f = model.pack.field;
  const cur = rowGeom(level, row);
  const prev = rowGeom(level, row - 1);
  const ref = model.curveFor(levelId).curve;
  const p = evalCurve(ref, t);
  const n = outwardNormal(ref, t);
  const eyeFront: Vec3 = [p[0] + n[0] * prev.offsetM, prev.floorM + posture.eyeHeightM, p[1] + n[1] * prev.offsetM];
  const focal = nearestFieldPoint({ lengthM: f.lengthM, widthM: f.widthM }, eyeFront[0], eyeFront[2]);
  const D = Math.hypot(eyeFront[0] - focal[0], eyeFront[2] - focal[2]);
  const T = cur.offsetM - prev.offsetM;
  const N = cur.floorM - prev.floorM;
  const R = eyeFront[1] - focal[1];
  if (!(D > 0)) return null;
  return cValue(D, T, N, R);
}

export interface FieldSample {
  readonly p: Vec3;
  readonly w: number; // área (m²)
}

/** Grade estratificada determinística no gramado (centros de células), pesos por área. */
export function fieldSamples(f: FieldDims, nx: number, nz: number): FieldSample[] {
  if (!(nx >= 1 && nz >= 1)) throw new RangeError('fieldSamples: grade inválida');
  const out: FieldSample[] = [];
  const cw = f.widthM / nx;
  const cl = f.lengthM / nz;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      out.push({ p: [-f.widthM / 2 + (i + 0.5) * cw, 0, -f.lengthM / 2 + (j + 0.5) * cl], w: cw * cl });
    }
  }
  return out;
}

export interface VisibilityResult {
  /** Fração da área do gramado com linha de visão física desobstruída (independe do FOV). */
  readonly physicalVisibility: number;
  /** Fração da área visível E dentro do enquadramento atual. */
  readonly inFrameVisibility: number | null;
  readonly samples: number;
  /** Diferença entre resolução atual e metade — estimativa simples de convergência. */
  readonly convergenceDelta: number | null;
  readonly obstructions: { readonly label: string; readonly areaFraction: number }[];
  readonly methodologyVersion: string;
}

export interface VisibilityOptions {
  readonly nx?: number;
  readonly nz?: number;
  readonly pose?: CameraPose;
  readonly aspect?: number;
  readonly withConvergence?: boolean;
  /** Oclusores dinâmicos extras (ex.: cabeças simuladas), como esferas [x,y,z,r]. */
  readonly dynamicSpheres?: readonly (readonly [number, number, number, number])[];
}

export function visibility(f: FieldDims, bvh: Bvh, eye: Vec3, opts: VisibilityOptions = {}): VisibilityResult {
  const nx = opts.nx ?? 34;
  const nz = opts.nz ?? 52;
  const run = (ax: number, az: number) => {
    const samples = fieldSamples(f, ax, az);
    let total = 0, vis = 0, inFrame = 0;
    const byTag = new Map<string, number>();
    for (const s of samples) {
      total += s.w;
      const hit = segmentHit(bvh, eye, s.p, 0.05);
      let blocked: string | null = hit ? (OCC_TAG_LABEL[bvh.mesh.triTags[hit.tri]!] ?? 'estrutura') : null;
      if (!blocked && opts.dynamicSpheres) {
        for (const sp of opts.dynamicSpheres) {
          if (segmentSphere(eye, s.p, sp)) { blocked = 'pessoas à frente (simulado)'; break; }
        }
      }
      if (blocked) {
        byTag.set(blocked, (byTag.get(blocked) ?? 0) + s.w);
        continue;
      }
      vis += s.w;
      if (opts.pose && opts.aspect) {
        const ndc = projectToNdc(opts.pose, opts.aspect, s.p);
        if (ndc && Math.abs(ndc[0]) <= 1 && Math.abs(ndc[1]) <= 1) inFrame += s.w;
      }
    }
    return { total, vis, inFrame, byTag, count: samples.length };
  };
  const main = run(nx, nz);
  let convergenceDelta: number | null = null;
  if (opts.withConvergence) {
    const half = run(Math.max(1, Math.round(nx / 2)), Math.max(1, Math.round(nz / 2)));
    convergenceDelta = Math.abs(main.vis / main.total - half.vis / half.total);
  }
  return {
    physicalVisibility: main.vis / main.total,
    inFrameVisibility: opts.pose && opts.aspect ? main.inFrame / main.total : null,
    samples: main.count,
    convergenceDelta,
    obstructions: [...main.byTag.entries()]
      .map(([label, a]) => ({ label, areaFraction: a / main.total }))
      .sort((a, b) => b.areaFraction - a.areaFraction),
    methodologyVersion: METHODOLOGY_VERSION,
  };
}

/** Interseção segmento–esfera (exclui extremidades). */
export function segmentSphere(a: Vec3, b: Vec3, s: readonly [number, number, number, number]): boolean {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const fx = a[0] - s[0], fy = a[1] - s[1], fz = a[2] - s[2];
  const A = dx * dx + dy * dy + dz * dz;
  const B = 2 * (fx * dx + fy * dy + fz * dz);
  const C = fx * fx + fy * fy + fz * fz - s[3] * s[3];
  const disc = B * B - 4 * A * C;
  if (disc < 0) return false;
  const r = Math.sqrt(disc);
  const u1 = (-B - r) / (2 * A);
  const u2 = (-B + r) / (2 * A);
  return (u1 > 1e-6 && u1 < 1 - 1e-6) || (u2 > 1e-6 && u2 < 1 - 1e-6) || (u1 < 0 && u2 > 1);
}

/**
 * Pessoas nas fileiras imediatamente à frente (cenário simulado de torcida em pé/sentada), como esferas:
 * cabeça (r 0,10 m, ~8 cm acima dos olhos), ombros (r 0,20 m, 22 cm abaixo dos olhos) e peito (r 0,18 m,
 * 60 cm abaixo dos olhos). Em arquibancada quase plana (ex.: térreo), o que tapa a visão de quem está
 * sentado é o tronco de quem está de pé, não a cabeça.
 */
export function headsInFront(model: BowlModel, pos: ObservationPosition, posture: Posture, rowsAhead = 2, spanM = 3): [number, number, number, number][] {
  const level = model.levelById(pos.levelId);
  if (!level) return [];
  const out: [number, number, number, number][] = [];
  const pitch = level.profile.visualSeatPitchM;
  const ref = model.curveFor(pos.levelId);
  const dsT = pitch / (ref.arc.length || 1);
  for (let r = pos.row - 1; r >= Math.max(1, pos.row - rowsAhead); r--) {
    const g = rowGeom(level, r);
    for (let k = -Math.ceil(spanM / pitch); k <= Math.ceil(spanM / pitch); k++) {
      const t = pos.t + k * dsT;
      const p = evalCurve(ref.curve, t);
      const n = outwardNormal(ref.curve, t);
      const x = p[0] + n[0] * g.offsetM, z = p[1] + n[1] * g.offsetM, eye = g.floorM + posture.eyeHeightM;
      out.push([x, eye + 0.08, z, 0.1]); // cabeça
      out.push([x, eye - 0.22, z, 0.2]); // ombros
      out.push([x, eye - 0.6, z, 0.18]); // peito
    }
  }
  return out;
}
