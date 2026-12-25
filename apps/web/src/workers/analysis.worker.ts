/// <reference lib="webworker" />
import {
  type BowlModel, type Bvh, type Vec3, buildBowlModel, buildBvh, buildOcclusionMeshes, distanceMetrics, enuUpToField,
  eyeOf, headsInFront, inShadow, resolvePosition, rowCValue, SEATED, solarPosition, shiftProfile, STANDING, sunDirectionEnu,
  validateVenuePack, visibility, zonedToUtc, type VenuePack, makePosition,
} from '@m360/stadium-core';
import type { GridCell, PositionMetrics, WorkerRequest, WorkerResponse } from './protocol.ts';

let model: BowlModel | null = null;
let bvh: Bvh | null = null;
/** Com as placas de dia de jogo; a mesma referência de `bvh` quando o pack não tem placas. */
let matchBvh: Bvh | null = null;
const shifted = new Map<string, { model: BowlModel; bvh: Bvh }[]>();
let pack: VenuePack | null = null;
// último job por tipo: um pedido novo só cancela loops do mesmo tipo (GAP-07)
const latest = { position: 0, grid: 0, batch: 0 };

const post = (m: WorkerResponse) => (self as unknown as Worker).postMessage(m);

function localToUtc(whenLocal: string | null): Date | null {
  if (!whenLocal || !pack) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(whenLocal);
  if (!m) return null;
  return zonedToUtc(+m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, pack.geo.timezone);
}

function sunDirAt(utc: Date | null): { dir: Vec3; elevation: number } | null {
  if (!utc || !pack) return null;
  const sp = solarPosition(utc, pack.geo.lat, pack.geo.lon);
  return { dir: enuUpToField(pack.geo, sunDirectionEnu(sp)), elevation: sp.elevationDeg };
}

const sunDir = (whenLocal: string | null) => sunDirAt(localToUtc(whenLocal));

/** Minutos amostrados em relação ao horário escolhido: aquecimento, jogo e intervalo. */
const TIMELINE_MINUTES = [-30, -15, 0, 15, 30, 45, 60, 75, 90, 105, 120] as const;

function computePosition(
  positionId: string, postureId: 'seated' | 'standing', whenLocal: string | null,
  poseIn?: { yaw: number; pitch: number; vFovDeg: number }, aspect?: number, light = false,
): PositionMetrics {
  if (!model || !bvh || !pack) throw new Error('worker não inicializado');
  const t0 = performance.now();
  const pos = resolvePosition(model, positionId);
  if (!pos) throw new Error('posição inexistente nesta versão dos dados');
  const posture = postureId === 'standing' ? STANDING : SEATED;
  const eye = eyeOf(pos, posture);
  const pose = poseIn ? { eye, ...poseIn } : undefined;
  const vis = visibility(pack.field, bvh, eye, { withConvergence: !light, ...(light ? { nx: 17, nz: 26 } : {}), ...(pose && aspect ? { pose, aspect } : {}) });
  const coarse = { nx: 24, nz: 36 };
  const matchday = light || matchBvh === bvh ? null : visibility(pack.field, matchBvh!, eye, coarse).physicalVisibility;
  const crowd = light ? vis : visibility(pack.field, matchBvh!, eye, { ...coarse, dynamicSpheres: headsInFront(model, pos, STANDING) });
  const sun = sunDir(whenLocal);
  return {
    positionId: pos.id,
    posture: postureId,
    distances: distanceMetrics(pack.field, eye),
    visibility: vis,
    visibilityRange: light ? null : rangeFor(positionId, pos.levelId, posture, vis.physicalVisibility),
    visibilityMatchday: matchday,
    visibilityCrowdStanding: crowd.physicalVisibility,
    cValueM: rowCValue(model, pos.levelId, pos.row, pos.t, posture),
    shade: sun ? inShadow(bvh, eye, sun.dir) : null,
    sunElevationDeg: sun?.elevation ?? null,
    shadeTimeline: light ? null : timeline(eye, localToUtc(whenLocal)),
    computeMs: performance.now() - t0,
  };
}

