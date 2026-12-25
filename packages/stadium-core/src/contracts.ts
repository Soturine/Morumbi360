import { z } from 'zod';

/**
 * Contratos versionados do venue pack. Fonte única de verdade para setores, níveis,
 * portões, fontes e evidências. UI, mapa 2D e renderer derivam daqui.
 */
export const SCHEMA_VERSION = '1.1.0' as const;

/** Classes de confiança (docs/research/fidelity-matrix.md). Não são porcentagens. */
export const Confidence = z.enum(['VERIFIED', 'DOCUMENTED', 'RECONSTRUCTED', 'ESTIMATED', 'SYNTHETIC', 'UNKNOWN']);
export type Confidence = z.infer<typeof Confidence>;

export const LicenseStatus = z.enum(['approved', 'odbl-attribution', 'cc-by-sa-attribution', 'facts-only', 'reference-only', 'unknown']);

/**
 * Link externo exibido como `<a href>`: só https. `z.string().url()` aceitaria `javascript:` e
 * `data:`, que viram injeção de script quando o pack não é nosso (importação, M12).
 */
export const HttpsUrl = z.string().url().refine((u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } }, 'O link precisa usar https.');

export const Source = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  url: HttpsUrl.optional(),
  publisher: z.string().min(1),
  official: z.boolean(),
  accessedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Data de referência do conteúdo (ex.: validade do alvará), quando informada. */
  contentDate: z.string().optional(),
  license: LicenseStatus,
  licenseNote: z.string().optional(),
  notes: z.string().optional(),
});
export type Source = z.infer<typeof Source>;

export const Evidence = z.object({
  confidence: Confidence,
  sourceIds: z.array(z.string()),
  method: z.string().min(1),
  /** Incerteza aproximada 1σ em metros quando aplicável; ausente = não quantificada. */
  uncertaintyM: z.number().nonnegative().optional(),
  note: z.string().optional(),
});
export type Evidence = z.infer<typeof Evidence>;

const Coeff = z.tuple([z.number().finite(), z.number().finite()]);
export const FourierCurveSchema = z.object({
  coeffs: z.array(Coeff).refine((a) => a.length % 2 === 1 && a.length >= 3, 'número ímpar de harmônicos (≥3)'),
  fitRmseM: z.number().nonnegative(),
  fitMaxErrorM: z.number().nonnegative(),
  evidence: Evidence,
});

/** Perfil de degraus de um nível, em metros, a partir da borda interna do bowl ao longo da normal. */
export const TierProfile = z.object({
  /** Curva de referência do deslocamento: borda interna do bowl ou borda externa da pista. */
  reference: z.enum(['bowl-inner', 'track-outer']).default('bowl-inner'),
  startOffsetM: z.number().min(-60).max(200),
  startHeightM: z.number().min(0),
  rows: z.number().int().positive().max(200),
  treadM: z.number().positive().max(3),
  riserM: z.number().min(0).max(1.5),
  /** Altura do parapeito frontal acima do primeiro degrau. */
  frontWallM: z.number().min(0).max(3),
  /** Espaçamento lateral visual entre posições (m) — apenas para instâncias visuais. */
  visualSeatPitchM: z.number().positive().max(2),
  evidence: Evidence,
});
export type TierProfile = z.infer<typeof TierProfile>;

export const Level = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  order: z.number().int(),
  profile: TierProfile,
  /** Capacidade documentada do nível (não é contagem de posições geradas). */
  documentedCapacity: z.object({ value: z.number().int().positive(), evidence: Evidence }).optional(),
});
export type Level = z.infer<typeof Level>;

export const OccupancyPolicy = z.enum(['numbered', 'general-admission', 'unknown']);
export type OccupancyPolicy = z.infer<typeof OccupancyPolicy>;

export const SectorPlacement = z.enum(['lateral', 'behind-goal', 'corner', 'unknown']);

