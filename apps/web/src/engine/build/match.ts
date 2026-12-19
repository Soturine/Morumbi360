import * as THREE from 'three';
import { mulberry32 } from '@m360/stadium-core';

/**
 * Partida ILUSTRATIVA: 22 jogadores + bola em trajetórias suaves e determinísticas (seed + tempo virtual).
 * Não representa jogo real, escalação, transmissão ou placar.
 */
export class MatchSim {
  readonly group = new THREE.Group();
  private readonly players: { mesh: THREE.Mesh; home: THREE.Vector2; phase: number; amp: number; team: 0 | 1 }[] = [];
  private readonly ball: THREE.Mesh;
  private time = 0;

  constructor(lengthM: number, widthM: number, seed = 7) {
    this.group.name = 'match-sim';
    const rnd = mulberry32(seed);
    const geo = new THREE.CapsuleGeometry(0.28, 1.1, 3, 8);
    geo.translate(0, 0.83, 0);
    const mats = [
      new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: '#2456c4', roughness: 0.6 }),
    ];
    // formação 4-4-2 genérica em coordenadas normalizadas (x: largura, z: comprimento)
    const f: [number, number][] = [[0, -0.46], [-0.3, -0.3], [-0.1, -0.33], [0.1, -0.33], [0.3, -0.3], [-0.3, -0.08], [-0.1, -0.12], [0.1, -0.12], [0.3, -0.08], [-0.1, 0.08], [0.1, 0.1]];
    for (const team of [0, 1] as const) {
      for (const [nx, nz] of f) {
        const home = new THREE.Vector2(nx * widthM * (team ? -1 : 1), nz * lengthM * (team ? -1 : 1));
        const mesh = new THREE.Mesh(geo, mats[team]);
        mesh.castShadow = true;
        this.players.push({ mesh, home, phase: rnd() * Math.PI * 2, amp: 3 + rnd() * 6, team });
        this.group.add(mesh);
      }
    }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
    this.ball.castShadow = true;
    this.group.add(this.ball);
    this.step(0);
  }

  /** Avança o tempo virtual (s). */
  step(dt: number) {
    this.time += dt;
    const t = this.time;
    const bx = Math.sin(t * 0.13) * 22 + Math.sin(t * 0.37) * 6;
    const bz = Math.sin(t * 0.07 + 1) * 35 + Math.sin(t * 0.29) * 8;
    this.ball.position.set(bx, 0.22 + Math.abs(Math.sin(t * 1.7)) * 0.4, bz);
    for (const p of this.players) {
      const pull = 0.25;
      const x = p.home.x + Math.sin(t * 0.4 + p.phase) * p.amp + (bx - p.home.x) * pull;
      const z = p.home.y + Math.cos(t * 0.33 + p.phase) * p.amp + (bz - p.home.y) * pull;
      const dx = x - p.mesh.position.x, dz = z - p.mesh.position.z;
      p.mesh.position.set(x, 0, z);
      if (dx * dx + dz * dz > 1e-6) p.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}

/** Bandeiras ilustrativas com ondulação por vertex shader (tempo virtual). */
export class FlagLayer {
  readonly group = new THREE.Group();
  private readonly uniforms = { uTime: { value: 0 } };
  constructor(spots: { x: number; y: number; z: number; yaw: number; color: string }[]) {
    this.group.name = 'flags';
    const geo = new THREE.PlaneGeometry(6, 3.5, 24, 8);
    geo.translate(3, 0, 0);
    for (const s of spots) {
      const mat = new THREE.MeshStandardMaterial({ color: s.color, side: THREE.DoubleSide, roughness: 0.8 });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = this.uniforms.uTime;
        shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n float w = position.x / 6.0; transformed.z += sin(position.x * 1.3 - uTime * 3.0) * 0.35 * w;',
        );
      };
      const m = new THREE.Mesh(geo, mat);
      m.position.set(s.x, s.y, s.z);
      m.rotation.y = s.yaw;
      this.group.add(m);
    }
  }
  step(t: number) {
    this.uniforms.uTime.value = t;
  }
  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
  }
}
