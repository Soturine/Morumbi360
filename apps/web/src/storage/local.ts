/**
 * Persistência local mínima (sem conta, sem telemetria). Chaves versionadas; entradas inválidas
 * são descartadas sem corromper o restante. O usuário pode apagar tudo em Configurações.
 */
const PREFIX = 'm360:v1:';
const MAX_BYTES = 64 * 1024;

export function readJson<T>(key: string, validate: (x: unknown) => x is T, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(PREFIX + key);
    if (!raw || raw.length > MAX_BYTES) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return validate(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Lista guardada, validada entrada a entrada: uma entrada corrompida ou de versão antiga é
 * descartada sozinha, sem apagar as demais (revisão de segurança das entradas, ciclo 11).
 */
export function readList<T>(key: string, isEntry: (x: unknown) => x is T, max: number): T[] {
  const raw = readJson<unknown>(key, (x): x is unknown => true, []);
  return Array.isArray(raw) ? raw.filter(isEntry).slice(0, max) : [];
}

/** Texto curto e de tipo certo (os rótulos vêm do app; o limite barra entradas forjadas enormes). */
const shortStr = (x: unknown, max = 200): x is string => typeof x === 'string' && x.length <= max;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Forma das configurações guardadas (o tipo completo fica no store). */
export interface SettingsShape {
  readonly quality: 'baixa' | 'media' | 'alta';
  readonly reducedMotion: boolean;
  readonly audioEnabled: boolean;
  readonly volume: number;
  readonly highContrast: boolean;
  readonly historyEnabled?: boolean;
}
/**
 * Configurações lidas campo a campo sobre os padrões: um campo inválido (volume em texto, 1e9,
 * qualidade desconhecida) volta ao padrão sem derrubar os outros. Campos estranhos são ignorados.
 */
export function sanitizeSettings<T extends SettingsShape>(x: unknown, d: T): T {
  if (!isObj(x)) return d;
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  return {
    ...d,
    quality: x.quality === 'baixa' || x.quality === 'media' || x.quality === 'alta' ? x.quality : d.quality,
    reducedMotion: bool(x.reducedMotion, d.reducedMotion),
    audioEnabled: bool(x.audioEnabled, d.audioEnabled),
    volume: typeof x.volume === 'number' && Number.isFinite(x.volume) && x.volume >= 0 && x.volume <= 1 ? x.volume : d.volume,
    highContrast: bool(x.highContrast, d.highContrast),
    ...(typeof x.historyEnabled === 'boolean' ? { historyEnabled: x.historyEnabled } : {}),
    ...(x.theme === 'auto' || x.theme === 'light' || x.theme === 'dark' ? { theme: x.theme } : {}),
    ...(x.lang === 'pt' || x.lang === 'en' ? { lang: x.lang } : {}),
  };
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    const s = JSON.stringify(value);
    if (s.length > MAX_BYTES) return false;
    globalThis.localStorage?.setItem(PREFIX + key, s);
    return true;
  } catch {
    return false;
  }
}

export function clearAll(): void {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return;
    const keys: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k?.startsWith('m360:')) keys.push(k);
    }
    keys.forEach((k) => ls.removeItem(k));
  } catch {
    /* armazenamento indisponível: nada a apagar */
  }
}

export interface Favorite {
  readonly positionId: string;
  readonly venueId: string;
  readonly packVersion: string;
  readonly label: string;
  readonly savedAt: string;
}
export const FAVORITES_MAX = 200;
export const isFavorite = (f: unknown): f is Favorite =>
  isObj(f) && shortStr(f.positionId, 64) && shortStr(f.venueId, 64) && shortStr(f.label) && shortStr(f.packVersion, 32) && shortStr(f.savedAt, 40);
export const isFavoriteList = (x: unknown): x is Favorite[] =>
  Array.isArray(x) && x.length <= FAVORITES_MAX && x.every(isFavorite);

/** Posição vista recentemente. Só é gravada se o usuário ligar o histórico (desligado por padrão). */
export interface HistoryEntry {
  readonly positionId: string;
  readonly venueId: string;
  readonly label: string;
  readonly viewedAt: string;
}
export const HISTORY_MAX = 20;
export const isHistoryEntry = (h: unknown): h is HistoryEntry =>
  isObj(h) && shortStr(h.positionId, 64) && shortStr(h.venueId, 64) && shortStr(h.label) && shortStr(h.viewedAt, 40);
export const isHistoryList = (x: unknown): x is HistoryEntry[] =>
  Array.isArray(x) && x.length <= HISTORY_MAX && x.every(isHistoryEntry);
/** Põe a entrada no topo, sem repetir a mesma posição, e corta em HISTORY_MAX. */
export function pushHistory(list: readonly HistoryEntry[], e: HistoryEntry): HistoryEntry[] {
  return [e, ...list.filter((h) => !(h.positionId === e.positionId && h.venueId === e.venueId))].slice(0, HISTORY_MAX);
}

/** Preço observado pelo próprio usuário (ex.: no canal oficial). Nunca é dado oficial do app. */
export interface UserPrice {
  readonly sectorId: string;
  readonly amountMinor: number;
  readonly note: string;
  readonly enteredAt: string;
}
export const PRICES_MAX = 200;
/** Maior valor aceito, em centavos: R$ 999.999,99, o mesmo teto de parseBrlToMinor. */
export const PRICE_MAX_MINOR = 99_999_999;
export const isValidPriceMinor = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= PRICE_MAX_MINOR;
export const isUserPrice = (p: unknown): p is UserPrice =>
  isObj(p) && shortStr(p.sectorId, 64) && isValidPriceMinor(p.amountMinor) && shortStr(p.note) && shortStr(p.enteredAt, 40);
export const isUserPriceList = (x: unknown): x is UserPrice[] =>
  Array.isArray(x) && x.length <= PRICES_MAX && x.every(isUserPrice);

/**
 * Valor em reais no formato brasileiro → centavos. Ponto só é aceito como separador de milhar em
 * grupos de exatamente 3 dígitos ("1.234,56"); vírgula é o decimal (até 2 casas). Entradas ambíguas
 * ou inválidas ("100.50", "1.2.3", "10,999") são rejeitadas em vez de reinterpretadas (auditoria GAP-04).
 * Máximo R$ 999.999,99.
 */
export function parseBrlToMinor(input: string): number | null {
  const s = input.trim().replace(/^R\$\s*/i, '');
  const m = /^(\d{1,3}(?:\.\d{3})+|\d{1,6})(?:,(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const intPart = m[1]!.replace(/\./g, '');
  if (intPart.length > 6) return null;
  const cents = (m[2] ?? '').padEnd(2, '0');
  return Number(intPart) * 100 + Number(cents);
}
export const formatBrl = (minor: number): string =>
  (minor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
