import * as THREE from 'three';
import type { Vec3, VisualSeats } from '@m360/stadium-core';
import { NO_SECTOR, mulberry32 } from '@m360/stadium-core';
import { CHUNKS, type DetailMesh, chunkOf, updateDetail } from './chunks.ts';
import { SKIN, farBodyGeometry, farHeadGeometry, headGeometry, seatedBodyGeometry, tinyBodyGeometry, tinyHeadGeometry } from './people.ts';

/** Geometria de cadeira simples (assento + encosto), voltada para +Z local. */
export function seatGeometry(): THREE.BufferGeometry {
  const seat = new THREE.BoxGeometry(0.44, 0.06, 0.4);
  seat.translate(0, 0.42, 0.05);
  const back = new THREE.BoxGeometry(0.44, 0.42, 0.05);
  back.translate(0, 0.66, -0.17);
  const merged = mergeGeometries([seat, back]);
  seat.dispose();
  back.dispose();
  return merged;
}

/**
 * Cadeira vista de longe: só as faces que aparecem (assento, frente e costas do encosto). A mais de
 * FAR_DETAIL_M da câmera as faces laterais têm menos de 1 pixel.
 */
export function farSeatGeometry(): THREE.BufferGeometry {
  const w = 0.235, q = (pts: readonly (readonly [number, number, number])[]) => pts.flat();
  const faces: [number[], [number, number, number]][] = [
    // o assento desce até a base da borda frontal: sem isso o concreto aparece como uma linha clara entre as fileiras
    [q([[-w, 0.39, 0.25], [w, 0.39, 0.25], [w, 0.45, -0.15], [-w, 0.45, -0.15]]), [0, 1, 0]],
    // a frente do encosto se inclina até a borda de trás e cobre também o topo dele
    [q([[-w, 0.45, -0.145], [w, 0.45, -0.145], [w, 0.87, -0.195], [-w, 0.87, -0.195]]), [0, 0, 1]],
    [q([[w, 0.45, -0.195], [-w, 0.45, -0.195], [-w, 0.87, -0.195], [w, 0.87, -0.195]]), [0, 0, -1]],
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap(([p]) => p), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(faces.flatMap(([, n]) => [...n, ...n, ...n, ...n]), 3));
  g.setIndex(faces.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => k + 4 * i)));
  return g;
}

export function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  let off = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
    }
    const ix = g.index;
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off);
    else for (let i = 0; i < p.count; i++) idx.push(i + off);
    off += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

export const SEAT_RED = new THREE.Color('#b3131f');
const DIM = new THREE.Color('#5b5f66');
const HIGHLIGHT = new THREE.Color('#ffd23f');
const HOVER = new THREE.Color('#ff7a59');

/**
 * Assentos visuais instanciados por nível (permite ocultar níveis sem reconstruir) e por bloco em volta do estádio
 * (o que está fora da tela não é desenhado, e só os blocos próximos usam a malha detalhada).
 * Mantém mapa instância → (nível, fileira, t, setor) da SoA do core; nunca usa índice de GPU como ID.
 */
export class SeatLayer {
  readonly group = new THREE.Group();
  private readonly levels: THREE.Group[] = [];
  private readonly meshes: DetailMesh[] = [];
  /** por malha: índices globais (SoA) de cada instância */
  private readonly globalIndex: Uint32Array[] = [];
  private colors: THREE.Color[] = [];
  private readonly near = seatGeometry();
  private readonly far = farSeatGeometry();

