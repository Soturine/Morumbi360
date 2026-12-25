import * as THREE from 'three';

/**
 * Céu e luz ambiente a partir da mesma função: o que se vê no fundo é o que ilumina as sombras.
 * Gradiente próprio (sem HDRI nem textura externa). As cores são ilustrativas; a posição do sol é calculada
 * no core (NOAA). Não representa o tempo real.
 */
export interface SkyState {
  /** 0 = noite, 1 = dia. */
  readonly day: number;
  /** 0 = sol no horizonte, 1 = sol alto. */
  readonly warm: number;
  readonly sunDir: THREE.Vector3;
}

const lin = (hex: string) => new THREE.Color(hex);
const NIGHT = { zenith: lin('#070c1a'), horizon: lin('#2c3242'), ground: lin('#25262a') };
const DUSK = { zenith: lin('#4a6388'), horizon: lin('#f0b684'), ground: lin('#5a5048') };
const DAY = { zenith: lin('#3f7fc4'), horizon: lin('#c9dcea'), ground: lin('#8d8c80') };

const mix3 = (key: 'zenith' | 'horizon' | 'ground', s: SkyState) =>
  NIGHT[key].clone().lerp(DUSK[key].clone().lerp(DAY[key], THREE.MathUtils.smoothstep(s.warm, 0, 0.9)), s.day);

/** Cores do céu para um estado; a do horizonte também é a cor da névoa. */
export const skyColors = (s: SkyState) => ({ zenith: mix3('zenith', s), horizon: mix3('horizon', s), ground: mix3('ground', s) });

function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunTint: { value: new THREE.Color() }, disc: { value: 1 },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 zenith, horizon, ground, sunDir, sunTint; uniform float disc; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(horizon, zenith, pow(clamp(d.y, 0.0, 1.0), 0.55));
        c = mix(c, ground, smoothstep(0.0, -0.12, d.y));
        float a = max(dot(d, sunDir), 0.0);
        c += sunTint * (0.35 * pow(a, 6.0) + 0.6 * pow(a, 60.0)) * smoothstep(-0.12, 0.05, d.y);
        c += sunTint * disc * 6.0 * smoothstep(0.99985, 0.99995, a);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export class SkyEnvironment {
  readonly mesh: THREE.Mesh;
  private readonly mat = skyMaterial();
  private readonly probeMat = skyMaterial();
  private readonly probe = new THREE.Scene();
  private readonly pmrem: THREE.PMREMGenerator;
  private target: THREE.WebGLRenderTarget | null = null;

  constructor(renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene, radius = 2700) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), this.mat);
    this.mesh.name = 'sky';
    this.mesh.renderOrder = 2; // por último entre os opacos: só pinta os pixels em que nada foi desenhado
    this.mesh.frustumCulled = false;
    this.probe.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.probeMat));
    this.probeMat.uniforms.disc!.value = 0; // o disco do sol é a luz direcional; aqui duplicaria a energia
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  update(s: SkyState): { horizon: THREE.Color } {
    const c = skyColors(s);
    const tint = new THREE.Color(1, 0.55 + 0.4 * s.warm, 0.25 + 0.6 * s.warm).multiplyScalar(0.55 * s.day);
    // A luz ambiente é menos azul que o céu visível: a cidade e o concreto devolvem luz quente nas sombras.
    const grey = (x: THREE.Color) => { const l = 0.3 * x.r + 0.6 * x.g + 0.1 * x.b; return new THREE.Color(l * 1.03, l, l * 0.97); };
    for (const m of [this.mat, this.probeMat]) {
      const u = m.uniforms;
      if (m === this.probeMat) { c.zenith.lerp(grey(c.zenith), 0.62); c.horizon.lerp(grey(c.horizon), 0.45); }
      u.zenith!.value.copy(c.zenith); u.horizon!.value.copy(c.horizon); u.ground!.value.copy(c.ground);
      u.sunDir!.value.copy(s.sunDir); u.sunTint!.value.copy(tint);
    }
    this.target?.dispose();
    this.target = this.pmrem.fromScene(this.probe, 0.03);
    this.scene.environment = this.target.texture;
    return { horizon: skyColors(s).horizon };
  }

  dispose() {
    this.scene.environment = null;
    this.target?.dispose();
    this.pmrem.dispose();
    this.mat.dispose();
    this.probeMat.dispose();
    this.mesh.geometry.dispose();
    this.probe.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}
