import { DEG, type Vec3, add3, norm3, sub3 } from '../math.ts';
import type { ObservationPosition, Posture } from '../geometry/bowl.ts';

/**
 * Pose de câmera em primeira pessoa. Orientação representada por yaw/pitch (rad) com ordem
 * explícita: yaw em torno de +Y (0 = olhando para +Z, positivo gira para +X), depois pitch
 * (positivo = olhar para cima). Sem roll.
 */
export interface CameraPose {
  readonly eye: Vec3;
  readonly yaw: number;
  readonly pitch: number;
  /** FOV vertical nominal em graus. A comparação justa usa o mesmo valor nos dois lados. */
  readonly vFovDeg: number;
}

export const DEFAULT_VFOV_DEG = 60;
export const FOV_LIMITS = { min: 30, max: 90 } as const;

export function eyeOf(pos: ObservationPosition, posture: Posture): Vec3 {
  return [pos.floor[0], pos.floor[1] + posture.eyeHeightM, pos.floor[2]];
}

export function forwardFromYawPitch(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
}

export function yawPitchFromDirection(d: Vec3): { yaw: number; pitch: number } {
  const n = norm3(d);
  return { yaw: Math.atan2(n[0], n[2]), pitch: Math.asin(Math.max(-1, Math.min(1, n[1]))) };
}

export function lookAtPose(eye: Vec3, target: Vec3, vFovDeg = DEFAULT_VFOV_DEG): CameraPose {
  const { yaw, pitch } = yawPitchFromDirection(sub3(target, eye));
  return { eye, yaw, pitch, vFovDeg: clampFov(vFovDeg) };
}

/** Pose padrão: olhos na posição, mirando o centro do campo. */
export function seatPose(pos: ObservationPosition, posture: Posture, vFovDeg = DEFAULT_VFOV_DEG): CameraPose {
  return lookAtPose(eyeOf(pos, posture), [0, 0, 0], vFovDeg);
}

export function clampFov(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_VFOV_DEG;
  return Math.min(FOV_LIMITS.max, Math.max(FOV_LIMITS.min, v));
}

/** Limita a orientação livre no modo assento: ±maxYaw ao redor da direção base e pitch em [-70°, 45°]. */
export function constrainLook(base: CameraPose, yaw: number, pitch: number, maxYawDeg = 150): { yaw: number; pitch: number } {
  let dy = yaw - base.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  const m = maxYawDeg * DEG;
  dy = Math.max(-m, Math.min(m, dy));
  return { yaw: base.yaw + dy, pitch: Math.max(-70 * DEG, Math.min(45 * DEG, pitch)) };
}

export function hFovFromV(vFovDeg: number, aspect: number): number {
  return (2 * Math.atan(Math.tan((vFovDeg * DEG) / 2) * aspect)) / DEG;
}
export function vFovFromH(hFovDeg: number, aspect: number): number {
  return (2 * Math.atan(Math.tan((hFovDeg * DEG) / 2) / aspect)) / DEG;
}

/** Projeção: retorna coordenadas normalizadas [-1,1] ou null se atrás da câmera. */
export function projectToNdc(pose: CameraPose, aspect: number, p: Vec3): [number, number] | null {
  const f = forwardFromYawPitch(pose.yaw, pose.pitch);
  const right: Vec3 = [Math.cos(pose.yaw), 0, -Math.sin(pose.yaw)];
  const up: Vec3 = [
    -Math.sin(pose.pitch) * Math.sin(pose.yaw),
    Math.cos(pose.pitch),
    -Math.sin(pose.pitch) * Math.cos(pose.yaw),
  ];
  const d = sub3(p, pose.eye);
  const zc = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (zc <= 1e-6) return null;
  const xc = d[0] * right[0] + d[1] * right[1] + d[2] * right[2];
  const yc = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
  const ty = Math.tan((pose.vFovDeg * DEG) / 2);
  // Convenção: +X da tela à direita do observador. Com Y up e olhando para +Z, a direita é -X.
  return [-xc / (zc * ty * aspect), yc / (zc * ty)];
}

/** Interpolação de pose (posição linear, yaw pelo menor arco, FOV linear). */
export function lerpPose(a: CameraPose, b: CameraPose, u: number): CameraPose {
  const k = Math.min(1, Math.max(0, u));
  let dy = b.yaw - a.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  return {
    eye: add3(a.eye, [(b.eye[0] - a.eye[0]) * k, (b.eye[1] - a.eye[1]) * k, (b.eye[2] - a.eye[2]) * k]),
    yaw: a.yaw + dy * k,
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    vFovDeg: a.vFovDeg + (b.vFovDeg - a.vFovDeg) * k,
  };
}

export const easeInOutCubic = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
