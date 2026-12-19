/**
 * Estado compartilhável em URL (hash). Versionado; sem dados pessoais.
 * Formato: #v=1&venue=morumbi&pack=1.0.0&layout=...&pos=...&cmp=...&post=seated|standing&fov=60&t=2026-12-19T19:00
 */
export const SHARE_VERSION = 1;

export interface ShareState {
  readonly venue: string;
  readonly pack: string;
  readonly layout: string;
  readonly pos?: string;
  readonly cmp?: string;
  readonly posture?: 'seated' | 'standing';
  readonly fov?: number;
  /** Data/hora local do venue (ISO sem fuso, ex. 2026-12-19T19:00). */
  readonly when?: string;
}

const ID = /^[a-z0-9.-]{1,64}$/;
const WHEN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function encodeShare(s: ShareState): string {
  const p = new URLSearchParams();
  p.set('v', String(SHARE_VERSION));
  p.set('venue', s.venue);
  p.set('pack', s.pack);
  p.set('layout', s.layout);
  if (s.pos) p.set('pos', s.pos);
  if (s.cmp) p.set('cmp', s.cmp);
  if (s.posture) p.set('post', s.posture);
  if (s.fov !== undefined) p.set('fov', String(Math.round(s.fov)));
  if (s.when) p.set('t', s.when);
  return p.toString();
}

export type DecodeResult =
  | { readonly ok: true; readonly state: ShareState; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly error: string };

export function decodeShare(hash: string, current: { venue: string; pack: string; layouts: readonly string[] }): DecodeResult {
  const raw = hash.replace(/^#/, '');
  if (raw.length > 512) return { ok: false, error: 'Link longo demais.' };
  const p = new URLSearchParams(raw);
  if (!p.has('v')) return { ok: false, error: 'Link sem versão.' };
  const v = Number(p.get('v'));
  if (v !== SHARE_VERSION) return { ok: false, error: `Versão de link não suportada (${p.get('v')}).` };
  const venue = p.get('venue') ?? '';
  const pack = p.get('pack') ?? '';
  const layout = p.get('layout') ?? '';
  if (!ID.test(venue) || !ID.test(layout) || !/^\d+\.\d+\.\d+$/.test(pack)) return { ok: false, error: 'Link malformado.' };
  if (venue !== current.venue) return { ok: false, error: `Este link é de outro estádio (${venue}).` };
  if (!current.layouts.includes(layout)) return { ok: false, error: `Layout ${layout} não existe nesta versão dos dados.` };
  const warnings: string[] = [];
  if (pack !== current.pack) warnings.push(`O link foi criado com os dados v${pack}; você está vendo v${current.pack}. A posição pode ter mudado.`);
  const pos = p.get('pos') ?? undefined;
  const cmp = p.get('cmp') ?? undefined;
  for (const x of [pos, cmp]) if (x !== undefined && !ID.test(x)) return { ok: false, error: 'Posição malformada no link.' };
  const post = p.get('post');
  const fovRaw = p.get('fov');
  const fov = fovRaw === null ? undefined : Number(fovRaw);
  const when = p.get('t') ?? undefined;
  const state: ShareState = {
    venue, pack, layout,
    ...(pos ? { pos } : {}),
    ...(cmp ? { cmp } : {}),
    ...(post === 'seated' || post === 'standing' ? { posture: post } : {}),
    ...(fov !== undefined && Number.isFinite(fov) && fov >= 30 && fov <= 90 ? { fov } : {}),
    ...(when && WHEN.test(when) ? { when } : {}),
  };
  return { ok: true, state, warnings };
}
