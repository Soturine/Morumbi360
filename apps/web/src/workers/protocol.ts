import type { DistanceMetrics, VisibilityResult } from '@m360/stadium-core';

export interface PositionMetrics {
  readonly positionId: string;
  readonly posture: 'seated' | 'standing';
  readonly distances: DistanceMetrics;
  readonly visibility: VisibilityResult;
  /** Visibilidade com torcida em pé à frente (cenário simulado). */
  readonly visibilityCrowdStanding: number;
  readonly cValueM: number | null;
  readonly shade: 'sun' | 'shade' | 'night' | null;
  readonly sunElevationDeg: number | null;
  /** Sol/sombra ao longo do jogo: minutos em relação ao horário escolhido (−30 a +120, de 15 em 15). */
  readonly shadeTimeline: readonly { readonly minute: number; readonly state: 'sun' | 'shade' | 'night' }[] | null;
  readonly computeMs: number;
}

export interface GridCell {
  readonly levelId: string;
  readonly row: number;
  readonly t: number;
  readonly value: number;
}

export type WorkerRequest =
  | { readonly type: 'init'; readonly pack: unknown }
  | { readonly type: 'position'; readonly job: number; readonly positionId: string; readonly posture: 'seated' | 'standing'; readonly whenLocal: string | null; readonly pose?: { yaw: number; pitch: number; vFovDeg: number }; readonly aspect?: number }
  | { readonly type: 'grid'; readonly job: number; readonly metric: 'visibility' | 'shade'; readonly whenLocal: string | null }
  | { readonly type: 'batch'; readonly job: number; readonly positionIds: readonly string[]; readonly whenLocal: string | null };

export type WorkerResponse =
  | { readonly type: 'ready'; readonly ms: number }
  | { readonly type: 'error'; readonly job: number | null; readonly message: string }
  | { readonly type: 'position'; readonly job: number; readonly result: PositionMetrics }
  | { readonly type: 'grid'; readonly job: number; readonly metric: 'visibility' | 'shade'; readonly cells: readonly GridCell[]; readonly ms: number }
  | { readonly type: 'batch'; readonly job: number; readonly results: readonly PositionMetrics[] }
  | { readonly type: 'progress'; readonly job: number; readonly done: number; readonly total: number };
