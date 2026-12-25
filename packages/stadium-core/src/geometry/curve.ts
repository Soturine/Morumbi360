import type { Vec2 } from '../math.ts';

/**
 * Curva fechada suave representada por série de Fourier complexa z(t) = Σ c_k e^{2πikt}, t ∈ [0,1).
 * Coordenadas no plano do campo [x, z]. Coeficientes são o formato persistido no venue pack.
 */
export interface FourierCurve {
  /** Harmônicos k = -K..K em ordem; cada item [re, im] = [x, z]. */
  readonly coeffs: readonly (readonly [number, number])[];
}

export function harmonicCount(c: FourierCurve): number {
  return (c.coeffs.length - 1) / 2;
}

/** cos e sen de cada harmônico k ≥ 0 no parâmetro t; para −k o cosseno é igual e o seno troca de sinal. */
let COS = new Float64Array(32), SIN = new Float64Array(32);
function harmonics(K: number, t: number) {
  if (COS.length <= K) { COS = new Float64Array(2 * K + 2); SIN = new Float64Array(2 * K + 2); }
  for (let k = 0; k <= K; k++) {
    const a = 2 * Math.PI * k * t;
    COS[k] = Math.cos(a);
    SIN[k] = Math.sin(a);
  }
}

export function evalCurve(c: FourierCurve, t: number): Vec2 {
  const K = harmonicCount(c);
  harmonics(K, t);
  let x = 0;
  let z = 0;
  for (let i = 0; i < c.coeffs.length; i++) {
    const k = i - K;
    const [re, im] = c.coeffs[i]!;
    const ca = COS[Math.abs(k)]!;
    const sa = k < 0 ? -SIN[-k]! : SIN[k]!;
    x += re * ca - im * sa;
    z += re * sa + im * ca;
  }
  return [x, z];
}

export function evalDerivative(c: FourierCurve, t: number): Vec2 {
  const K = harmonicCount(c);
  harmonics(K, t);
  let x = 0;
  let z = 0;
  for (let i = 0; i < c.coeffs.length; i++) {
    const k = i - K;
    if (k === 0) continue;
    const [re, im] = c.coeffs[i]!;
    const w = 2 * Math.PI * k;
    const ca = COS[Math.abs(k)]!;
    const sa = k < 0 ? -SIN[-k]! : SIN[k]!;
    // d/dt (re + i im) e^{iwt} = i w (re + i im) e^{iwt}
    x += w * (-re * sa - im * ca);
    z += w * (re * ca - im * sa);
  }
  return [x, z];
}

/** Comprimento e parametrização por arco: tabela densa t ↔ s. */
export interface ArcTable {
  readonly t: Float64Array;
  readonly s: Float64Array;
  readonly length: number;
}

export function buildArcTable(c: FourierCurve, samples = 4096): ArcTable {
  const t = new Float64Array(samples + 1);
  const s = new Float64Array(samples + 1);
  let prev = evalCurve(c, 0);
  for (let i = 1; i <= samples; i++) {
    const ti = i / samples;
    const p = evalCurve(c, ti);
    t[i] = ti;
    s[i] = s[i - 1]! + Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
  }
  return { t, s, length: s[samples]! };
}

/** Converte comprimento de arco s ∈ [0, L) em parâmetro t (busca binária + interpolação linear). */
/** Comprimento de arco acumulado no parâmetro t (inverso de tAtArc). */
export function arcAt(table: ArcTable, tIn: number): number {
  const t = ((tIn % 1) + 1) % 1;
  const n = table.t.length - 1;
  const f = t * n;
  const i = Math.min(n - 1, Math.floor(f));
  return table.s[i]! + (table.s[i + 1]! - table.s[i]!) * (f - i);
}

export function tAtArc(table: ArcTable, sIn: number): number {
  const L = table.length;
  const s = ((sIn % L) + L) % L;
  let lo = 0;
  let hi = table.s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table.s[mid]! <= s) lo = mid;
    else hi = mid;
  }
  const s0 = table.s[lo]!;
  const s1 = table.s[hi]!;
  const f = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
  return table.t[lo]! + f * (table.t[hi]! - table.t[lo]!);
}

/** Normal unitária apontando para fora (curva orientada anti-horária no plano x→z). */
export function outwardNormal(c: FourierCurve, t: number): Vec2 {
  const [dx, dz] = evalDerivative(c, t);
  const l = Math.hypot(dx, dz);
  const sign = signedArea(c) > 0 ? 1 : -1;
  // tangente (dx,dz); para curva anti-horária a normal externa é (dz, -dx)
  return [(sign * dz) / l, (sign * -dx) / l];
}