/** Repete o cálculo com a arquibancada mais baixa e mais alta, na margem do nível de quem olha (malhas criadas no primeiro uso de cada nível). */
function rangeFor(positionId: string, levelId: string, posture: typeof SEATED, nominal: number): PositionMetrics['visibilityRange'] {
  let set = shifted.get(levelId);
  if (!set) {
    set = ([-1, 1] as const).flatMap((sign) => {
      const p = shiftProfile(pack!, levelId, sign);
      if (!p) return [];
      const m = buildBowlModel(p);
      return [{ model: m, bvh: buildBvh(buildOcclusionMeshes(m, 192).structure) }];
    });
    shifted.set(levelId, set);
  }
  if (!set.length) return null;
  const v = set.flatMap((s) => {
    const q = resolvePosition(s.model, positionId);
    return q ? [visibility(pack!.field, s.bvh, eyeOf(q, posture), { nx: 24, nz: 36 }).physicalVisibility] : [];
  });
  return { lo: Math.min(nominal, ...v), hi: Math.max(nominal, ...v) };
}

function timeline(eye: Vec3, utc: Date | null): PositionMetrics['shadeTimeline'] {
  if (!utc || !bvh) return null;
  return TIMELINE_MINUTES.map((minute) => {
    const s = sunDirAt(new Date(utc.getTime() + minute * 60000));
    return { minute, state: s ? inShadow(bvh!, eye, s.dir) : 'night' };
  });
}

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') {
      const t0 = performance.now();
      const v = validateVenuePack(msg.pack);
      if (!v.pack) throw new Error('pack inválido no worker');
      pack = v.pack;
      model = buildBowlModel(pack);
      const occ = buildOcclusionMeshes(model, 256);
      bvh = buildBvh(occ.structure);
      matchBvh = occ.matchday === occ.structure ? bvh : buildBvh(occ.matchday);
      shifted.clear();
      post({ type: 'ready', ms: performance.now() - t0 });
      return;
    }
    if (!model || !bvh || !pack) throw new Error('worker não inicializado');
    latest[msg.type] = Math.max(latest[msg.type], msg.job);
    if (msg.type === 'position') {
      post({ type: 'position', job: msg.job, result: computePosition(msg.positionId, msg.posture, msg.whenLocal, msg.pose, msg.aspect) });
      return;
    }
    if (msg.type === 'batch') {
      const results: PositionMetrics[] = [];
      for (const id of msg.positionIds) {
        results.push(computePosition(id, 'seated', msg.whenLocal, undefined, undefined, true));
        await new Promise((r) => setTimeout(r, 0));
        if (latest[msg.type] !== msg.job) return;
      }
      post({ type: 'batch', job: msg.job, results });
      return;
    }
    if (msg.type === 'grid') {
      const t0 = performance.now();
      const sun = msg.metric === 'shade' ? sunDir(msg.whenLocal) : null;
      const cells: GridCell[] = [];
      const tSteps = 120;
      const total = model.levels.reduce((s, l) => s + Math.ceil(l.profile.rows / 3), 0) * tSteps;
      let done = 0;
      for (const level of model.levels) {
        for (let row = 1; row <= level.profile.rows; row += 3) {
          for (let k = 0; k < tSteps; k++) {
            if (latest[msg.type] !== msg.job) return; // cancelado por job mais novo
            const t = (k + 0.5) / tSteps;
            const p = makePosition(model, level.id, row, t);
            if (!model.insideOuter([p.floor[0], p.floor[2]], 0.3)) { done++; continue; }
            const eye = eyeOf(p, SEATED);
            let value: number;
            if (msg.metric === 'visibility') value = visibility(pack.field, bvh, eye, { nx: 14, nz: 22 }).physicalVisibility;
            else value = !sun ? Number.NaN : inShadow(bvh, eye, sun.dir) === 'shade' ? 1 : 0;
            cells.push({ levelId: level.id, row, t, value });
            done++;
          }
          post({ type: 'progress', job: msg.job, done, total });
          // cede o controle para que mensagens novas (que cancelam este job) sejam processadas
          await new Promise((r) => setTimeout(r, 0));
          if (latest[msg.type] !== msg.job) return;
        }
      }
      post({ type: 'grid', job: msg.job, metric: msg.metric, cells, ms: performance.now() - t0 });
    }
  } catch (e) {
    post({ type: 'error', job: 'job' in msg ? msg.job : null, message: e instanceof Error ? e.message : String(e) });
  }
};
