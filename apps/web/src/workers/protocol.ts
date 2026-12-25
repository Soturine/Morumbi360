import type { DistanceMetrics, VisibilityResult } from '@m360/stadium-core';

export interface PositionMetrics {
  readonly positionId: string;
  readonly posture: 'seated' | 'standing';
  readonly distances: DistanceMetrics;
  readonly visibility: VisibilityResult;
  /** Visibilidade se a arquibancada inteira estiver mais baixa ou mais alta que a modelada, na incerteza do perfil do nível de quem olha. null = sem margem. */
  readonly visibilityRange: { readonly lo: number; readonly hi: number } | null;
  /** Visibilidade com as placas móveis de dia de jogo (null se o pack não tem placas). */
  readonly visibilityMatchday: number | null;
  /** Dia de jogo com torcida em pé à frente (cenário simulado; inclui as placas). */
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