  constructor(readonly seats: VisualSeats, levelCount: number, stride: number) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 });
    for (let l = 0; l < levelCount; l++) {
      const g = new THREE.Group();
      g.name = `seats-level-${l}`;
      this.levels.push(g);
      this.group.add(g);
    }
    const per: number[][] = Array.from({ length: levelCount * CHUNKS }, () => []);
    for (let i = 0; i < seats.count; i += stride) per[seats.levelIndex[i]! * CHUNKS + chunkOf(seats.positions[i * 3]!, seats.positions[i * 3 + 2]!)]!.push(i);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    per.forEach((list, k0) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(this.near, mat, list.length);
      list.forEach((gi, k) => {
        p.set(seats.positions[gi * 3]!, seats.positions[gi * 3 + 1]!, seats.positions[gi * 3 + 2]!);
        q.setFromAxisAngle(up, seats.yaw[gi]!);
        m4.compose(p, q, one);
        mesh.setMatrixAt(k, m4);
        mesh.setColorAt(k, SEAT_RED);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      this.meshes.push({ mesh, near: this.near, far: this.far });
      this.globalIndex.push(Uint32Array.from(list));
      this.levels[Math.floor(k0 / CHUNKS)]!.add(mesh);
    });
    this.colors = [];
  }

  /** Ajusta o detalhe de cada bloco à câmera (`eye` no frame do campo). */
  updateDetail(eye: Vec3) { updateDetail(this.meshes, eye); }

  setLevelVisible(levelIndex: number, visible: boolean) {
    const g = this.levels[levelIndex];
    if (g) g.visible = visible;
  }

  /**
   * Recolore: setor selecionado/hover em destaque; heatmap opcional por instância (valor 0..1 ou NaN = desconhecido).
   */
  paint(opts: { selectedSector: number | null; hoverSector: number | null; heat?: ((gi: number) => number) | null; dimOthers: boolean }) {
    const c = new THREE.Color();
    this.meshes.forEach(({ mesh }, mi) => {
      const gidx = this.globalIndex[mi]!;
      for (let k = 0; k < gidx.length; k++) {
        const gi = gidx[k]!;
        const sec = this.seats.sectorIndex[gi]!;
        if (opts.heat) {
          const v = opts.heat(gi);
          if (Number.isNaN(v)) c.copy(DIM);
          else heatColor(v, c);
        } else if (opts.selectedSector !== null && sec === opts.selectedSector) c.copy(HIGHLIGHT);
        else if (opts.hoverSector !== null && sec === opts.hoverSector) c.copy(HOVER);
        else if (sec === NO_SECTOR) c.copy(DIM);
        else if (opts.dimOthers && opts.selectedSector !== null) c.copy(SEAT_RED).multiplyScalar(0.55);
        else c.copy(SEAT_RED);
        mesh.setColorAt(k, c);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  dispose() {
    this.near.dispose();
    this.far.dispose();
    for (const { mesh } of this.meshes) {
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}

/** Escala sequencial perceptual (azul-escuro → amarelo), legível sem depender só de matiz. */
const STOPS = ['#24144d', '#3b4a9c', '#2a8aa0', '#3cbc75', '#c9e33f', '#fde725'].map((h) => new THREE.Color(h));
export function heatColor(v: number, out: THREE.Color): THREE.Color {
  const x = Math.min(1, Math.max(0, v)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x));
  return out.copy(STOPS[i]!).lerp(STOPS[i + 1]!, x - i);
}
export const HEAT_STOPS_CSS = ['#24144d', '#3b4a9c', '#2a8aa0', '#3cbc75', '#c9e33f', '#fde725'];

/** Raio (m) em que as figuras usam a malha detalhada. */
const NEAR_CROWD_M = 12;

/** Torcida simulada (ilustrativa): ocupação determinística por seed; não representa público real. */
export class CrowdLayer {
  readonly group = new THREE.Group();
  private meshes: DetailMesh[] = [];
  private readonly body = seatedBodyGeometry();
  private readonly head = headGeometry(0.11, 0.68);
  // só quem está perto do observador ganha malha lisa: de longe a diferença não aparece
  private readonly farBody = farBodyGeometry();
  private readonly farHead = farHeadGeometry(0.11, 0.68);
  private readonly tinyBody = tinyBodyGeometry();
  private readonly tinyHead = tinyHeadGeometry(0.11, 0.68);
  private readonly nearBody = seatedBodyGeometry(true);
  private readonly nearHead = headGeometry(0.11, 0.68, 20);
  private readonly mat = new THREE.MeshStandardMaterial({ roughness: 0.85 });

  constructor(private readonly seats: VisualSeats) {
    this.group.name = 'crowd';
  }

  update(density: number, standing: boolean, maxInstances: number, hiddenLevels: Set<number>, exclude: { x: number; y: number; z: number; r: number } | null = null, seed = 2026) {
    this.clear();
    if (density <= 0) return;
    const rnd = mulberry32(seed);
    const chosen: number[] = [];
    for (let i = 0; i < this.seats.count; i++) {
      if (hiddenLevels.has(this.seats.levelIndex[i]!)) { rnd(); continue; }
      const take = rnd() < density;
      if (take && exclude) {
        // não coloca pessoas no lugar do observador nem colados a ele (evita geometria dentro da câmera)
        const dx = this.seats.positions[i * 3]! - exclude.x, dy = this.seats.positions[i * 3 + 1]! - exclude.y, dz = this.seats.positions[i * 3 + 2]! - exclude.z;
        if (dx * dx + dy * dy + dz * dz < exclude.r * exclude.r) continue;
      }
      if (take) chosen.push(i);
    }
    const step = Math.max(1, Math.ceil(chosen.length / maxInstances));
    const n = Math.ceil(chosen.length / step);
    const isNear = (gi: number) => !!exclude
      && Math.hypot(this.seats.positions[gi * 3]! - exclude.x, this.seats.positions[gi * 3 + 1]! - exclude.y, this.seats.positions[gi * 3 + 2]! - exclude.z) < NEAR_CROWD_M;
    // um conjunto por bloco, mais um para quem está perto do observador
    const NEAR = CHUNKS;
    const setOf = (gi: number) => (isNear(gi) ? NEAR : chunkOf(this.seats.positions[gi * 3]!, this.seats.positions[gi * 3 + 2]!));
    const counts = new Array<number>(CHUNKS + 1).fill(0);
    for (let k = 0; k < n; k++) counts[setOf(chosen[k * step]!)]!++;
    const sets = counts.map((count, i) => ({
      bodies: new THREE.InstancedMesh(i === NEAR ? this.nearBody : this.body, this.mat, count),
      heads: new THREE.InstancedMesh(i === NEAR ? this.nearHead : this.head, this.mat, count),
      used: 0,
    }));
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    // camisas nas cores da arquibancada, sem escudo nem marca
    const palette = ['#b8202c', '#ece9e4', '#b8202c', '#2a2a2d', '#d9d5cf', '#8e1822'].map((h) => new THREE.Color(h));
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const gi = chosen[k * step]!;
      const yOff = standing ? 0.55 : 0.32;
      p.set(this.seats.positions[gi * 3]!, this.seats.positions[gi * 3 + 1]! + yOff, this.seats.positions[gi * 3 + 2]!);
      q.setFromAxisAngle(up, this.seats.yaw[gi]! + (rnd() - 0.5) * 0.5);
      s.set(1, standing ? 1.35 : 1, 1);
      m4.compose(p, q, s);
      const set = sets[setOf(gi)]!;
      const j = set.used++;
      set.bodies.setMatrixAt(j, m4);
      set.heads.setMatrixAt(j, m4);
      c.copy(palette[Math.floor(rnd() * palette.length)]!).multiplyScalar(0.85 + rnd() * 0.3);
      set.bodies.setColorAt(j, c);
      set.heads.setColorAt(j, SKIN[Math.floor(rnd() * SKIN.length)]!);
    }
    this.meshes = sets.flatMap(({ bodies, heads, used }, i): DetailMesh[] => (!used ? [] : i === NEAR
      ? [{ mesh: bodies, near: this.nearBody, far: this.nearBody }, { mesh: heads, near: this.nearHead, far: this.nearHead }]
      : [{ mesh: bodies, near: this.body, far: this.farBody, tiny: this.tinyBody }, { mesh: heads, near: this.head, far: this.farHead, tiny: this.tinyHead }]));
    for (const { mesh } of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  /** Ajusta o detalhe de cada bloco à câmera (`eye` no frame do campo). */
  updateDetail(eye: Vec3) { updateDetail(this.meshes, eye); }

  private clear() {
    for (const { mesh } of this.meshes) { this.group.remove(mesh); mesh.dispose(); }
    this.meshes = [];
  }

  dispose() {
    this.clear();
    this.body.dispose();
    this.head.dispose();
    this.farBody.dispose();
    this.farHead.dispose();
    this.tinyBody.dispose();
    this.tinyHead.dispose();
    this.nearBody.dispose();
    this.nearHead.dispose();
    this.mat.dispose();
  }
}
