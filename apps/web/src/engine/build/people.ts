import * as THREE from 'three';
import { mergeGeometries } from './seats.ts';

/** Tons de pele variados para as figuras ilustrativas. */
export const SKIN = ['#8d5a3b', '#c68a62', '#5b3a29', '#e0ac86', '#a56b46'].map((h) => new THREE.Color(h));

/** Tronco afunilado (ombros mais largos), com os pés em y = 0 local. Poucos triângulos: são milhares. */
export function torsoGeometry(height: number, shoulder: number, waist: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(shoulder, waist, height, 6, 1);
  g.scale(1, 1, 0.62);
  g.translate(0, height / 2, 0);
  return g;
}

export function headGeometry(radius: number, y: number, detail = 6): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.7));
  g.scale(0.9, 1.12, 1);
  g.translate(0, y, 0);
  return g;
}

/** Tronco arredondado com ombros e pescoço, para as poucas figuras a poucos metros da câmera. */
function nearTorso(): THREE.BufferGeometry {
  const outline = [[0.15, 0], [0.17, 0.2], [0.205, 0.4], [0.2, 0.47], [0.15, 0.53], [0.06, 0.56], [0.05, 0.62]] as const;
  const g = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 16);
  g.scale(1, 1, 0.62);
  return g;
}

/** Torcedor sentado: tronco, coxas à frente. A cabeça é outra malha, para ter cor própria. */
export function seatedBodyGeometry(near = false): THREE.BufferGeometry {
  const torso = near ? nearTorso() : torsoGeometry(0.55, 0.21, 0.16);
  const legs = new THREE.BoxGeometry(0.32, 0.13, 0.42);
  legs.translate(0, 0.06, 0.24);
  const m = mergeGeometries([torso, legs]);
  torso.dispose();
  legs.dispose();
  return m;
}

/** Figuras vistas de longe: cone truncado de 5 lados, só o topo das pernas, e cabeça de octaedro (20 triângulos ao todo). */
export function farBodyGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CylinderGeometry(0.21, 0.16, 0.55, 5, 1, true);
  torso.scale(1, 1, 0.62);
  torso.translate(0, 0.275, 0);
  const legs = new THREE.PlaneGeometry(0.32, 0.42);
  legs.rotateX(-Math.PI / 2);
  legs.translate(0, 0.125, 0.24);
  const m = mergeGeometries([torso, legs]);
  torso.dispose();
  legs.dispose();
  return m;
}

export function farHeadGeometry(radius: number, y: number): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(radius * 1.1);
  g.translate(0, y, 0);
  return g;
}

/** Figuras de poucos pixels: tronco de 3 lados com a face larga para as costas e topo das pernas (8 triângulos). */
export function tinyBodyGeometry(): THREE.BufferGeometry {
  const torso = new THREE.CylinderGeometry(0.24, 0.19, 0.55, 3, 1, true);
  torso.scale(1, 1, 0.62);
  torso.translate(0, 0.275, 0.02);
  const legs = new THREE.PlaneGeometry(0.32, 0.42);
  legs.rotateX(-Math.PI / 2);
  legs.translate(0, 0.125, 0.24);
  const m = mergeGeometries([torso, legs]);
  torso.dispose();
  legs.dispose();
  return m;
}

/** Cabeça de poucos pixels: pirâmide de 4 lados que cobre a mesma altura (4 triângulos). */
export function tinyHeadGeometry(radius: number, y: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(radius * 1.15, radius * 2, 4, 1, true);
  g.translate(0, y, 0);
  return g;
}
