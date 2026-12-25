import * as THREE from 'three';
import type { FourierCurve } from '@m360/stadium-core';
import { evalCurve } from '@m360/stadium-core';
import { mergeStatic } from './merge.ts';

/**
 * Gramado com marcações da Regra 1 (IFAB) nas dimensões do venue pack.
 * Listras de corte são ilustrativas. Textura desenhada em canvas (asset próprio, sem licença externa).
 */
/** Número de listras de corte dentro do campo (ilustrativo). */
const PITCH_STRIPES = 20;

export function buildPitch(lengthM: number, widthM: number, anisotropy: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pitch';
  const margin = 6; // área gramada além das linhas (ilustrativa)
  const L = lengthM + 2 * margin;
  const W = widthM + 2 * margin;
  const pxPerM = 20; // linha de 12 cm = 2,4 px: continua visível de longe com mipmap
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * pxPerM);
  canvas.height = Math.round(L * pxPerM);
  const c = canvas.getContext('2d');
  if (c) {
    const X = (x: number) => (x + W / 2) * pxPerM; // x domínio → px
    const Z = (z: number) => (L / 2 - z) * pxPerM; // +Z (norte) no topo da textura
    // Listras de corte transversais, simétricas em relação à linha do meio e alinhadas às linhas de fundo.
    // Ilustrativas: o padrão real muda de jogo para jogo (o LiDAR 2020 não mostra período de corte).
    const stripeM = lengthM / PITCH_STRIPES;
    for (let k = -Math.ceil(L / 2 / stripeM); k <= Math.ceil(L / 2 / stripeM) + PITCH_STRIPES; k++) {
      const z0 = -lengthM / 2 + k * stripeM;
      if (z0 > L / 2) break;
      c.fillStyle = ((k % 2) + 2) % 2 ? '#3f7a35' : '#4d8c40';
      c.fillRect(0, Z(z0 + stripeM), canvas.width, stripeM * pxPerM + 1);
    }
    // ruído fino de grama (determinístico)
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < canvas.width * canvas.height * 0.02; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      c.fillRect(rnd() * canvas.width, rnd() * canvas.height, 2, 2);
    }
    c.strokeStyle = 'rgba(255,255,255,0.96)';
    c.lineWidth = 0.12 * pxPerM;
    const hw = widthM / 2, hl = lengthM / 2;
    const rect = (x0: number, z0: number, x1: number, z1: number) => c.strokeRect(X(x0), Z(z1), X(x1) - X(x0), Z(z0) - Z(z1));
    rect(-hw, -hl, hw, hl);
    c.beginPath(); c.moveTo(X(-hw), Z(0)); c.lineTo(X(hw), Z(0)); c.stroke();
    c.beginPath(); c.arc(X(0), Z(0), 9.15 * pxPerM, 0, Math.PI * 2); c.stroke();
    const spot = (x: number, z: number) => { c.beginPath(); c.arc(X(x), Z(z), 0.18 * pxPerM, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); };
    spot(0, 0);
    for (const s of [1, -1]) {
      const gl = s * hl;
      rect(-20.16, s > 0 ? gl - 16.5 : gl, 20.16, s > 0 ? gl : gl + 16.5);
      rect(-9.16, s > 0 ? gl - 5.5 : gl, 9.16, s > 0 ? gl : gl + 5.5);
      const ps = gl - s * 11;
      spot(0, ps);
      // meia-lua: parte do círculo de 9,15 m fora da grande área
      const edge = gl - s * 16.5;
      const dz = Math.abs(edge - ps);
      const a = Math.acos(dz / 9.15);
      c.beginPath();
      const base = s > 0 ? Math.PI / 2 : -Math.PI / 2; // canvas: +y para baixo
      c.arc(X(0), Z(ps), 9.15 * pxPerM, base - a, base + a);
      c.stroke();
    }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      // quarto de círculo de 1 m voltado para dentro do campo (canvas: y para baixo, +Z no topo)
      const angX = -sx > 0 ? 0 : Math.PI;
      const angY = sz > 0 ? Math.PI / 2 : -Math.PI / 2;
      let a0 = Math.min(angX, angY), a1 = Math.max(angX, angY);
      if (a1 - a0 > Math.PI) [a0, a1] = [a1, a0 + 2 * Math.PI];
      c.beginPath();
      c.arc(X(sx * hw), Z(sz * hl), 1 * pxPerM, a0, a1);
      c.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  // polygonOffset: o piso do estádio (−0,02 m) e o terreno (−0,08 m) ficam logo abaixo; sem isso há z-fighting de longe
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.name = 'pitch-surface';
  g.add(mesh);
  // Traves (7,32 × 2,44 m, Regra 1)
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const netMat = netMaterial();
  for (const s of [1, -1]) {
    const goal = new THREE.Group();
    const r = 0.06;
    const post = new THREE.CylinderGeometry(r, r, 2.44, 8);
    for (const x of [-3.66, 3.66]) {
      const m = new THREE.Mesh(post, postMat);
      m.position.set(x, 1.22, 0);
      m.castShadow = true;
      goal.add(m);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 7.32 + 2 * r, 8), postMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 2.44, 0);
    bar.castShadow = true;
    goal.add(bar);
    // rede: malha de fios em textura com recorte alfa (a caixa translúcida parecia vidro)
    const net = new THREE.Mesh(netGeometry(7.32, 2.44, 2), netMat);
    net.position.set(0, 1.22, s * 1);
    goal.add(net);
    goal.position.z = s * (lengthM / 2);
    g.add(goal);
  }
  return mergeStatic(g);
}

/** Malha de ~20 cm; a repetição por face vai nas coordenadas de textura (ver netGeometry), para bastar um material. */
function netMaterial(): THREE.Material {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    x.strokeStyle = '#ffffff';
    x.lineWidth = 7;
    x.strokeRect(0, 0, 64, 64);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 1 });
}

/** Caixa da rede: 4 vértices por face, na ordem ±x, ±y, ±z. */
function netGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv');
  ([[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const).forEach(([a, b], face) => {
    for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * Math.round(a / 0.2), uv.getY(i) * Math.round(b / 0.2));
  });
  g.clearGroups();
  return g;
}

/** Faixa entre gramado e arquibancada: pista (contorno OSM) e piso. Estado atual da pista não verificado. */
export function buildTrack(inner: FourierCurve, outer: FourierCurve): THREE.Mesh {
  const n = 256;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = evalCurve(inner, i / n);
    const b = evalCurve(outer, i / n);
    pos.push(a[0], 0.02, a[1], b[0], 0.02, b[1]);
    const j = (i + 1) % n;
    idx.push(i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xa04f3c, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.receiveShadow = true;
  m.name = 'track';
  return m;
}
