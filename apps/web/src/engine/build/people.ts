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

export function headGeometry(radius: number, y: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, 6, 4);
  g.scale(0.9, 1.12, 1);
  g.translate(0, y, 0);
  return g;
}

/** Torcedor sentado: tronco, coxas à frente. A cabeça é outra malha, para ter cor própria. */
export function seatedBodyGeometry(): THREE.BufferGeometry {
  const torso = torsoGeometry(0.55, 0.21, 0.16);
  const legs = new THREE.BoxGeometry(0.32, 0.13, 0.42);
  legs.translate(0, 0.06, 0.24);
  const m = mergeGeometries([torso, legs]);
  torso.dispose();
  legs.dispose();
  return m;
}
