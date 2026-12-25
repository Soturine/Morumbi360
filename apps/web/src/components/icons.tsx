import type { PanelTab } from '../state/store.ts';

/** Ícones próprios, traço de 1,6 px em grade de 24. */
const PATHS: Record<PanelTab, string> = {
  explorar: 'M3 19h18M5 19l0-4h3v-3h3V9h3V6h5v13',
  lugar: 'M7 4v9h9l2 7M7 13l-1 7M7 9h7',
  comparar: 'M4 5h7v14H4zM13 5h7v14h-7z',
  recomendar: 'M4 18V12M9 18V6M14 18v-8M19 18V4',
  planejar: 'M5 20c0-6 14-5 14-11M19 9a3 3 0 1 0-.01 0M5 20h.01',
  fontes: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
};
export const TabIcon = ({ id }: { id: PanelTab }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[id]} /></svg>
);