export const Sector = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  levelId: z.string(),
  name: z.string(),
  /** Nome comercial associado (naming rights), quando documentado. */
  sponsorAlias: z.string().optional(),
  /** Nomes históricos (ex.: cores até 2020/2021). */
  historicalAliases: z.array(z.string()).default([]),
  cardinal: z.enum(['N', 'S', 'L', 'O', 'NO', 'NL', 'SO', 'SL']).optional(),
  placement: SectorPlacement,
  /**
   * Faixa angular no plano do campo (graus): 0 = eixo +Z ("norte" do layout), crescendo para +X.
   * `null` quando a localização geométrica do setor é desconhecida.
   */
  angularRangeDeg: z.tuple([z.number(), z.number()]).nullable(),
  /** Linhas (1-based, inclusivas) do nível usadas pelo setor; padrão: todas. */
  rowRange: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
  occupancy: OccupancyPolicy,
  gateIds: z.array(z.string()).default([]),
  accessibility: z.enum(['documented', 'unknown']).default('unknown'),
  /**
   * Lotação documentada (ex.: alvará). Não é contagem de posições geradas. `sharedWith` lista setores
   * que dividem o mesmo número na fonte (ex.: "vermelho e visitante").
   */
  documentedCapacity: z.object({ value: z.number().int().positive(), sharedWith: z.array(z.string()).default([]), evidence: Evidence }).optional(),
  geometryEvidence: Evidence,
  namingEvidence: Evidence,
  notes: z.string().optional(),
});
export type Sector = z.infer<typeof Sector>;

export const Gate = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string(),
  /** Posição no plano do campo [x, z] em metros; ausente = desconhecida. */
  positionXZ: z.tuple([z.number(), z.number()]).optional(),
  positionEvidence: Evidence,
  servesEvidence: Evidence,
  /** Logradouro informado pela fonte (ex.: "Av. Giovanni Gronchi, 18.531"). Não é posição. */
  street: z.string().optional(),
  streetEvidence: Evidence.optional(),
  /**
   * Trecho da rua em frente ao terreno do estádio onde o portão fica, quando só o logradouro é conhecido.
   * Linha no plano do campo; o portão está em algum ponto dela (ou junto da fachada nesse lado).
   */
  frontageXZ: z.array(z.tuple([z.number(), z.number()])).min(2).optional(),
  /** Subdivisões usadas na sinalização (ex.: 15-A, 15-B). */
  subGates: z.array(z.string()).optional(),
  notes: z.string().optional(),
});
export type Gate = z.infer<typeof Gate>;

export const Poi = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(['transit', 'parking', 'accessibility', 'food', 'restroom', 'info']),
  label: z.string(),
  positionXZ: z.tuple([z.number(), z.number()]).optional(),
  description: z.string(),
  evidence: Evidence,
});
export type Poi = z.infer<typeof Poi>;

const XZ = z.tuple([z.number().finite(), z.number().finite()]);
const FeatureBase = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  label: z.string().min(1),
  description: z.string(),
  /** Evidência de que o elemento existe (ex.: ficha oficial, notícia, foto). */
  existenceEvidence: Evidence,
  /** Evidência da posição/dimensão modelada — normalmente mais fraca que a de existência. */
  geometryEvidence: Evidence,
};
/**
 * Elementos físicos complementares do estádio (fora da geometria das arquibancadas), em frame do campo.
 * O que entra no cálculo de visão e sombra está em geometry/occluders.ts (ADR-033).
 */
