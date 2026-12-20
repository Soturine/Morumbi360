import { createContext, useContext } from 'react';
import type { LoadedVenue } from '../data/venues.ts';
import type { AnalysisClient } from '../workers/client.ts';
import type { StadiumRenderer } from '../engine/StadiumRenderer.ts';

export interface VenueCtx {
  readonly venue: LoadedVenue;
  /** Worker para métricas de posição (interativo). */
  readonly analysis: AnalysisClient | null;
  /** Worker para grades de heatmap e lotes (longos). */
  readonly batch: AnalysisClient | null;
  readonly rendererRef: { current: StadiumRenderer | null };
}

export const VenueContext = createContext<VenueCtx | null>(null);

export function useVenue(): VenueCtx {
  const v = useContext(VenueContext);
  if (!v) throw new Error('VenueContext ausente');
  return v;
}
