import { z } from 'zod';
import { Evidence } from './contracts.ts';

/**
 * Entorno do estádio (ruas, áreas, edificações) em frame do campo, para orientação visual.
 * Não participa de métricas de visibilidade.
 *
 * Os dados ficam em DOIS arquivos, um por licença (ADR-031): `ContextStreets` (OpenStreetMap, ODbL) e
 * `ContextSurface` (relevo, edificações e árvores do LiDAR, CC BY-SA). Cada tipo de dado vem inteiro de uma fonte só.
 * `mergeContext` junta os dois apenas em memória, para desenhar a cena.
 */
export const CONTEXT_SCHEMA_VERSION = '2.0.0' as const;
const XZ = z.tuple([z.number().finite(), z.number().finite()]);

export const ContextRoad = z.object({
  osm: z.string().optional(),
  name: z.string().optional(),
  kind: z.enum(['major', 'minor', 'service', 'path']),
  widthM: z.number().positive(),
  pathXZ: z.array(XZ).min(2),
});
export const ContextArea = z.object({
  osm: z.string().optional(),
  name: z.string().optional(),
  kind: z.enum(['club', 'pool', 'pitch', 'parking', 'park', 'wood', 'building', 'residential']),
  polygonXZ: z.array(XZ).min(3),
  /** Altura (m) só para edificações; medida no LiDAR (source 'lidar') ou estimada quando o OSM não informa. */
  heightM: z.number().positive().optional(),
  /** Origem da geometria (padrão: OSM). */
  source: z.enum(['osm', 'lidar']).optional(),
  /** Cor média do telhado (LiDAR colorido), só para edificações. */
  roofColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
/** Árvore isolada (copa) medida no LiDAR: posição do topo, altura acima do solo e raio da copa. */
export const ContextTree = z.object({
  atXZ: XZ,
  heightM: z.number().positive(),
  crownRadiusM: z.number().positive(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
export const ContextLabel = z.object({ text: z.string().min(1), atXZ: XZ, kind: z.enum(['road', 'area']) });

/** Grade de alturas (m, relativas ao nível do gramado) no frame do campo; linhas ao longo de +Z. */
export const ContextTerrain = z.object({
  originXZ: XZ,
  stepM: z.number().positive(),
  nx: z.number().int().min(2),
  nz: z.number().int().min(2),
  /** Alturas em decímetros, índice = iz * nx + ix. */
  heightsDm: z.array(z.number().int()),
  /** Altitude (m) correspondente a y = 0 no modelo. */
  referenceElevationM: z.number(),
  /** Raio (m além da envoltória) aplainado no nível do estádio. */
  flattenMarginM: z.number().nonnegative(),
  attribution: z.string(),
  evidence: Evidence,
}).refine((t) => t.heightsDm.length === t.nx * t.nz, 'heightsDm deve ter nx × nz valores');
export type ContextTerrain = z.infer<typeof ContextTerrain>;

/** Altura do terreno (m) por interpolação bilinear; fora da grade usa a borda. */
export function terrainHeight(t: ContextTerrain, x: number, z: number): number {
  const fx = Math.min(t.nx - 1.000001, Math.max(0, (x - t.originXZ[0]) / t.stepM));
  const fz = Math.min(t.nz - 1.000001, Math.max(0, (z - t.originXZ[1]) / t.stepM));
  const ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz;
  const h = (i: number, j: number) => t.heightsDm[j * t.nx + i]! / 10;
  return (h(ix, iz) * (1 - ax) + h(ix + 1, iz) * ax) * (1 - az) + (h(ix, iz + 1) * (1 - ax) + h(ix + 1, iz + 1) * ax) * az;
}

/** Arquivo 1 (ex.: `context-osm.json`): ruas, áreas e rótulos. */
export const ContextStreets = z.object({
  schemaVersion: z.literal(CONTEXT_SCHEMA_VERSION),
  venueId: z.string(),
  license: z.string().min(1),
  attribution: z.string().min(1),
  osmBaseTimestamp: z.string().optional(),
  radiusM: z.number().positive(),
  evidence: Evidence,
  roads: z.array(ContextRoad),
  areas: z.array(ContextArea),
  labels: z.array(ContextLabel),
});
export type ContextStreets = z.infer<typeof ContextStreets>;

/** Arquivo 2 (ex.: `context-surface.json`): relevo, edificações e árvores medidos no LiDAR. */
export const ContextSurface = z.object({
  schemaVersion: z.literal(CONTEXT_SCHEMA_VERSION),
  venueId: z.string(),
  license: z.string().min(1),
  attribution: z.string().min(1),
  evidence: Evidence,
  buildings: z.array(ContextArea.refine((a) => a.kind === 'building' && a.osm === undefined, 'só edificações que não vêm do OSM')),
  trees: z.array(ContextTree),
  terrain: ContextTerrain.optional(),
});
export type ContextSurface = z.infer<typeof ContextSurface>;

/** Entorno pronto para desenhar (só em memória; nunca é gravado como um arquivo único). */
export interface VenueContext {
  readonly venueId: string;
  readonly attributions: readonly string[];
  readonly roads: readonly ContextRoad[];
  readonly areas: readonly ContextArea[];
  readonly labels: readonly z.infer<typeof ContextLabel>[];
  readonly terrain?: ContextTerrain;
  readonly trees?: readonly ContextTree[];
}

/**
 * Junta os dois arquivos em memória. Se o arquivo de superfície traz edificações, elas substituem TODAS as do OSM:
 * misturar as duas fontes no mesmo tipo de dado sairia do caso previsto na diretriz "Collective Database" da OSMF.
 */
export function mergeContext(streets: ContextStreets, surface: ContextSurface | null): VenueContext {
  if (surface && surface.venueId !== streets.venueId) throw new Error(`entorno de estádios diferentes: ${streets.venueId} e ${surface.venueId}`);
  const areas = surface?.buildings.length ? [...streets.areas.filter((a) => a.kind !== 'building'), ...surface.buildings] : streets.areas;
  return {
    venueId: streets.venueId,
    attributions: [streets.attribution, ...(surface ? [surface.attribution] : [])],
    roads: streets.roads,
    areas,
    labels: streets.labels,
    ...(surface?.terrain ? { terrain: surface.terrain } : {}),
    ...(surface?.trees.length ? { trees: surface.trees } : {}),
  };
}
export type ContextTree = z.infer<typeof ContextTree>;
export type ContextRoad = z.infer<typeof ContextRoad>;
export type ContextArea = z.infer<typeof ContextArea>;
