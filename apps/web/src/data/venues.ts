import {
  ContextStreets, ContextSurface, mergeContext, type VenueContext,
  buildBowlModel, buildBvh, buildTierMesh, generateVisualSeats, importVenuePack, IMPORT_LIMITS, validateVenuePack,
  type BowlModel, type Bvh, type TriMesh, type ValidationIssue, type VenuePack, type VisualSeats,
} from '@m360/stadium-core';

/** Registro de venue packs disponíveis. Carregados sob demanda (code splitting). */
export const VENUES = {
  morumbi: () => import('../../../../venues/morumbi/venue.json').then((m) => m.default as unknown),
  'synthetic-oval': () => import('../../../../venues/synthetic-oval/venue.json').then((m) => m.default as unknown),
} as const;
export type VenueId = keyof typeof VENUES;

/** Entorno por venue — opcional, carregado depois da cena principal. Um arquivo por licença (ADR-031). */
const CONTEXTS: Partial<Record<VenueId, { streets: () => Promise<unknown>; surface: () => Promise<unknown> }>> = {
  morumbi: {
    streets: () => import('../../../../venues/morumbi/context-osm.json').then((m) => m.default as unknown),
    surface: () => import('../../../../venues/morumbi/context-surface.json').then((m) => m.default as unknown),
  },
};

export async function loadContext(id: VenueId): Promise<VenueContext | null> {
  const f = CONTEXTS[id];
  if (!f) return null;
  try {
    const [streets, surface] = await Promise.all([f.streets(), f.surface().catch(() => null)]);
    const st = ContextStreets.safeParse(streets);
    const su = ContextSurface.safeParse(surface);
    return st.success ? mergeContext(st.data, su.success ? su.data : null) : null;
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
  /** `bundled`: pack do repositório. `imported`: arquivo escolhido pelo usuário, só neste navegador, não verificado. */
  readonly origin: 'bundled' | 'imported';
  /** Nome do arquivo, quando importado. */
  readonly fileName?: string;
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
  return buildLoadedVenue(pack, 'bundled');
}

export function buildLoadedVenue(pack: VenuePack, origin: LoadedVenue['origin'], fileName?: string): LoadedVenue {
  const model = buildBowlModel(pack);
  const tierMesh = buildTierMesh(model, 256);
  return { pack, model, seats: generateVisualSeats(model), tierMesh, bvh: buildBvh(tierMesh), origin, ...(fileName ? { fileName } : {}) };
}

/**
 * Venue pack escolhido pelo usuário (M12). Lido só no navegador, sem upload; passa pelo mesmo schema dos packs do
 * repositório e pelo orçamento de tamanho antes de gerar geometria. Erros viram VenueLoadError com os motivos.
 */
export async function loadVenueFromFile(file: File): Promise<LoadedVenue> {
  if (file.size > IMPORT_LIMITS.bytes) throw new VenueLoadError(`Arquivo grande demais (máximo ${IMPORT_LIMITS.bytes / 1024 / 1024} MB).`);
  const r = importVenuePack(await file.text(), file.size);
  if (!r.ok) throw new VenueLoadError(r.errors.join(' '), r.errors.map((m) => ({ level: 'error', path: '', message: m })));
  try {
    return buildLoadedVenue(r.pack, 'imported', file.name.slice(0, 80));
  } catch {
    throw new VenueLoadError('O pack passou na validação, mas a geometria não pôde ser gerada.');
  }
}

/** Mensagem única para links compartilháveis de um pack importado (o arquivo não sai deste navegador). */
export const IMPORTED_SHARE_MSG = 'Links compartilháveis não funcionam com um pack importado: o arquivo fica só neste navegador.';
