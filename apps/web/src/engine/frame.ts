import * as THREE from 'three';
import type { Vec3 } from '@m360/stadium-core';

/**
 * Frame do campo (core) × mundo do three.js.
 *
 * O core usa X = leste, Y = cima, Z = norte. Fisicamente leste × cima = SUL, mas no three.js (destro)
 * X × Y = +Z. Desenhar as coordenadas do campo direto no three.js produz a imagem ESPELHADA do estádio:
 * vendo do leste, o sul aparecia à direita (na foto aérea de 2022, as piscinas do clube, ao sul, aparecem à
 * esquerda). Corrigido em 2026-12-19 (ciclo 7): todo conteúdo no frame do campo fica sob um grupo com
 * scale.z = −1, e câmera, picking e luzes convertem nas bordas. Os dados e o core não mudam.
 */
export const fieldToWorld = (p: readonly [number, number, number]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], -p[2]);
export const worldToField = (v: THREE.Vector3): Vec3 => [v.x, v.y, -v.z];

export function createFieldRoot(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'field-frame';
  g.scale.set(1, 1, -1);
  return g;
}
