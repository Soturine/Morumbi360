import * as THREE from 'three';

/** Rugosidade a partir da qual o reflexo do céu usa a mesma leitura da luz difusa. */
export const MATTE_ROUGHNESS = 0.8;

interface Patch { readonly chunk: string; readonly find: string | RegExp; readonly replace: string }

/**
 * Atalhos nos shaders do three.js para contas que não aparecem na tela:
 * - o material padrão lê o mapa do céu duas vezes por pixel, uma para a luz difusa e outra para o reflexo. Concreto,
 *   terreno, folhagem e tecido não têm reflexo definido: neles a segunda leitura vira a primeira;
 * - face virada contra o sol já é escura: não precisa consultar a sombra;
 * - com `shadow.radius` 0 (câmera longe, ponto do mapa menor que um pixel), uma leitura filtrada da sombra no lugar de cinco.
 */
const PATCHES: Record<string, Patch> = {
  matte: {
    chunk: 'lights_fragment_maps',
    find: 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
    replace: `vec3 iblRadiance;
    if ( roughness >= ${MATTE_ROUGHNESS.toFixed(2)} ) iblRadiance = iblIrradiance * RECIPROCAL_PI;
    else iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`,
  },
  facing: {
    chunk: 'lights_fragment_begin',
    find: '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
    replace: '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap[ i ]',
  },
  single: {
    chunk: 'shadowmap_pars_fragment',
    find: /if \( frustumTest \) \{(?=\s*(?:\/\/[^\n]*\s*)*vec2 texelSize)/,
    replace: 'if ( frustumTest && shadowRadius <= 0.0 ) {\n\t\t\t\tshadow = texture( shadowMap, shadowCoord.xyz );\n\t\t\t} else if ( frustumTest ) {',
  },
};

/** Aplica os atalhos uma vez; vale para todo material compilado depois. Devolve os que não encaixaram nesta versão do three.js. */
export function patchShaders(): string[] {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  const missing: string[] = [];
  for (const [name, { chunk, find, replace }] of Object.entries(PATCHES)) {
    const mark = `// m360-${name}\n`, src = chunks[chunk] ?? '';
    if (src.includes(mark)) continue;
    const out = src.replace(find, () => replace);
    if (out === src) missing.push(name); // o app funciona igual, só mais devagar
    else chunks[chunk] = mark + out;
  }
  if (missing.length) console.warn(`m360: atalhos de shader desligados nesta versão do three.js: ${missing.join(', ')}`);
  return missing;
}
