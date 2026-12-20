/**
 * Importação de venue pack escolhido pelo usuário (M12). O arquivo é lido só no navegador, sem
 * upload. O pack passa pelo mesmo schema dos packs do repositório e, antes de gerar geometria,
 * por um orçamento de tamanho: um pack válido mas enorme (raio de 1 km, milhares de níveis) travaria
 * a aba ao gerar degraus e assentos ilustrativos.
 */
import { evalCurve, type FourierCurve } from '../geometry/curve.ts';
import { validateVenuePack, type ValidationIssue, type VenuePack } from '../contracts.ts';

export const IMPORT_LIMITS = {
  /** Tamanho do arquivo. O pack do Morumbi tem ~0,5 MB. */
  bytes: 8 * 1024 * 1024,
  /** Números no JSON inteiro (contornos, perfis, elementos). O Morumbi tem algumas dezenas de milhares. */
  numbers: 1_500_000,
  layouts: 8,
  levelsPerLayout: 12,
  rowsPerLayout: 600,
  sectorsPerLayout: 400,
  features: 3000,
  gates: 500,
  pois: 2000,
  facts: 2000,
  sources: 1000,
  harmonics: 129,
  /** Raio máximo das curvas do bowl, em metros a partir do centro do campo. */
  maxRadiusM: 600,
  /** Comprimento e largura do campo. */
  fieldM: 250,
} as const;

export type ImportResult =
  | { readonly ok: true; readonly pack: VenuePack; readonly warnings: readonly ValidationIssue[] }
  | { readonly ok: false; readonly errors: readonly string[] };

/** Conta números do JSON sem recursão (estruturas fundas não estouram a pilha). */
function countNumbers(root: unknown, stopAt: number): number {
  let n = 0;
  const stack: unknown[] = [root];
  while (stack.length) {
    const x = stack.pop();
    if (typeof x === 'number') { if (++n > stopAt) return n; }
    else if (Array.isArray(x)) for (const v of x) stack.push(v);
    else if (x && typeof x === 'object') for (const v of Object.values(x)) stack.push(v);
  }
  return n;
}

function maxRadius(c: FourierCurve): number {
  let r = 0;
  for (let i = 0; i < 256; i++) {
    const [x, z] = evalCurve(c, i / 256);
    r = Math.max(r, Math.hypot(x, z));
  }
  return r;
}

/** Violações do orçamento de um pack já validado pelo schema (lista vazia = cabe). */
export function packBudgetViolations(pack: VenuePack): string[] {
  const L = IMPORT_LIMITS;
  const v: string[] = [];
  const over = (what: string, n: number, max: number) => { if (n > max) v.push(`${what}: ${n} (máximo ${max}).`); };
  over('Layouts', pack.layouts.length, L.layouts);
  for (const l of pack.layouts) {
    over(`Níveis no layout ${l.id}`, l.levels.length, L.levelsPerLayout);
    over(`Fileiras no layout ${l.id}`, l.levels.reduce((s, x) => s + x.profile.rows, 0), L.rowsPerLayout);
    over(`Setores no layout ${l.id}`, l.sectors.length, L.sectorsPerLayout);
  }
  over('Elementos do estádio', pack.features.length, L.features);
  over('Portões', pack.gates.length, L.gates);
  over('Pontos de interesse', pack.pois.length, L.pois);
  over('Fatos', pack.facts.length, L.facts);
  over('Fontes', pack.sources.length, L.sources);
  const curves: [string, FourierCurve][] = [['bowl.inner', pack.bowl.inner], ['bowl.outer', pack.bowl.outer]];
  if (pack.bowl.track) curves.push(['bowl.track.inner', pack.bowl.track.inner], ['bowl.track.outer', pack.bowl.track.outer]);
  for (const [name, c] of curves) {
    // fora do orçamento de harmônicos, nem avalia a curva (seria a parte cara)
    if (c.coeffs.length > L.harmonics) { v.push(`Harmônicos em ${name}: ${c.coeffs.length} (máximo ${L.harmonics}).`); continue; }
    const r = maxRadius(c);
    if (!Number.isFinite(r) || r > L.maxRadiusM) v.push(`Raio de ${name}: ${Number.isFinite(r) ? Math.round(r) : 'inválido'} m (máximo ${L.maxRadiusM} m).`);
  }
  if (pack.field.lengthM > L.fieldM || pack.field.widthM > L.fieldM) v.push(`Campo de ${pack.field.lengthM} × ${pack.field.widthM} m (máximo ${L.fieldM} m).`);
  return v;
}

/**
 * Texto do arquivo → pack pronto para carregar, ou a lista de motivos da recusa. Nunca lança.
 * `byteLength` é o tamanho do arquivo informado pelo navegador (barra antes de ler o texto todo).
 */
export function importVenuePack(text: string, byteLength = text.length): ImportResult {
  const L = IMPORT_LIMITS;
  if (byteLength > L.bytes || text.length > L.bytes) return { ok: false, errors: [`Arquivo grande demais (máximo ${L.bytes / 1024 / 1024} MB).`] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['O arquivo não é um JSON válido.'] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['O arquivo não tem a forma de um venue pack.'] };
  const nums = countNumbers(raw, L.numbers);
  if (nums > L.numbers) return { ok: false, errors: [`Dados demais no arquivo (mais de ${L.numbers.toLocaleString('pt-BR')} números).`] };
  const { pack, issues } = validateVenuePack(raw);
  if (!pack) return { ok: false, errors: issues.filter((i) => i.level === 'error').slice(0, 12).map((i) => `${i.path || '(raiz)'}: ${i.message}`) };
  const budget = packBudgetViolations(pack);
  if (budget.length) return { ok: false, errors: budget };
  return { ok: true, pack, warnings: issues.filter((i) => i.level === 'warning') };
}