export const VenueFeature = z.discriminatedUnion('kind', [
  z.object({ ...FeatureBase, kind: z.literal('video-board'), centerXZ: XZ, baseHeightM: z.number().min(0), widthM: z.number().positive(), heightM: z.number().positive() }),
  z.object({
    ...FeatureBase,
    kind: z.literal('light-rig'),
    /** Polilinha da treliça (≥2 pontos), na altura `heightM`. */
    pathXZ: z.array(XZ).min(2),
    heightM: z.number().positive(),
    mastsXZ: z.array(XZ),
    /** Quantidade de luminárias desta treliça, só quando documentada. */
    luminaires: z.number().int().nonnegative().optional(),
  }),
  z.object({ ...FeatureBase, kind: z.literal('bench'), centerXZ: XZ, lengthM: z.number().positive(), depthM: z.number().positive(), /** Altura da cobertura acima do gramado, quando medida. */ roofHeightM: z.number().positive().max(5).optional(), seats: z.number().int().positive().optional() }),
  /**
   * Marca do clube no local real. `artwork`:
   *  - 'none' → volume neutro;
   *  - 'owner-authorized-fan-rendition' → desenho próprio (não copiado), autorizado pelo dono do projeto
   *    para uso não comercial/privado; exige `artworkDecision` (ADR) e revisão de direitos antes de publicação.
   * `rotationDeg`: ângulo de campo para onde aponta o topo do escudo.
   */
  z.object({
    ...FeatureBase,
    kind: z.literal('emblem'),
    centerXZ: XZ,
    widthM: z.number().positive(),
    depthM: z.number().positive(),
    rotationDeg: z.number(),
    artwork: z.enum(['none', 'owner-authorized-fan-rendition']),
    artworkDecision: z.string().optional(),
  }),
  /** Letreiro na fachada, centrado num ângulo de campo, sobre o parapeito da envoltória. */
  z.object({
    ...FeatureBase,
    kind: z.literal('facade-lettering'),
    angleDeg: z.number(),
    lengthM: z.number().positive(),
    lines: z.array(z.string().min(1)).min(1).max(3),
    artwork: z.enum(['none', 'owner-authorized-fan-rendition']),
    artworkDecision: z.string().optional(),
  }),
  z.object({
    ...FeatureBase,
    kind: z.literal('hospitality-band'),
    levelId: z.string(),
    /** Faixa angular no frame do campo (graus, 0 = +Z, crescendo para +X). */
    angularRangeDeg: z.tuple([z.number(), z.number()]),
    bottomHeightM: z.number().min(0),
    topHeightM: z.number().positive(),
    /** Deslocamento ao longo da normal a partir da curva de referência do nível. */
    offsetM: z.number(),
  }),
  /**
   * Faixa de LED contínua presa a um nível (ex.: na mureta frontal do anel intermediário).
   * Mesma convenção de `hospitality-band`: ângulo no frame do campo e alturas/deslocamento na curva do nível.
   */
  z.object({
    ...FeatureBase,
    kind: z.literal('led-ribbon'),
    levelId: z.string(),
    angularRangeDeg: z.tuple([z.number(), z.number()]),
    bottomHeightM: z.number().min(0),
    topHeightM: z.number().positive(),
    offsetM: z.number(),
  }),
  /** Conjunto de postes verticais iguais (ex.: na borda da fachada). Topo medido acima do gramado. */
  z.object({ ...FeatureBase, kind: z.literal('pole-set'), positionsXZ: z.array(XZ).min(1), topHeightM: z.number().positive(), radiusM: z.number().positive() }),
  /**
   * Placas de publicidade na beira do campo (trechos retos). Conteúdo sempre ilustrativo no produto:
   * nunca exibe anunciante real.
   */
  z.object({
    ...FeatureBase,
    kind: z.literal('ad-boards'),
    segmentsXZ: z.array(z.tuple([XZ, XZ])).min(1),
    heightM: z.number().positive().max(3),
    baseHeightM: z.number(),
  }),
  /** Pintura de piso como área (polígono), desenhada na ordem do array. */
  z.object({ ...FeatureBase, kind: z.literal('ground-paint'), polygonXZ: z.array(XZ).min(3), color: z.string().regex(/^#[0-9a-f]{6}$/i) }),
  z.object({ ...FeatureBase, kind: z.literal('track-decoration'), pathXZ: z.array(XZ).min(2), widthM: z.number().positive(), colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).min(1) }),
  /**
   * Tribuna fechada (imprensa ou autoridades) num nível, centrada num ângulo de campo, como um volume envidraçado
   * com cobertura. `offsetM`/alturas seguem a curva de referência do nível (como `hospitality-band`).
   */
  z.object({
    ...FeatureBase,
    kind: z.literal('tribune'),
    purpose: z.enum(['press', 'authorities']),
    levelId: z.string(),
    angleDeg: z.number(),
    lengthM: z.number().positive(),
    depthM: z.number().positive(),
    offsetM: z.number(),
    bottomHeightM: z.number().min(0),
    topHeightM: z.number().positive(),
    roofColor: z.string().regex(/^#[0-9a-f]{6}$/i),
    /** Lugares documentados (ex.: alvará), quando houver. */
    places: z.number().int().positive().optional(),
  }),
  /**
   * Rampa aberta que desce do nível do gramado para um túnel (ex.: acesso dos jogadores). Começa em `centerXZ`
   * − meio comprimento (nível 0) e desce `dropM` até a outra ponta, na direção `headingDeg` (ângulo de campo,
   * 0 = +Z/norte, 90 = +X/leste), onde o túnel segue coberto.
   */
  z.object({
    ...FeatureBase,
    kind: z.literal('tunnel-ramp'),
    centerXZ: XZ,
    widthM: z.number().positive(),
    lengthM: z.number().positive(),
    dropM: z.number().positive(),
    headingDeg: z.number(),
  }),
]);
export type VenueFeature = z.infer<typeof VenueFeature>;

export const FactValue = z.object({
  id: z.string(),
  label: z.string(),
  value: z.union([z.number(), z.string()]),
  unit: z.string().optional(),
  evidence: Evidence,
});
export type FactValue = z.infer<typeof FactValue>;

export const OfficialLink = z.object({
  id: z.string(),
  label: z.string(),
  url: HttpsUrl,
  evidence: Evidence,
});

export const Layout = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  eventType: z.enum(['football', 'concert', 'other']),
  validFrom: z.string(),
  validTo: z.string().nullable(),
  levels: z.array(Level).min(1),
  sectors: z.array(Sector).min(1),
});
export type Layout = z.infer<typeof Layout>;

export const VenuePack = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  packVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(['real', 'synthetic']),
  name: z.string(),
  officialName: z.string().optional(),
  disclaimer: z.string(),
  attribution: z.array(z.string()),
  geo: z.object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    fieldBearingDeg: z.number().min(0).max(360),
    timezone: z.string(),
    evidence: Evidence,
  }),
  field: z.object({
    lengthM: z.number().positive(),
    widthM: z.number().positive(),
    evidence: Evidence,
    measured: z.object({ lengthM: z.number(), widthM: z.number(), evidence: Evidence }).optional(),
  }),
  bowl: z.object({
    inner: FourierCurveSchema,
    outer: FourierCurveSchema,
    track: z.object({ inner: FourierCurveSchema, outer: FourierCurveSchema }).optional(),
    facadeHeightM: z.object({ value: z.number().positive(), evidence: Evidence }),
    /** Passeio plano entre a última fileira do nível mais alto e o parapeito externo, quando medido. */
    rimWalkway: z.object({ widthM: z.number().positive().max(20), evidence: Evidence }).optional(),
  }),
  layouts: z.array(Layout).min(1),
  defaultLayoutId: z.string(),
  gates: z.array(Gate),
  pois: z.array(Poi),
  features: z.array(VenueFeature).default([]),
  facts: z.array(FactValue),
  officialLinks: z.array(OfficialLink),
  sources: z.array(Source),
});
export type VenuePack = z.infer<typeof VenuePack>;

