import * as THREE from 'three';

/** Material sem textura, emissão nem transparência: duas cores diferentes cabem no mesmo desenho, com a cor em cada vértice. */
const isPlain = (m: THREE.Material): m is THREE.MeshStandardMaterial =>
  m.type === 'MeshStandardMaterial' && !m.transparent && !m.vertexColors
  && !(m as THREE.MeshStandardMaterial).map && !(m as THREE.MeshStandardMaterial).emissiveMap && (m as THREE.MeshStandardMaterial).emissive.getHex() === 0;

interface Part { readonly geometry: THREE.BufferGeometry; readonly matrix: THREE.Matrix4; readonly start: number; readonly count: number; readonly color: THREE.Color }
interface Bucket { readonly plain: boolean; readonly material: THREE.Material; readonly cast: boolean; readonly receive: boolean; readonly parts: Part[] }

/**
 * Junta as malhas paradas de um grupo que podem ser desenhadas de uma vez. Cada malha solta é uma chamada de desenho a
 * mais por quadro, e na GPU integrada esse envio pesa tanto quanto os pixels. A imagem não muda. Instâncias e linhas
 * ficam como estão; materiais com textura ou brilho só se juntam com eles mesmos, para continuarem ajustáveis.
 */
export function mergeStatic(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map<string, Bucket>();
  const old: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    const geometry = o.geometry as THREE.BufferGeometry;
    const total = geometry.index?.count ?? geometry.getAttribute('position').count;
    const matrix = toRoot.clone().multiply(o.matrixWorld);
    const pieces = Array.isArray(o.material)
      ? geometry.groups.map((g) => ({ material: (o.material as THREE.Material[])[g.materialIndex ?? 0]!, start: g.start, count: g.count }))
      : [{ material: o.material as THREE.Material, start: 0, count: total }];
    for (const { material, start, count } of pieces) {
      const plain = isPlain(material);
      const key = [
        plain ? [material.roughness, material.metalness, material.side, material.polygonOffset, material.polygonOffsetFactor, material.polygonOffsetUnits, material.flatShading, material.depthTest, material.depthWrite].join() : material.uuid,
        o.castShadow, o.receiveShadow, o.renderOrder,
      ].join('|');
      let b = buckets.get(key);
      if (!b) buckets.set(key, b = { plain, material, cast: o.castShadow, receive: o.receiveShadow, parts: [] });
      b.parts.push({ geometry, matrix, start, count, color: plain ? material.color : new THREE.Color(1, 1, 1) });
    }
    old.push(o);
  });
  const merged = [...buckets.values()].map((b) => {
    let material = b.material;
    if (b.plain) {
      material = b.material.clone();
      material.vertexColors = true;
      (material as THREE.MeshStandardMaterial).color.setRGB(1, 1, 1);
    }
    const mesh = new THREE.Mesh(joinParts(b.parts, b.plain), material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    mesh.name = `${root.name}-merged`;
    return mesh;
  });
  for (const o of old) {
    o.removeFromParent();
    o.geometry.dispose();
  }
  for (const m of merged) root.add(m);
  return root;
}

function joinParts(parts: readonly Part[], colors: boolean): THREE.BufferGeometry {
  const n = parts.reduce((s, p) => s + p.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const extra = colors ? new Float32Array(n * 3) : new Float32Array(n * 2);
  const v = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  let k = 0;
  for (const { geometry, matrix, start, count, color } of parts) {
    const p = geometry.getAttribute('position'), nn = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv'), idx = geometry.index;
    normalMatrix.getNormalMatrix(matrix);
    for (let i = start; i < start + count; i++, k++) {
      const j = idx ? idx.getX(i) : i;
      v.fromBufferAttribute(p, j).applyMatrix4(matrix).toArray(pos, k * 3);
      v.fromBufferAttribute(nn, j).applyMatrix3(normalMatrix).normalize().toArray(nor, k * 3);
      if (colors) color.toArray(extra, k * 3);
      else if (uv) extra.set([uv.getX(j), uv.getY(j)], k * 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute(colors ? 'color' : 'uv', new THREE.BufferAttribute(extra, colors ? 3 : 2));
  return g;
}
