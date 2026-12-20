import * as THREE from 'three';

/**
 * Nuvens ilustrativas: cúpula com textura procedural (ruído determinístico). Não é previsão nem
 * registro do tempo; serve só de ambiente e é desligada por padrão.
 */
export class CloudDome {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor(radius = 2400) {
    this.mat = new THREE.MeshBasicMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: false, side: THREE.BackSide });
    // só a metade de cima, com a borda um pouco abaixo do horizonte para não aparecer recorte
    const geo = new THREE.SphereGeometry(radius, 64, 24, 0, Math.PI * 2, 0, Math.PI * 0.53);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'clouds';
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** day: 0 (noite) … 1 (dia). Nuvens escurecem e ficam mais discretas à noite. */
  setDaylight(day: number) {
    const c = new THREE.Color('#3a4150').lerp(new THREE.Color('#ffffff'), day);
    this.mat.color.copy(c);
    this.mat.opacity = 0.55 + 0.4 * day;
  }

  set visible(v: boolean) { this.mesh.visible = v; }
  get visible() { return this.mesh.visible; }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.map?.dispose();
    this.mat.dispose();
  }
}

/** Ruído de valor fractal, periódico em x (a cúpula dá a volta), com semente fixa. */
export function cloudAlpha(w: number, h: number, seed = 1234): Float32Array {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const octaves = [6, 12, 24, 48, 96].map((g) => ({ g, v: Array.from({ length: g * (g / 2 + 1) }, rnd) }));
  const out = new Float32Array(w * h);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      let sum = 0, amp = 0.5, norm = 0;
      for (const { g, v } of octaves) {
        const gh = g / 2;
        const fx = (i / w) * g, fy = (j / h) * gh;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = smooth(fx - x0), ty = smooth(fy - y0);
        const at = (x: number, y: number) => v[(y % (gh + 1)) * g + (x % g)]!;
        const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
        sum += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
        norm += amp;
        amp *= 0.5;
      }
      const n = sum / norm;
      // v perto de 0 = topo da cúpula: menos nuvem no zênite, mais perto do horizonte
      const band = 0.6 + 0.4 * (j / h);
      const cov = Math.min(1, Math.max(0, (n - 0.52) / 0.13)) * band;
      out[j * w + i] = cov;
    }
  }
  return out;
}

function cloudTexture(): THREE.Texture {
  const w = 1024, h = 192;
  const a = cloudAlpha(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(w, h);
    for (let k = 0; k < w * h; k++) {
      const v = a[k]!;
      const shade = 215 + 40 * v; // miolo mais claro
      img.data[k * 4] = shade;
      img.data[k * 4 + 1] = shade;
      img.data[k * 4 + 2] = Math.min(255, shade + 8);
      img.data[k * 4 + 3] = Math.round(255 * Math.pow(v, 0.8));
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
