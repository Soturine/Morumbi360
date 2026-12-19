import type { TriMesh } from '../geometry/bowl.ts';
import type { Vec3 } from '../math.ts';

/**
 * BVH binária (mediana por eixo maior) sobre triângulos, para teste de oclusão de segmentos.
 * Implementação própria, pura (sem Three.js), para rodar em Node, Worker e testes.
 */
export interface Bvh {
  readonly mesh: TriMesh;
  readonly nodeMin: Float32Array;
  readonly nodeMax: Float32Array;
  /** Para folhas: início em triOrder; para internos: índice do filho esquerdo. */
  readonly nodeStart: Uint32Array;
  /**
   * Contagem de triângulos (folha) ou 0 (interno; filho direito = esquerdo + 1, e o filho sempre tem
   * índice maior que o pai). A raiz de uma malha vazia é uma folha com 0 triângulos (filho "0" ≤ pai).
   */
  readonly nodeCount: Uint32Array;
  readonly triOrder: Uint32Array;
  readonly nodes: number;
}

const LEAF = 4;

/**
 * Reordena `order[lo..hi]` de modo que o elemento em `k` seja o que estaria lá ordenado pelo
 * centróide no eixo, com menores ou iguais à esquerda e maiores ou iguais à direita (Hoare + mediana de 3).
 */
function selectNth(order: Uint32Array, cx: Float32Array, axis: number, lo: number, hi: number, k: number): void {
  const key = (i: number) => cx[order[i]! * 3 + axis]!;
  const swap = (i: number, j: number) => { const t = order[i]!; order[i] = order[j]!; order[j] = t; };
  while (hi > lo) {
    const mid = (lo + hi) >> 1;
    if (key(mid) < key(lo)) swap(mid, lo);
    if (key(hi) < key(lo)) swap(hi, lo);
    if (key(hi) < key(mid)) swap(hi, mid);
    const pivot = key(mid);
    let i = lo, j = hi;
    while (i <= j) {
      while (key(i) < pivot) i++;
      while (key(j) > pivot) j--;
      if (i <= j) { swap(i, j); i++; j--; }
    }
    if (k <= j) hi = j;
    else if (k >= i) lo = i;
    else return;
  }
}

export function buildBvh(mesh: TriMesh): Bvh {
  const triCount = mesh.indices.length / 3;
  const P = mesh.positions;
  const I = mesh.indices;
  const cx = new Float32Array(triCount * 3);
  const bmin = new Float32Array(triCount * 3);
  const bmax = new Float32Array(triCount * 3);
  for (let t = 0; t < triCount; t++) {
    for (let a = 0; a < 3; a++) {
      const v0 = P[I[t * 3]! * 3 + a]!;
      const v1 = P[I[t * 3 + 1]! * 3 + a]!;
      const v2 = P[I[t * 3 + 2]! * 3 + a]!;
      bmin[t * 3 + a] = Math.min(v0, v1, v2);
      bmax[t * 3 + a] = Math.max(v0, v1, v2);
      cx[t * 3 + a] = (v0 + v1 + v2) / 3;
    }
  }
  const order = new Uint32Array(triCount);
  for (let i = 0; i < triCount; i++) order[i] = i;
  const maxNodes = Math.max(1, 2 * Math.ceil(triCount / LEAF) * 2);
  const nodeMin = new Float32Array(maxNodes * 3);
  const nodeMax = new Float32Array(maxNodes * 3);
  const nodeStart = new Uint32Array(maxNodes);
  const nodeCount = new Uint32Array(maxNodes);
  let nodes = 1;
  const stack: [number, number, number][] = [[0, 0, triCount]];
  while (stack.length) {
    const [node, start, count] = stack.pop()!;
    let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
    for (let i = start; i < start + count; i++) {
      const t = order[i]!;
      mnx = Math.min(mnx, bmin[t * 3]!); mny = Math.min(mny, bmin[t * 3 + 1]!); mnz = Math.min(mnz, bmin[t * 3 + 2]!);
      mxx = Math.max(mxx, bmax[t * 3]!); mxy = Math.max(mxy, bmax[t * 3 + 1]!); mxz = Math.max(mxz, bmax[t * 3 + 2]!);
    }
    // Caixas infladas (conservador): evita descartar raios rasantes/arestas por arredondamento.
    const pad = 1e-4;
    nodeMin.set([mnx - pad, mny - pad, mnz - pad], node * 3);
    nodeMax.set([mxx + pad, mxy + pad, mxz + pad], node * 3);
    if (count <= LEAF) {
      nodeStart[node] = start;
      nodeCount[node] = count;
      continue;
    }
    const ext = [mxx - mnx, mxy - mny, mxz - mnz];
    const axis = ext[0]! >= ext[1]! && ext[0]! >= ext[2]! ? 0 : ext[1]! >= ext[2]! ? 1 : 2;
    const half = count >> 1;
    // particiona in-place pela mediana (quickselect determinístico): O(n) por nível em vez de ordenar
    selectNth(order, cx, axis, start, start + count - 1, start + half);
    const left = nodes;
    nodes += 2;
    nodeStart[node] = left;
    nodeCount[node] = 0;
    stack.push([left, start, half], [left + 1, start + half, count - half]);
  }
  return { mesh, nodeMin, nodeMax, nodeStart, nodeCount, triOrder: order, nodes };
}

