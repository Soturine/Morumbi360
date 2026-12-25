import { create } from 'zustand';
import { type Lang, detectLang, setLang, t } from '../i18n/index.ts';
import { DEFAULT_VFOV_DEG, clampFov } from '@m360/stadium-core';
import { FAVORITES_MAX, type Favorite, HISTORY_MAX, type HistoryEntry, isFavorite, isHistoryEntry, isUserPrice, isValidPriceMinor, PRICES_MAX, pushHistory, readJson, readList, sanitizeSettings, type UserPrice, writeJson } from '../storage/local.ts';

export type ViewMode = 'orbit' | 'seat';
export type PanelTab = 'explorar' | 'lugar' | 'comparar' | 'recomendar' | 'planejar' | 'fontes' | 'ajustes';
export type Quality = 'baixa' | 'media' | 'alta';
export type HeatMetric = 'none' | 'visibility' | 'distance' | 'height' | 'shade';

export type Theme = 'auto' | 'light' | 'dark';

export interface Settings {
  readonly quality: Quality;
  readonly reducedMotion: boolean;
  readonly audioEnabled: boolean;
  readonly volume: number;
  readonly highContrast: boolean;
  /** Histórico de posições vistas neste dispositivo (opt-in; ausente = desligado). */
  readonly historyEnabled?: boolean;
  readonly theme?: Theme;
  /** Ausente = idioma do navegador. */
  readonly lang?: Lang;
}

const prefersReducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowEnd = typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency ?? 8) <= 4 || /Mobi|Android/i.test(navigator.userAgent));

export interface Scenario {
  /** Data/hora local do estádio (ISO sem fuso). */
  readonly when: string;
  readonly crowdDensity: number; // 0..1
  readonly crowdStanding: boolean;
  readonly simulateMatch: boolean;
  readonly flags: boolean;
  /** Nuvens ilustrativas no céu (não é previsão do tempo). */
  readonly clouds: boolean;
  /** Nomes de ruas e portões no 3D. */
  readonly labels: boolean;
}

export interface AppState {
  readonly venueId: string;
  readonly mode: ViewMode;
  readonly tab: PanelTab;
  readonly selectedSectorId: string | null;
  readonly selectedLevelId: string | null;
  readonly positionId: string | null;
  readonly compareIds: readonly [string | null, string | null];
  readonly hoverSectorId: string | null;
  readonly hiddenLevels: readonly string[];
  readonly posture: 'seated' | 'standing';
  readonly fovDeg: number;
  readonly heat: HeatMetric;
  /** Faixa real dos valores do heatmap atual (para a legenda). */
  readonly heatRange: { readonly lo: number; readonly hi: number; readonly unit: string } | null;
  readonly scenario: Scenario;
  readonly settings: Settings;
  readonly favorites: readonly Favorite[];
  readonly userPrices: readonly UserPrice[];
  readonly history: readonly HistoryEntry[];
  readonly webglAvailable: boolean;
  readonly view2dOnly: boolean;
  readonly sheetOpen: boolean;
  readonly toast: string | null;
  setTab(t: PanelTab): void;
  selectSector(id: string | null, levelId?: string | null): void;
  selectPosition(id: string | null): void;
  setMode(m: ViewMode): void;
  setHoverSector(id: string | null): void;
  toggleLevel(id: string): void;
  setPosture(p: 'seated' | 'standing'): void;
  setFov(v: number): void;
  setHeat(h: HeatMetric): void;
  setScenario(s: Partial<Scenario>): void;
  setSettings(s: Partial<Settings>): void;
  setCompare(slot: 0 | 1, id: string | null): void;
  toggleFavorite(f: Omit<Favorite, 'savedAt'>): void;
  setUserPrice(sectorId: string, amountMinor: number | null, note?: string): void;
  recordHistory(e: Omit<HistoryEntry, 'viewedAt'>): void;
  setHistoryEnabled(on: boolean): void;
  clearHistory(): void;
  setWebgl(ok: boolean): void;
  setView2dOnly(v: boolean): void;
  setSheetOpen(v: boolean): void;
  notify(msg: string | null): void;
  resetLocalData(): void;
}

