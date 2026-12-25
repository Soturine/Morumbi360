import * as THREE from 'three';
import type { Vec3 } from '@m360/stadium-core';

/** Blocos em volta do estádio. Mais blocos descartam melhor o que está fora da tela, mas custam mais chamadas de desenho. */
export const CHUNKS = 12;

/**
 * Distância (m) da câmera ao bloco a partir da qual cadeiras e torcida usam a malha simples. Em 1080p, a espessura
 * do encosto (5 cm) ocupa menos de 1 pixel a 70 m: as faces que a malha simples não tem não apareceriam.
 */
export const FAR_DETAIL_M = 70;

/** Distância (m) a partir da qual a torcida usa a malha mínima: em 1080p, uma pessoa sentada tem uns 3 × 4 pixels. */
export const TINY_DETAIL_M = 150;

/** Bloco (0 a CHUNKS − 1) de um ponto do campo, pelo ângulo em volta do centro. */
export const chunkOf = (x: number, z: number): number => Math.floor((((Math.atan2(x, z) / (2 * Math.PI)) % 1) + 1) % 1 * CHUNKS) % CHUNKS;

/** Distância da câmera à superfície da esfera que envolve o bloco; 0 ou menos = câmera dentro dela. */
export function distanceToChunk(eye: Vec3, sphere: THREE.Sphere): number {
  const { x, y, z } = sphere.center;
  return Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z) - sphere.radius;
}

/** Malha instanciada com versões da geometria para perto, longe e, se houver, muito longe; a esfera envolvente permite ao three.js pular o que está fora da tela. */
export interface DetailMesh { readonly mesh: THREE.InstancedMesh; readonly near: THREE.BufferGeometry; readonly far: THREE.BufferGeometry; readonly tiny?: THREE.BufferGeometry }

/** Escolhe a malha de cada bloco para uma câmera no frame do campo. */
export function updateDetail(items: readonly DetailMesh[], eye: Vec3) {
  for (const { mesh, near, far, tiny = far } of items) {
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
    const d = distanceToChunk(eye, mesh.boundingSphere!);
    mesh.geometry = d > TINY_DETAIL_M ? tiny : d > FAR_DETAIL_M ? far : near;
  }
}