export interface ValidationIssue {
  readonly level: 'error' | 'warning';
  readonly path: string;
  readonly message: string;
}

/**
 * Validação estrutural (Zod) + referencial (IDs, fontes, faixas). Nunca lança: retorna lista.
 */
export function validateVenuePack(input: unknown): { pack: VenuePack | null; issues: ValidationIssue[] } {
  const parsed = VenuePack.safeParse(input);
  if (!parsed.success) {
    return {
      pack: null,
      issues: parsed.error.issues.map((i) => ({ level: 'error', path: i.path.join('.'), message: i.message })),
    };
  }
  const pack = parsed.data;
  const issues: ValidationIssue[] = [];
  const sourceIds = new Set(pack.sources.map((s) => s.id));
  const dup = (ids: string[], path: string) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) issues.push({ level: 'error', path, message: `ID duplicado: ${id}` });
      seen.add(id);
    }
  };
  dup(pack.sources.map((s) => s.id), 'sources');
  dup(pack.gates.map((g) => g.id), 'gates');
  dup(pack.layouts.map((l) => l.id), 'layouts');
  dup(pack.pois.map((p) => p.id), 'pois');

  const checkEvidence = (e: Evidence, path: string) => {
    for (const sid of e.sourceIds) {
      if (!sourceIds.has(sid)) issues.push({ level: 'error', path, message: `fonte inexistente: ${sid}` });
    }
    if (e.confidence !== 'SYNTHETIC' && e.confidence !== 'UNKNOWN' && e.sourceIds.length === 0) {
      issues.push({ level: 'error', path, message: `evidência ${e.confidence} sem fonte` });
    }
    if (pack.kind === 'synthetic' && e.confidence !== 'SYNTHETIC') {
      issues.push({ level: 'error', path, message: 'venue sintético só pode ter evidência SYNTHETIC' });
    }
    if (pack.kind === 'real' && e.confidence === 'SYNTHETIC') {
      issues.push({ level: 'error', path, message: 'venue real não pode conter evidência SYNTHETIC' });
    }
  };
  checkEvidence(pack.geo.evidence, 'geo');
  checkEvidence(pack.field.evidence, 'field');
  checkEvidence(pack.bowl.inner.evidence, 'bowl.inner');
  checkEvidence(pack.bowl.outer.evidence, 'bowl.outer');
  checkEvidence(pack.bowl.facadeHeightM.evidence, 'bowl.facadeHeightM');
  if (pack.bowl.rimWalkway) checkEvidence(pack.bowl.rimWalkway.evidence, 'bowl.rimWalkway');
  pack.facts.forEach((f, i) => checkEvidence(f.evidence, `facts.${i}`));
  pack.gates.forEach((g, i) => {
    checkEvidence(g.positionEvidence, `gates.${i}.position`);
    checkEvidence(g.servesEvidence, `gates.${i}.serves`);
    if (g.streetEvidence) checkEvidence(g.streetEvidence, `gates.${i}.street`);
    if (g.street && !g.streetEvidence) issues.push({ level: 'error', path: `gates.${i}.street`, message: 'logradouro sem evidência' });
    if (g.frontageXZ && !g.streetEvidence) issues.push({ level: 'error', path: `gates.${i}.frontageXZ`, message: 'trecho de rua sem logradouro documentado' });
    if (g.positionXZ && g.positionEvidence.confidence === 'UNKNOWN') {
      issues.push({ level: 'error', path: `gates.${i}`, message: 'posição informada com evidência UNKNOWN' });
    }
  });
  pack.pois.forEach((p, i) => checkEvidence(p.evidence, `pois.${i}`));
  dup(pack.features.map((f) => f.id), 'features');
  const layoutLevelIds = new Set(pack.layouts.flatMap((l) => l.levels.map((lv) => lv.id)));
  pack.features.forEach((f, i) => {
    checkEvidence(f.existenceEvidence, `features.${i}.existenceEvidence`);
    checkEvidence(f.geometryEvidence, `features.${i}.geometryEvidence`);
    if ((f.kind === 'hospitality-band' || f.kind === 'tribune' || f.kind === 'led-ribbon') && !layoutLevelIds.has(f.levelId)) issues.push({ level: 'error', path: `features.${i}.levelId`, message: `nível desconhecido: ${f.levelId}` });
    if ((f.kind === 'emblem' || f.kind === 'facade-lettering') && f.artwork !== 'none' && !f.artworkDecision) {
      issues.push({ level: 'error', path: `features.${i}.artworkDecision`, message: 'arte de marca exige decisão registrada (ADR)' });
    }
    if ((f.kind === 'hospitality-band' || f.kind === 'tribune' || f.kind === 'led-ribbon') && f.topHeightM <= f.bottomHeightM) issues.push({ level: 'error', path: `features.${i}`, message: 'topHeightM deve ser maior que bottomHeightM' });
  });
  pack.officialLinks.forEach((l, i) => checkEvidence(l.evidence, `officialLinks.${i}`));

  if (!pack.layouts.some((l) => l.id === pack.defaultLayoutId)) {
    issues.push({ level: 'error', path: 'defaultLayoutId', message: 'layout padrão inexistente' });
  }
  const gateIds = new Set(pack.gates.map((g) => g.id));
  for (const [li, layout] of pack.layouts.entries()) {
    dup(layout.levels.map((l) => l.id), `layouts.${li}.levels`);
    dup(layout.sectors.map((s) => s.id), `layouts.${li}.sectors`);
    const levels = new Map(layout.levels.map((l) => [l.id, l]));
    layout.levels.forEach((l, i) => {
      if (l.profile.reference === 'track-outer' && !pack.bowl.track) {
        issues.push({ level: 'error', path: `layouts.${li}.levels.${i}`, message: 'perfil referencia pista inexistente' });
      }
      checkEvidence(l.profile.evidence, `layouts.${li}.levels.${i}.profile`);
      if (l.documentedCapacity) checkEvidence(l.documentedCapacity.evidence, `layouts.${li}.levels.${i}.capacity`);
    });
    // Setores do mesmo nível com geometria conhecida não podem se sobrepor nas mesmas linhas.
    const byLevel = new Map<string, Sector[]>();
    layout.sectors.forEach((s, i) => {
      const p = `layouts.${li}.sectors.${i}`;
      checkEvidence(s.geometryEvidence, `${p}.geometry`);
      checkEvidence(s.namingEvidence, `${p}.naming`);
      const level = levels.get(s.levelId);
      if (!level) issues.push({ level: 'error', path: p, message: `nível inexistente: ${s.levelId}` });
      for (const g of s.gateIds) if (!gateIds.has(g)) issues.push({ level: 'error', path: p, message: `portão inexistente: ${g}` });
      if (s.documentedCapacity) {
        checkEvidence(s.documentedCapacity.evidence, `${p}.capacity`);
        const ids = new Set(layout.sectors.map((x) => x.id));
        for (const o of s.documentedCapacity.sharedWith) if (!ids.has(o) || o === s.id) issues.push({ level: 'error', path: `${p}.capacity`, message: `setor de capacidade compartilhada inválido: ${o}` });
      }
      if (s.angularRangeDeg === null && s.geometryEvidence.confidence !== 'UNKNOWN') {
        issues.push({ level: 'error', path: p, message: 'setor sem geometria deve ter evidência UNKNOWN' });
      }
      if (s.rowRange && level && (s.rowRange[0] > s.rowRange[1] || s.rowRange[1] > level.profile.rows)) {
        issues.push({ level: 'error', path: p, message: 'rowRange fora do perfil do nível' });
      }
      if (s.angularRangeDeg) {
        const list = byLevel.get(s.levelId) ?? [];
        list.push(s);
        byLevel.set(s.levelId, list);
      }
    });
    for (const [levelId, sectors] of byLevel) {
      const rows = levels.get(levelId)?.profile.rows ?? 0;
      for (let a = 0; a < sectors.length; a++) {
        for (let b = a + 1; b < sectors.length; b++) {
          const sa = sectors[a]!;
          const sb = sectors[b]!;
          const ra = sa.rowRange ?? [1, rows];
          const rb = sb.rowRange ?? [1, rows];
          const rowsOverlap = ra[0] <= rb[1] && rb[0] <= ra[1];
          if (rowsOverlap && arcsOverlap(sa.angularRangeDeg!, sb.angularRangeDeg!)) {
            issues.push({ level: 'error', path: `layouts.${li}.sectors`, message: `sobreposição: ${sa.id} × ${sb.id}` });
          }
        }
      }
    }
  }
  return { pack: issues.some((i) => i.level === 'error') ? null : pack, issues };
}

/** Normaliza faixa angular para [início, fim) com 0 ≤ início < 360 e fim > início. */
export function normalizeArc(r: readonly [number, number]): [number, number] {
  const a = ((r[0] % 360) + 360) % 360;
  let span = r[1] - r[0];
  span = ((span % 360) + 360) % 360;
  if (span === 0) span = 360;
  return [a, a + span];
}

export function arcContains(r: readonly [number, number], deg: number): boolean {
  const [a, b] = normalizeArc(r);
  const d = ((deg % 360) + 360) % 360;
  return (d >= a && d < b) || (d + 360 >= a && d + 360 < b);
}

export function arcsOverlap(r1: readonly [number, number], r2: readonly [number, number]): boolean {
  const [a1, b1] = normalizeArc(r1);
  const [a2, b2] = normalizeArc(r2);
  const eps = 1e-9;
  for (const shift of [-360, 0, 360]) {
    if (a1 < b2 + shift - eps && a2 + shift < b1 - eps) return true;
  }
  return false;
}
