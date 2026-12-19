/**
 * Busca de lugares contíguos para grupos sobre segmentos de fileira (entre corredores).
 * Requer inventário numerado e estado autorizado ou de demonstração; em setores de livre
 * ocupação ou com estado desconhecido, o resultado é apenas uma sugestão de região.
 */
export type SeatState = 'available' | 'unavailable' | 'unknown';

export interface RowSegment {
  readonly id: string; // identifica bloco+fileira+segmento entre corredores
  readonly sectorId: string;
  readonly row: number;
  /** Assentos na ordem física, sem atravessar corredor. */
  readonly seats: readonly { readonly id: string; readonly state: SeatState; readonly priceMinor?: number; readonly accessible?: boolean }[];
}

export interface GroupRequest {
  readonly size: number;
  readonly budgetPerPersonMinor?: number;
  /** Quantos assentos acessíveis o grupo precisa (≥0). */
  readonly accessibleNeeded?: number;
  /** Permite dividir em duas fileiras adjacentes do mesmo setor quando não há bloco único. */
  readonly allowSplitAdjacentRows?: boolean;
}

export interface GroupOption {
  readonly segments: readonly { readonly segmentId: string; readonly seatIds: readonly string[] }[];
  readonly totalMinor: number | null;
  readonly split: boolean;
}

export interface GroupResult {
  readonly status: 'found' | 'none' | 'region-only' | 'invalid';
  readonly options: readonly GroupOption[];
  readonly reason: string | null;
}

/** Janela deslizante O(n) por segmento. Retorna até `limit` opções em ordem determinística. */
export function findGroupSeats(segments: readonly RowSegment[], req: GroupRequest, limit = 5): GroupResult {
  if (!Number.isInteger(req.size) || req.size < 1) return { status: 'invalid', options: [], reason: 'Tamanho do grupo deve ser inteiro ≥ 1.' };
  if (!segments.length) return { status: 'none', options: [], reason: 'Sem segmentos de fileira para este setor.' };
  if (segments.every((s) => s.seats.every((x) => x.state === 'unknown'))) {
    return { status: 'region-only', options: [], reason: 'Disponibilidade desconhecida: só é possível sugerir a região, sem garantia de lugares juntos.' };
  }
  const need = req.accessibleNeeded ?? 0;
  const opts: GroupOption[] = [];
  const ok = (s: RowSegment['seats'][number]) =>
    s.state === 'available' && (req.budgetPerPersonMinor === undefined || (s.priceMinor !== undefined && s.priceMinor <= req.budgetPerPersonMinor));
  const sorted = [...segments].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const seg of sorted) {
    const n = seg.seats.length;
    let run = 0;
    for (let i = 0; i < n; i++) {
      run = ok(seg.seats[i]!) ? run + 1 : 0;
      if (run >= req.size) {
        const window = seg.seats.slice(i - req.size + 1, i + 1);
        const acc = window.filter((s) => s.accessible === true).length;
        if (acc >= need) {
          opts.push({ segments: [{ segmentId: seg.id, seatIds: window.map((s) => s.id) }], totalMinor: sumPrices(window), split: false });
          break; // uma opção por segmento (a mais à esquerda) para diversidade
        }
      }
    }
  }
  if (!opts.length && req.allowSplitAdjacentRows && req.size >= 2) {
    const byKey = new Map<string, RowSegment[]>();
    for (const s of sorted) {
      const k = `${s.sectorId}#${s.row}`;
      byKey.set(k, [...(byKey.get(k) ?? []), s]);
    }
    const a = Math.ceil(req.size / 2);
    const b = req.size - a;
    outer: for (const s of sorted) {
      const nextRows = byKey.get(`${s.sectorId}#${s.row + 1}`) ?? [];
      const wa = firstRun(s, a, ok);
      if (!wa) continue;
      for (const t of nextRows) {
        const wb = firstRun(t, b, ok);
        if (!wb) continue;
        const acc = [...wa, ...wb].filter((x) => x.accessible === true).length;
        if (acc < need) continue;
        opts.push({
          segments: [{ segmentId: s.id, seatIds: wa.map((x) => x.id) }, { segmentId: t.id, seatIds: wb.map((x) => x.id) }],
          totalMinor: sumPrices([...wa, ...wb]),
          split: true,
        });
        if (opts.length >= limit) break outer;
      }
    }
  }
  if (!opts.length) {
    return { status: 'none', options: [], reason: `Nenhum bloco de ${req.size} lugares disponíveis lado a lado sem atravessar corredor${req.budgetPerPersonMinor !== undefined ? ' dentro do orçamento' : ''}.` };
  }
  return { status: 'found', options: opts.slice(0, limit), reason: null };
}

function firstRun(seg: RowSegment, k: number, ok: (s: RowSegment['seats'][number]) => boolean) {
  let run = 0;
  for (let i = 0; i < seg.seats.length; i++) {
    run = ok(seg.seats[i]!) ? run + 1 : 0;
    if (run >= k) return seg.seats.slice(i - k + 1, i + 1);
  }
  return null;
}

function sumPrices(seats: readonly { priceMinor?: number }[]): number | null {
  let t = 0;
  for (const s of seats) {
    if (s.priceMinor === undefined) return null;
    t += s.priceMinor;
  }
  return t;
}
