import {
  VenueContext as VenueContextSchema, type VenueContext,
  buildBowlModel, buildBvh, buildTierMesh, generateVisualSeats, validateVenuePack,
  type BowlModel, type Bvh, type TriMesh, type ValidationIssue, type VenuePack, type VisualSeats,
} from '@m360/stadium-core';

/** Registro de venue packs disponíveis. Carregados sob demanda (code splitting). */
export const VENUES = {
  morumbi: () => import('../../../../venues/morumbi/venue.json').then((m) => m.default as unknown),
  'synthetic-oval': () => import('../../../../venues/synthetic-oval/venue.json').then((m) => m.default as unknown),
} as const;
export type VenueId = keyof typeof VENUES;

/** Entorno (OSM) por venue — opcional, carregado depois da cena principal. */
const CONTEXTS: Partial<Record<VenueId, () => Promise<unknown>>> = {
  morumbi: () => import('../../../../venues/morumbi/context.json').then((m) => m.default as unknown),
};

export async function loadContext(id: VenueId): Promise<VenueContext | null> {
  const f = CONTEXTS[id];
  if (!f) return null;
  try {
    const parsed = VenueContextSchema.safeParse(await f());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface LoadedVenue {
  readonly pack: VenuePack;
  readonly model: BowlModel;
  readonly seats: VisualSeats;
  readonly tierMesh: TriMesh;
  /** BVH sobre a malha de degraus (picking no thread principal). */
  readonly bvh: Bvh;
}

export class VenueLoadError extends Error {
  constructor(message: string, readonly issues: readonly ValidationIssue[] = []) {
    super(message);
  }
}

export function venueIdFromLocation(search: string): VenueId {
  const id = new URLSearchParams(search).get('venue');
  // Object.hasOwn: `in` aceitaria chaves do protótipo (?venue=constructor, toString…)
  return id && Object.hasOwn(VENUES, id) ? (id as VenueId) : 'morumbi';
}

export async function loadVenue(id: VenueId): Promise<LoadedVenue> {
  let raw: unknown;
  try {
    raw = await VENUES[id]();
  } catch (e) {
    throw new VenueLoadError(`Falha ao carregar os dados do estádio (${id}).`);
  }
  const { pack, issues } = validateVenuePack(raw);
  if (!pack) throw new VenueLoadError('Os dados do estádio são inválidos e não foram usados.', issues);
  const model = buildBowlModel(pack);
  const tierMesh = buildTierMesh(model, 256);
  return { pack, model, seats: generateVisualSeats(model), tierMesh, bvh: buildBvh(tierMesh) };
}