function defaultWhen(): string {
  // próximo domingo 16:00 (horário de Brasília) como cenário inicial; é só um cenário.
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T16:00`;
}

const defaultSettings: Settings = {
  quality: lowEnd ? 'baixa' : 'media',
  reducedMotion: prefersReducedMotion,
  audioEnabled: false,
  volume: 0.5,
  highContrast: false,
};

const initialSettings: Settings = { ...sanitizeSettings(readJson<unknown>('settings', (x): x is unknown => true, null), defaultSettings), audioEnabled: false };
setLang(initialSettings.lang ?? detectLang());

export const useApp = create<AppState>((set, get) => ({
  venueId: 'morumbi',
  mode: 'orbit',
  tab: 'explorar',
  selectedSectorId: null,
  selectedLevelId: null,
  positionId: null,
  compareIds: [null, null],
  hoverSectorId: null,
  hiddenLevels: [],
  posture: 'seated',
  fovDeg: DEFAULT_VFOV_DEG,
  heat: 'none',
  heatRange: null,
  scenario: { when: defaultWhen(), crowdDensity: 0.6, crowdStanding: false, simulateMatch: true, flags: true, clouds: false, labels: true },
  // áudio nunca reinicia sozinho: exige novo gesto do usuário
  settings: initialSettings,
  favorites: readList('favorites', isFavorite, FAVORITES_MAX),
  userPrices: readList('prices', isUserPrice, PRICES_MAX),
  history: readList('history', isHistoryEntry, HISTORY_MAX),
  webglAvailable: true,
  view2dOnly: false,
  sheetOpen: true,
  toast: null,
  setTab: (tab) => set({ tab, sheetOpen: true }),
  selectSector: (id, levelId) => set({ selectedSectorId: id, selectedLevelId: levelId ?? get().selectedLevelId }),
  selectPosition: (positionId) => set(positionId ? { positionId, tab: 'lugar' } : { positionId: null, mode: 'orbit' }),
  setMode: (mode) => {
    // Em telas estreitas o painel inferior cobriria a visão: recolhe ao entrar no assento.
    const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 880px)').matches;
    set(mode === 'seat' && narrow ? { mode, sheetOpen: false } : { mode });
  },
  setHoverSector: (hoverSectorId) => get().hoverSectorId !== hoverSectorId && set({ hoverSectorId }),
  toggleLevel: (id) => {
    const h = get().hiddenLevels;
    set({ hiddenLevels: h.includes(id) ? h.filter((x) => x !== id) : [...h, id] });
  },
  setPosture: (posture) => set({ posture }),
  setFov: (v) => set({ fovDeg: clampFov(v) }),
  setHeat: (heat) => set({ heat, heatRange: null }),
  setScenario: (s) => set({ scenario: { ...get().scenario, ...s } }),
  setSettings: (s) => {
    const settings = { ...get().settings, ...s };
    writeJson('settings', settings);
    if (s.lang) setLang(s.lang);
    set({ settings });
  },
  setCompare: (slot, id) => {
    const c: [string | null, string | null] = [...get().compareIds];
    c[slot] = id;
    set({ compareIds: c });
  },
  toggleFavorite: (f) => {
    const list = get().favorites;
    const exists = list.some((x) => x.positionId === f.positionId && x.venueId === f.venueId);
    if (!exists && list.length >= FAVORITES_MAX) { set({ toast: t('Limite de {n} favoritos atingido.', { n: FAVORITES_MAX }) }); return; }
    const favorites = exists ? list.filter((x) => !(x.positionId === f.positionId && x.venueId === f.venueId)) : [...list, { ...f, savedAt: new Date().toISOString() }];
    const saved = writeJson('favorites', favorites);
    set({ favorites, toast: exists ? t('Removido dos favoritos') : saved ? t('Salvo nos favoritos (neste dispositivo)') : t('Favorito marcado só nesta sessão: o navegador não deixou gravar.') });
  },
  setUserPrice: (sectorId, amountMinor, note = '') => {
    // o store também confere: um valor fora do aceito na leitura não pode ser gravado
    if (amountMinor !== null && !isValidPriceMinor(amountMinor)) return;
    note = note.slice(0, 200);
    const rest = get().userPrices.filter((p) => p.sectorId !== sectorId);
    const userPrices = amountMinor === null ? rest : [...rest, { sectorId, amountMinor, note, enteredAt: new Date().toISOString() }];
    writeJson('prices', userPrices);
    set({ userPrices });
  },
  recordHistory: (e) => {
    if (!get().settings.historyEnabled) return;
    const history = pushHistory(get().history, { ...e, viewedAt: new Date().toISOString() });
    writeJson('history', history);
    set({ history });
  },
  setHistoryEnabled: (on) => {
    get().setSettings({ historyEnabled: on });
    // desligar também apaga o que havia sido guardado
    if (!on) get().clearHistory();
  },
  clearHistory: () => {
    writeJson('history', []);
    set({ history: [] });
  },
  setWebgl: (webglAvailable) => set({ webglAvailable, ...(webglAvailable ? {} : { view2dOnly: true }) }),
  setView2dOnly: (view2dOnly) => set({ view2dOnly, ...(view2dOnly ? { mode: 'orbit' as const } : {}) }),
  setSheetOpen: (sheetOpen) => set({ sheetOpen }),
  notify: (toast) => set({ toast }),
  resetLocalData: () => {
    setLang(detectLang());
    set({ favorites: [], userPrices: [], history: [], settings: defaultSettings });
  },
}));
