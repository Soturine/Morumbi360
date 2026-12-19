import { z } from 'zod';
import { Evidence } from './contracts.ts';

/**
 * Entorno do estádio (ruas, áreas, edificações) em frame do campo, para orientação visual.
 * Não participa de métricas de visibilidade. Fonte típica: OpenStreetMap (ODbL, atribuição obrigatória).
 */
export const CONTEXT_SCHEMA_VERSION = '1.0.0' as const;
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
  /** Altura (m) só para edificações; estimada quando o OSM não informa. */
  heightM: z.number().positive().optional(),
});
export const ContextLabel = z.object({ text: z.string().min(1), atXZ: XZ, kind: z.enum(['road', 'area']) });

export const VenueContext = z.object({
  schemaVersion: z.literal(CONTEXT_SCHEMA_VERSION),
  venueId: z.string(),
  attribution: z.string().min(1),
  osmBaseTimestamp: z.string().optional(),
  radiusM: z.number().positive(),
  evidence: Evidence,
  roads: z.array(ContextRoad),
  areas: z.array(ContextArea),
  labels: z.array(ContextLabel),
});
export type VenueContext = z.infer<typeof VenueContext>;
export type ContextRoad = z.infer<typeof ContextRoad>;
export type ContextArea = z.infer<typeof ContextArea>;
