import * as THREE from 'three';

/** Rugosidade a partir da qual o reflexo do céu usa a mesma leitura da luz difusa. */
export const MATTE_ROUGHNESS = 0.8;

const LOOKUP = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );';

/**
 * Concreto, terreno, folhagem e tecido não têm reflexo definido, mas o material padrão lê o mapa do céu duas vezes por
 * pixel: uma para a luz difusa, outra para o reflexo. Nas superfícies foscas, a segunda leitura vira a primeira
 * (o mapa mais borrado, na direção da normal). Vale para todos os materiais criados depois da chamada.
 */
export function useMatteReflections() {
  const chunk = THREE.ShaderChunk as Record<string, string>;
  const src = chunk.lights_fragment_maps!;
  if (src.includes('m360-matte')) return;
  if (!src.includes(LOOKUP)) { console.warn('m360: o shader do three.js mudou; reflexo simplificado desligado'); return; }
  chunk.lights_fragment_maps = src.replace(LOOKUP, `// m360-matte
    vec3 iblRadiance;
    if ( roughness >= ${MATTE_ROUGHNESS.toFixed(2)} ) iblRadiance = iblIrradiance * RECIPROCAL_PI;
    else iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);
}
