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
export const isFavoriteList = (x: unknown): x is Favorite[] =>
  Array.isArray(x) && x.length <= 200 && x.every((f) => f && typeof f.positionId === 'string' && typeof f.venueId === 'string' && typeof f.label === 'string' && typeof f.packVersion === 'string' && typeof f.savedAt === 'string');

/** Posição vista recentemente. Só é gravada se o usuário ligar o histórico (desligado por padrão). */
export interface HistoryEntry {
  readonly positionId: string;
  readonly venueId: string;
  readonly label: string;
  readonly viewedAt: string;
}
export const HISTORY_MAX = 20;
export const isHistoryList = (x: unknown): x is HistoryEntry[] =>
  Array.isArray(x) && x.length <= HISTORY_MAX && x.every((h) => h && typeof h.positionId === 'string' && typeof h.venueId === 'string' && typeof h.label === 'string' && typeof h.viewedAt === 'string');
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
export const isUserPriceList = (x: unknown): x is UserPrice[] =>
  Array.isArray(x) && x.length <= 200 && x.every((p) => p && typeof p.sectorId === 'string' && Number.isInteger(p.amountMinor) && p.amountMinor >= 0 && p.amountMinor < 10_000_000 && typeof p.note === 'string' && typeof p.enteredAt === 'string');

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