/** Área com sinal (positivo = anti-horário no plano [x,z]). */
export function signedArea(c: FourierCurve): number {
  // Para série de Fourier: A = π Σ k |c_k|^2
  const K = harmonicCount(c);
  let a = 0;
  for (let i = 0; i < c.coeffs.length; i++) {
    const k = i - K;
    const [re, im] = c.coeffs[i]!;
    a += k * (re * re + im * im);
  }
  return Math.PI * a;
}

/** Ponto da curva deslocado por `offset` metros ao longo da normal externa. */
export function offsetPoint(c: FourierCurve, t: number, offset: number): Vec2 {
  const p = evalCurve(c, t);
  const n = outwardNormal(c, t);
  return [p[0] + n[0] * offset, p[1] + n[1] * offset];
}

/** Curvatura com sinal (positiva onde convexa para curva anti-horária). */
export function curvature(c: FourierCurve, t: number): number {
  const h = 1e-5;
  const d1 = evalDerivative(c, t);
  const a = evalDerivative(c, t + h);
  const b = evalDerivative(c, t - h);
  const d2: Vec2 = [(a[0] - b[0]) / (2 * h), (a[1] - b[1]) / (2 * h)];
  const num = d1[0] * d2[1] - d1[1] * d2[0];
  const den = Math.pow(d1[0] * d1[0] + d1[1] * d1[1], 1.5);
  const sign = signedArea(c) > 0 ? 1 : -1;
  return (sign * num) / den;
}

/** Reamostra um polígono fechado por comprimento de arco em `n` pontos equidistantes. */
export function resamplePolygon(points: readonly Vec2[], n: number): Vec2[] {
  const pts = points.slice();
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) pts.push(first);
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  }
  const L = cum[cum.length - 1]!;
  const out: Vec2[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * L;
    while (cum[j]! < s) j++;
    const s0 = cum[j - 1]!;
    const f = (s - s0) / (cum[j]! - s0 || 1);
    const a = pts[j - 1]!;
    const b = pts[j]!;
    out.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
  }
  return out;
}

/**
 * Ajusta série de Fourier com K harmônicos a um polígono fechado.
 * O ponto inicial é rotacionado para o vértice de maior z (gol "norte" do layout) e a orientação
 * é forçada anti-horária, garantindo parametrização determinística.
 */
export function fitFourier(points: readonly Vec2[], K: number, n = 1024): FourierCurve {
  let pts = resamplePolygon(points, n);
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (area < 0) pts = pts.reverse();
  // Início no ponto de cruzamento com o semi-eixo +Z (x≈0, z>0)
  let best = 0;
  let bestScore = Infinity;
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    if (p[1] <= 0) continue;
    const score = Math.abs(Math.atan2(p[0], p[1]));
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  pts = [...pts.slice(best), ...pts.slice(0, best)];
  const coeffs: [number, number][] = [];
  for (let k = -K; k <= K; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const a = -2 * Math.PI * k * t;
      const [x, z] = pts[i]!;
      re += x * Math.cos(a) - z * Math.sin(a);
      im += x * Math.sin(a) + z * Math.cos(a);
    }
    coeffs.push([re / n, im / n]);
  }
  return { coeffs };
}

/** Distância de um ponto à curva (amostragem densa + refinamento). */
export function distanceToCurve(c: FourierCurve, p: Vec2, samples = 2048): { distance: number; t: number } {
  let bestT = 0;
  let best = Infinity;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const q = evalCurve(c, t);
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < best) {
      best = d;
      bestT = t;
    }
  }
  let step = 1 / samples;
  for (let it = 0; it < 30; it++) {
    for (const cand of [bestT - step, bestT + step]) {
      const q = evalCurve(c, cand);
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < best) {
        best = d;
        bestT = cand;
      }
    }
    step /= 2;
  }
  return { distance: best, t: ((bestT % 1) + 1) % 1 };
}

/** Parâmetro t onde a curva cruza o raio do centro com azimute de campo phi (0 = +Z, horário para +X). */
export function tAtPolarAngle(c: FourierCurve, phi: number, samples = 2048): number {
  let bestT = 0;
  let best = Infinity;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const [x, z] = evalCurve(c, t);
    const d = Math.abs(angleDiff(Math.atan2(x, z), phi));
    if (d < best) {
      best = d;
      bestT = t;
    }
  }
  let step = 1 / samples;
  for (let it = 0; it < 30; it++) {
    for (const cand of [bestT - step, bestT + step]) {
      const [x, z] = evalCurve(c, cand);
      const d = Math.abs(angleDiff(Math.atan2(x, z), phi));
      if (d < best) {
        best = d;
        bestT = cand;
      }
    }
    step /= 2;
  }
  return ((bestT % 1) + 1) % 1;
}

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
