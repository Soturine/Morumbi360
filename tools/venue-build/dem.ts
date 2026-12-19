/**
 * Amostragem de grades de elevação lat/lon (formato sources/terrain-*.json) e combinação de fontes:
 * uma grade fina com lacunas (MDT LiDAR do GeoSampa) sobre uma grade grossa completa (SRTM).
 */
export interface DemGrid {
  lats: number[]; // monotônico (normalmente decrescente)
  lons: number[]; // monotônico
  elevM: (number | null)[][]; // [iLat][iLon]; null = sem dado
}

/** Índice fracionário de v num eixo monotônico, ou NaN se v estiver fora do eixo. */
export function axisFrac(arr: number[], v: number): number {
  const n = arr.length;
  const asc = arr[1]! > arr[0]!;
  const a = arr[0]!, b = arr[n - 1]!;
  if (asc ? v < a || v > b : v > a || v < b) return NaN;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (asc ? arr[m]! <= v : arr[m]! >= v) lo = m; else hi = m;
  }
  return lo + (v - arr[lo]!) / (arr[lo + 1]! - arr[lo]!);
}

/**
 * Bilinear; retorna NaN fora da grade ou se algum dos 4 vizinhos for null.
 * Com `clamp`, pontos fora da grade usam a borda (comportamento antigo do SRTM).
 */
export function sampleDem(g: DemGrid, lat: number, lon: number, clamp = false): number {
  let fy = axisFrac(g.lats, lat), fx = axisFrac(g.lons, lon);
  if (clamp) {
    const asc = (a: number[]) => a[1]! > a[0]!;
    if (Number.isNaN(fy)) fy = (asc(g.lats) ? lat < g.lats[0]! : lat > g.lats[0]!) ? 0 : g.lats.length - 1;
    if (Number.isNaN(fx)) fx = (asc(g.lons) ? lon < g.lons[0]! : lon > g.lons[0]!) ? 0 : g.lons.length - 1;
  }
  if (Number.isNaN(fy) || Number.isNaN(fx)) return NaN;
  const iy = Math.min(g.lats.length - 2, Math.floor(fy)), ix = Math.min(g.lons.length - 2, Math.floor(fx));
  const ay = fy - iy, ax = fx - ix, e = g.elevM;
  // vizinho null só invalida se tiver peso (numa borda exata o vizinho de peso 0 é ignorado)
  const cells: [number | null | undefined, number][] = [
    [e[iy]![ix], (1 - ax) * (1 - ay)], [e[iy]![ix + 1], ax * (1 - ay)],
    [e[iy + 1]![ix], (1 - ax) * ay], [e[iy + 1]![ix + 1], ax * ay],
  ];
  let sum = 0;
  for (const [v, w] of cells) {
    if (w === 0) continue;
    if (v == null) return NaN;
    sum += v * w;
  }
  return sum;
}

export interface MergedDem {
  /** Elevação: fina onde houver, grossa (deslocada por `offsetM`) no resto. */
  at(lat: number, lon: number): number;
  /** Mediana de (fina − grossa) nos pontos de sobreposição; corrige datum/viés do SRTM. */
  offsetM: number;
  /** Fração das amostras de calibração com dado fino. */
  overlap: number;
}

/**
 * Combina `fine` (com lacunas) sobre `coarse` (completo). O deslocamento vertical entre as fontes
 * é estimado pela mediana das diferenças em `probe` pontos, para evitar degrau na borda da cobertura.
 */
export function mergeDems(fine: DemGrid | null, coarse: DemGrid, probe: [number, number][]): MergedDem {
  if (!fine) return { at: (la, lo) => sampleDem(coarse, la, lo, true), offsetM: 0, overlap: 0 };
  const d: number[] = [];
  for (const [la, lo] of probe) {
    const f = sampleDem(fine, la, lo);
    if (!Number.isNaN(f)) d.push(f - sampleDem(coarse, la, lo, true));
  }
  d.sort((a, b) => a - b);
  const offsetM = d.length ? d[Math.floor(d.length / 2)]! : 0;
  return {
    at: (la, lo) => {
      const f = sampleDem(fine, la, lo);
      return Number.isNaN(f) ? sampleDem(coarse, la, lo, true) + offsetM : f;
    },
    offsetM,
    overlap: probe.length ? d.length / probe.length : 0,
  };
}
