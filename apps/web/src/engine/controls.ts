import * as THREE from 'three';
import { type CameraPose, constrainLook, easeInOutCubic, forwardFromYawPitch, lerpPose } from '@m360/stadium-core';
import { fieldToWorld, worldToField } from './frame.ts';

/**
 * Controle de câmera próprio (sem OrbitControls) com dois modos:
 *  - órbita: esferas em torno de um alvo, com amortecimento, pinça e teclado;
 *  - assento: posição fixa no olho, olhar livre limitado em torno da direção base.
 * Todo o estado (θ, alvo, poses) fica no FRAME DO CAMPO; só ao aplicar na câmera converte para o mundo
 * (frame.ts). Como o mundo deixou de ser espelhado, os sinais de arraste/teclado foram invertidos para manter
 * o mesmo comportamento na tela.
 * Transições interpoladas por pose; uma nova transição cancela a anterior.
 */
export interface OrbitState { radius: number; theta: number; phi: number; target: THREE.Vector3 }

export const ORBIT_LIMITS = { minRadius: 25, maxRadius: 650, minPhi: 0.08, maxPhi: 1.45 } as const;

/** Folga mínima da câmera de órbita sobre o terreno, em metros. */
export const ORBIT_GROUND_CLEARANCE_M = 3;

export class CameraController {
  /** Altura do terreno no frame do campo (x, z); definida quando o entorno com relevo é carregado. */
  groundAt: ((x: number, z: number) => number) | null = null;
  mode: 'orbit' | 'seat' = 'orbit';
  orbit: OrbitState = { radius: 360, theta: 0.6, phi: 0.95, target: new THREE.Vector3(0, 0, 0) };
  private orbitGoal: OrbitState = { radius: 360, theta: 0.6, phi: 0.95, target: new THREE.Vector3() };
  seatBase: CameraPose | null = null;
  seatLook = { yaw: 0, pitch: 0 };
  private transition: { from: CameraPose; to: CameraPose; start: number; dur: number; onDone?: () => void } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private lastPinch = 0;
  private dragMoved = 0;
  onChange: () => void = () => {};
  reducedMotion = false;

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly el: HTMLElement) {
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('keydown', this.onKey);
  }

  /** Distância percorrida no último arraste (px) — distingue clique de arraste. */
  get lastDragDistance() { return this.dragMoved; }

  get inTransition() { return this.transition !== null; }

  isAnimating(now: number): boolean {
    if (this.transition) return true;
    if (this.mode !== 'orbit') return false;
    const g = this.orbitGoal, o = this.orbit;
    return Math.abs(g.radius - o.radius) > 0.01 || Math.abs(g.theta - o.theta) > 1e-4 || Math.abs(g.phi - o.phi) > 1e-4 || g.target.distanceToSquared(o.target) > 1e-4 || now < 0;
  }

  resetOrbit() {
    this.orbitGoal = { radius: 360, theta: 0.6, phi: 0.95, target: new THREE.Vector3() };
    if (this.mode !== 'orbit') this.exitSeat();
    this.onChange();
  }

  setOrbitPreset(theta: number, phi: number, radius: number) {
    this.orbitGoal = { radius, theta, phi, target: new THREE.Vector3() };
    this.onChange();
  }

  currentPose(): CameraPose {
    const w = new THREE.Vector3();
    this.camera.getWorldDirection(w);
    const f = worldToField(w);
    return { eye: worldToField(this.camera.position), yaw: Math.atan2(f[0], f[2]), pitch: Math.asin(THREE.MathUtils.clamp(f[1], -1, 1)), vFovDeg: this.camera.fov };
  }

  enterSeat(pose: CameraPose, now: number) {
    const from = this.currentPose();
    this.mode = 'seat';
    this.seatBase = pose;
    this.seatLook = { yaw: pose.yaw, pitch: pose.pitch };
    this.startTransition(from, pose, now, 1100);
  }

  /** Atualiza pose do assento (postura/FOV) sem animação longa. */
  updateSeat(pose: CameraPose, now: number) {
    if (this.mode !== 'seat') return;
    const from = this.currentPose();
    this.seatBase = pose;
    const to: CameraPose = { ...pose, yaw: this.seatLook.yaw, pitch: this.seatLook.pitch };
    this.startTransition(from, to, now, 350);
  }

  exitSeat() {
    this.mode = 'orbit';
    this.seatBase = null;
    this.transition = null;
    // volta para uma vista elevada do mesmo lado em que a pessoa estava (contexto preservado)
    const [px, py, pz] = worldToField(this.camera.position);
    const p = { x: px, y: py, z: pz };
    const r = Math.min(ORBIT_LIMITS.maxRadius, Math.max(80, Math.hypot(px, py, pz)));
    this.orbit = { radius: r, theta: Math.atan2(p.x, p.z), phi: Math.min(ORBIT_LIMITS.maxPhi, Math.max(ORBIT_LIMITS.minPhi, Math.acos(THREE.MathUtils.clamp(p.y / r, -1, 1)))), target: new THREE.Vector3() };
    this.orbitGoal = { radius: 330, theta: this.orbit.theta, phi: 0.85, target: new THREE.Vector3() };
    this.onChange();
  }

  private startTransition(from: CameraPose, to: CameraPose, now: number, dur: number) {
    this.transition = { from, to, start: now, dur: this.reducedMotion ? 0 : dur };
    this.onChange();
  }

  /** Aplica estado à câmera. Retorna true se ainda há movimento (para render contínuo). */
  update(now: number, dt: number): boolean {
    if (this.transition) {
      const tr = this.transition;
      const u = tr.dur <= 0 ? 1 : Math.min(1, (now - tr.start) / tr.dur);
      this.applyPose(lerpPose(tr.from, tr.to, easeInOutCubic(u)));
      if (u >= 1) this.transition = null;
      return true;
    }
    if (this.mode === 'seat' && this.seatBase) {
      this.applyPose({ ...this.seatBase, yaw: this.seatLook.yaw, pitch: this.seatLook.pitch });
      return false;
    }
    const k = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 10);
    const o = this.orbit, g = this.orbitGoal;
    o.radius += (g.radius - o.radius) * k;
    o.theta += (g.theta - o.theta) * k;
    o.phi += (g.phi - o.phi) * k;
    o.target.lerp(g.target, k);
    const sp = new THREE.Vector3().setFromSphericalCoords(o.radius, o.phi, o.theta).add(o.target);
    // com relevo real, uma órbita baixa pode entrar no morro: a câmera fica sempre acima do chão
    if (this.groundAt) sp.y = Math.max(sp.y, this.groundAt(sp.x, sp.z) + ORBIT_GROUND_CLEARANCE_M);
    this.camera.position.copy(fieldToWorld([sp.x, sp.y, sp.z]));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(fieldToWorld([o.target.x, o.target.y, o.target.z]));
    return this.isAnimating(now);
  }

  private applyPose(p: CameraPose) {
    this.camera.position.copy(fieldToWorld(p.eye));
    const f = forwardFromYawPitch(p.yaw, p.pitch);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(fieldToWorld([p.eye[0] + f[0], p.eye[1] + f[1], p.eye[2] + f[2]]));
    if (Math.abs(this.camera.fov - p.vFovDeg) > 1e-3) {
      this.camera.fov = p.vFovDeg;
      this.camera.updateProjectionMatrix();
    }
  }

  private onDown = (e: PointerEvent) => {
    this.el.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.dragMoved = 0;
    this.lastPinch = 0;
  };

  private onMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.dragMoved += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (this.lastPinch > 0) this.zoomBy(this.lastPinch / d);
      this.lastPinch = d;
      return;
    }
    const s = 0.005;
    if (this.mode === 'seat' && this.seatBase) {
      const fovK = this.camera.fov / 60;
      const c = constrainLook(this.seatBase, this.seatLook.yaw - dx * s * fovK, this.seatLook.pitch + dy * s * fovK);
      this.seatLook = c;
      this.transition = null;
    } else if (e.shiftKey || e.buttons === 2) {
      this.pan(dx, dy);
    } else {
      this.orbitGoal.theta += dx * s;
      this.orbitGoal.phi = THREE.MathUtils.clamp(this.orbitGoal.phi - dy * s, ORBIT_LIMITS.minPhi, ORBIT_LIMITS.maxPhi);
    }
    this.onChange();
  };

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.lastPinch = 0;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomBy(Math.exp(e.deltaY * 0.0012));
  };

  zoomBy(f: number) {
    if (this.mode === 'seat') return; // no assento, zoom não muda a posição; FOV é controle explícito
    this.orbitGoal.radius = THREE.MathUtils.clamp(this.orbitGoal.radius * f, ORBIT_LIMITS.minRadius, ORBIT_LIMITS.maxRadius);
    this.onChange();
  }

  private pan(dx: number, dy: number) {
    const k = this.orbit.radius * 0.0015;
    const t = this.orbitGoal.theta;
    // direita da tela, no frame do campo (câmera no ângulo de campo t olhando para o alvo)
    const right = new THREE.Vector3(-Math.cos(t), 0, Math.sin(t));
    const fwd = new THREE.Vector3(Math.sin(t), 0, Math.cos(t));
    this.orbitGoal.target.addScaledVector(right, -dx * k).addScaledVector(fwd, -dy * k);
    this.orbitGoal.target.clampLength(0, 160);
  }

  private onKey = (e: KeyboardEvent) => {
    const step = 0.08;
    let handled = true;
    if (this.mode === 'seat' && this.seatBase) {
      const look = { ...this.seatLook };
      if (e.key === 'ArrowLeft') look.yaw -= step;
      else if (e.key === 'ArrowRight') look.yaw += step;
      else if (e.key === 'ArrowUp') look.pitch += step;
      else if (e.key === 'ArrowDown') look.pitch -= step;
      else handled = false;
      if (handled) this.seatLook = constrainLook(this.seatBase, look.yaw, look.pitch);
    } else {
      if (e.key === 'ArrowLeft') this.orbitGoal.theta -= step;
      else if (e.key === 'ArrowRight') this.orbitGoal.theta += step;
      else if (e.key === 'ArrowUp') this.orbitGoal.phi = Math.max(ORBIT_LIMITS.minPhi, this.orbitGoal.phi - step);
      else if (e.key === 'ArrowDown') this.orbitGoal.phi = Math.min(ORBIT_LIMITS.maxPhi, this.orbitGoal.phi + step);
      else if (e.key === '+' || e.key === '=') this.zoomBy(0.85);
      else if (e.key === '-' || e.key === '_') this.zoomBy(1.18);
      else handled = false;
    }
    if (handled) {
      e.preventDefault();
      this.onChange();
    }
  };

  dispose() {
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onUp);
    this.el.removeEventListener('wheel', this.onWheel);
    this.el.removeEventListener('keydown', this.onKey);
  }
}
