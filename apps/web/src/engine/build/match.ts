import * as THREE from 'three';
import { mulberry32 } from '@m360/stadium-core';
import { SKIN, headGeometry, torsoGeometry } from './people.ts';

/**
 * Partida ILUSTRATIVA: 22 jogadores + bola em trajetórias suaves e determinísticas (seed + tempo virtual).
 * Não representa jogo real, escalação, transmissão ou placar.
 */
export class MatchSim {
  readonly group = new THREE.Group();
  private readonly players: { pos: THREE.Vector2; home: THREE.Vector2; phase: number; amp: number; yaw: number; stride: number }[] = [];
  private readonly parts: { shirt: THREE.InstancedMesh; shorts: THREE.InstancedMesh; head: THREE.InstancedMesh; legs: THREE.InstancedMesh };
  private readonly ball: THREE.Mesh;
  private time = 0;

  constructor(lengthM: number, widthM: number, seed = 7) {
    this.group.name = 'match-sim';
    const rnd = mulberry32(seed);
    // formação 4-4-2 genérica em coordenadas normalizadas (x: largura, z: comprimento)
    const f: [number, number][] = [[0, -0.46], [-0.3, -0.3], [-0.1, -0.33], [0.1, -0.33], [0.3, -0.3], [-0.3, -0.08], [-0.1, -0.12], [0.1, -0.12], [0.3, -0.08], [-0.1, 0.08], [0.1, 0.1]];
    const N = f.length * 2;
    const inst = (geo: THREE.BufferGeometry, count: number) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.75 }), count);
      m.castShadow = true;
      m.frustumCulled = false; // as posições mudam a cada quadro
      this.group.add(m);
      return m;
    };
    const shirt = torsoGeometry(0.62, 0.25, 0.18); shirt.translate(0, 0.92, 0);
    const shorts = torsoGeometry(0.3, 0.19, 0.22); shorts.translate(0, 0.68, 0);
    const leg = new THREE.CylinderGeometry(0.075, 0.05, 0.75, 5); leg.translate(0, -0.375, 0);
    this.parts = { shirt: inst(shirt, N), shorts: inst(shorts, N), head: inst(headGeometry(0.115, 1.68), N), legs: inst(leg, N * 2) };
    const kit = [{ shirt: '#f1efea', shorts: '#26262a' }, { shirt: '#2a5fb8', shorts: '#f1efea' }].map((k) => ({ shirt: new THREE.Color(k.shirt), shorts: new THREE.Color(k.shorts) }));
    const keeper = [new THREE.Color('#e0b030'), new THREE.Color('#3b9c6b')];
    for (const team of [0, 1] as const) {
      f.forEach(([nx, nz], k) => {
        const i = this.players.length;
        const home = new THREE.Vector2(nx * widthM * (team ? -1 : 1), nz * lengthM * (team ? -1 : 1));
        this.players.push({ pos: home.clone(), home, phase: rnd() * Math.PI * 2, amp: k === 0 ? 1.5 : 3 + rnd() * 6, yaw: team ? Math.PI : 0, stride: rnd() * 6 });
        const skin = SKIN[Math.floor(rnd() * SKIN.length)]!;
        this.parts.shirt.setColorAt(i, k === 0 ? keeper[team]! : kit[team]!.shirt);
        this.parts.shorts.setColorAt(i, kit[team]!.shorts);
        this.parts.head.setColorAt(i, skin);
        this.parts.legs.setColorAt(i * 2, skin);
        this.parts.legs.setColorAt(i * 2 + 1, skin);
      });
    }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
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
    this.ball.position.set(bx, 0.11 + Math.abs(Math.sin(t * 1.7)) * 0.4, bz);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    this.players.forEach((pl, i) => {
      const pull = pl.amp < 2 ? 0.04 : 0.25; // goleiro quase não sai do gol
      const x = pl.home.x + Math.sin(t * 0.4 + pl.phase) * pl.amp + (bx - pl.home.x) * pull;
      const z = pl.home.y + Math.cos(t * 0.33 + pl.phase) * pl.amp + (bz - pl.home.y) * pull;
      const dx = x - pl.pos.x, dz = z - pl.pos.y;
      const moved = Math.hypot(dx, dz);
      if (dt > 0 && moved > 1e-3) pl.yaw = Math.atan2(dx, dz);
      pl.pos.set(x, z);
      pl.stride += moved * 2.4; // passada proporcional ao deslocamento
      const swing = dt > 0 ? Math.sin(pl.stride) * Math.min(0.7, (moved / Math.max(dt, 1e-3)) * 0.16) : 0;
      m.compose(p.set(x, 0, z), q.setFromEuler(e.set(0, pl.yaw, 0)), one);
      for (const part of [this.parts.shirt, this.parts.shorts, this.parts.head]) part.setMatrixAt(i, m);
      for (const side of [-1, 1]) {
        p.set(x + Math.cos(pl.yaw) * 0.1 * side, 0.75, z - Math.sin(pl.yaw) * 0.1 * side);
        m.compose(p, q.setFromEuler(e.set(swing * side, pl.yaw, 0)), one);
        this.parts.legs.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m);
      }
    });
    for (const part of Object.values(this.parts)) part.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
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
    const geo = new THREE.PlaneGeometry(2.4, 1.6, 12, 4);
    geo.translate(1.2, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n float w = position.x / 2.4; transformed.z += sin(position.x * 2.6 - uTime * 3.0) * 0.18 * w;',
      );
    };
    const flags = new THREE.InstancedMesh(geo, mat, spots.length);
    const m4 = new THREE.Matrix4(), color = new THREE.Color();
    spots.forEach((s, i) => {
      flags.setMatrixAt(i, m4.makeRotationY(s.yaw).setPosition(s.x, s.y, s.z));
      flags.setColorAt(i, color.set(s.color));
    });
    this.group.add(flags);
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