/**
 * Primeiro triângulo atingido pelo segmento a→b, excluindo `epsM` em cada extremidade.
 * Retorna o índice do triângulo e a fração ao longo do segmento, ou null.
 */
export function segmentHit(bvh: Bvh, a: Vec3, b: Vec3, epsM = 0.05): { tri: number; u: number } | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 2 * epsM)) return null;
  // malha vazia: nada a atingir (antes a raiz vazia era lida como nó interno apontando para si mesma)
  if (bvh.triOrder.length === 0 || bvh.nodes === 0) return null;
  const uMin = epsM / len;
  const uMax = 1 - epsM / len;
  const inv = [1 / dx, 1 / dy, 1 / dz];
  const P = bvh.mesh.positions;
  const I = bvh.mesh.indices;
  let best: { tri: number; u: number } | null = null;
  let bestU = uMax;
  const stack = [0];
  while (stack.length) {
    const node = stack.pop()!;
    // slab test
    let t0 = uMin, t1 = bestU;
    for (let ax = 0; ax < 3; ax++) {
      const o = a[ax]!;
      const iv = inv[ax]!;
      let tn = (bvh.nodeMin[node * 3 + ax]! - o) * iv;
      let tf = (bvh.nodeMax[node * 3 + ax]! - o) * iv;
      if (Number.isNaN(tn) || Number.isNaN(tf)) { tn = -Infinity; tf = Infinity; }
      if (tn > tf) { const s = tn; tn = tf; tf = s; }
      t0 = Math.max(t0, tn);
      t1 = Math.min(t1, tf);
      if (t0 > t1) break;
    }
    if (t0 > t1) continue;
    const count = bvh.nodeCount[node]!;
    if (count === 0) {
      const left = bvh.nodeStart[node]!;
      // filhos sempre têm índice maior; qualquer outra coisa é folha vazia ou estrutura corrompida
      if (left > node && left + 1 < bvh.nodes) stack.push(left, left + 1);
      continue;
    }
    const start = bvh.nodeStart[node]!;
    for (let i = start; i < start + count; i++) {
      const tri = bvh.triOrder[i]!;
      const u = rayTri(a, dx, dy, dz, P, I[tri * 3]!, I[tri * 3 + 1]!, I[tri * 3 + 2]!);
      if (u !== null && u > uMin && u < bestU) {
        bestU = u;
        best = { tri, u };
      }
    }
  }
  return best;
}

/** Möller–Trumbore; retorna parâmetro u ao longo de (d) ou null. Dupla face. */
function rayTri(o: Vec3, dx: number, dy: number, dz: number, P: Float32Array, i0: number, i1: number, i2: number): number | null {
  const ax = P[i0 * 3]!, ay = P[i0 * 3 + 1]!, az = P[i0 * 3 + 2]!;
  const e1x = P[i1 * 3]! - ax, e1y = P[i1 * 3 + 1]! - ay, e1z = P[i1 * 3 + 2]! - az;
  const e2x = P[i2 * 3]! - ax, e2y = P[i2 * 3 + 1]! - ay, e2z = P[i2 * 3 + 2]! - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return null;
  const invDet = 1 / det;
  const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az;
  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < 0 || u > 1) return null;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * invDet;
  if (v < 0 || u + v > 1) return null;
  const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  return t;
}

/** Referência ingênua O(n) para validar a BVH em testes e benchmarks. */
export function segmentHitBrute(mesh: TriMesh, a: Vec3, b: Vec3, epsM = 0.05): { tri: number; u: number } | null {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (!(len > 2 * epsM)) return null;
  const uMin = epsM / len, uMax = 1 - epsM / len;
  let best: { tri: number; u: number } | null = null;
  for (let tri = 0; tri < mesh.indices.length / 3; tri++) {
    const u = rayTri(a, dx, dy, dz, mesh.positions, mesh.indices[tri * 3]!, mesh.indices[tri * 3 + 1]!, mesh.indices[tri * 3 + 2]!);
    if (u !== null && u > uMin && u < uMax && (!best || u < best.u)) best = { tri, u };
  }
  return best;
}
