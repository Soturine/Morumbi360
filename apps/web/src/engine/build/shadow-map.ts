import * as THREE from 'three';

/** Metade do lado (m) da área em volta do campo que o mapa de sombras cobre. */
export const SHADOW_HALF_M = 170;
const SIZES = [2048, 3072, 4096] as const;

/**
 * Resolução do mapa de sombras para uma câmera a `distanceM` do centro do campo: a menor em que um ponto do mapa não
 * passa de um pixel da tela, até o limite da qualidade. De longe, um mapa maior não aparece e custa caro para ler.
 * `current` evita trocar de um lado para o outro quando a câmera para perto do limite.
 */
export function shadowMapSize(maxSize: number, distanceM: number, heightPx: number, fovDeg: number, current = 0): number {
  const pixelM = (2 * distanceM * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)) / Math.max(1, heightPx);
  const fits = (size: number, slack: number) => size >= maxSize || (2 * SHADOW_HALF_M) / size <= pixelM * slack;
  const best = Math.min(maxSize, SIZES.find((s) => fits(s, 1)) ?? maxSize);
  return current > 0 && current <= maxSize && best > current && fits(current, 1.1) ? current : best;
}

/**
 * O mesmo mapa que o three.js criaria para PCF, com profundidade de 16 bits em vez de 32: nos 890 m entre os planos da luz
 * são 1,4 cm por passo, bem abaixo da folga usada contra manchas, e cada leitura ocupa metade da memória.
 */
export function createShadowMap(size: number): THREE.WebGLRenderTarget {
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
  depth.format = THREE.DepthFormat;
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(size, size, { depthTexture: depth });
}
