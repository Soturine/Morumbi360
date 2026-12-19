/**
 * Recomendação explicável: filtros duros → utilidades normalizadas [0,1] → média ponderada.
 * score = Σ w_i·u_i / Σ w_i sobre critérios com dado conhecido; dados ausentes NÃO viram 0 nem 1:
 * reduzem a cobertura, que é exibida. Empates resolvidos por ID (determinístico).
 */
export type CriterionId = 'visibility' | 'proximity' | 'centrality' | 'price' | 'shade' | 'height';

export interface Candidate {
  readonly id: string;
  readonly label: string;
  /** Valores brutos; undefined = desconhecido. */
  readonly values: Partial<Record<CriterionId, number>>;
  /** Preço em centavos (BRL) informado e sua origem; undefined = desconhecido. */
  readonly priceMinor?: number;
  readonly placement?: 'lateral' | 'behind-goal' | 'corner' | 'unknown';
  readonly accessible?: boolean | undefined;
}

export interface Preferences {
  readonly weights: Partial<Record<CriterionId, number>>;
  /** Orçamento máximo por pessoa em centavos; undefined = sem limite. */
  readonly budgetMinor?: number;
  /** Se true, candidatos com preço desconhecido são excluídos quando há orçamento. */
  readonly strictBudget?: boolean;
  readonly placement?: 'lateral' | 'behind-goal' | 'any';
  readonly requireAccessible?: boolean;
}

export interface Contribution {
  readonly criterion: CriterionId;
  readonly weight: number;
  readonly utility: number | null;
}

export interface Ranked {
  readonly candidate: Candidate;
  readonly score: number | null;
  /** Fração do peso total coberta por dados conhecidos. */
  readonly coverage: number;
  readonly contributions: readonly Contribution[];
  readonly flags: readonly string[];
}

export interface RecommendationResult {
  readonly ranked: readonly Ranked[];
  readonly excluded: readonly { readonly candidate: Candidate; readonly reason: string }[];
  readonly message: string | null;
}

/** Utilidades: direção e faixa explícitas (maior é melhor após transformação). */
export const UTILITY: Record<CriterionId, { readonly better: 'higher' | 'lower'; readonly label: string }> = {
  visibility: { better: 'higher', label: 'Campo visível' },
  proximity: { better: 'lower', label: 'Proximidade do gramado' },
  centrality: { better: 'higher', label: 'Centralidade (lateral)' },
  price: { better: 'lower', label: 'Economia' },
  shade: { better: 'higher', label: 'Sombra no horário' },
  height: { better: 'higher', label: 'Altura (visão tática)' },
};

export function recommend(candidates: readonly Candidate[], prefs: Preferences): RecommendationResult {
  const excluded: { candidate: Candidate; reason: string }[] = [];
  const pool: Candidate[] = [];
  for (const c of candidates) {
    if (prefs.requireAccessible && c.accessible !== true) {
      excluded.push({ candidate: c, reason: c.accessible === false ? 'sem acessibilidade documentada' : 'acessibilidade desconhecida' });
      continue;
    }
    if (prefs.placement && prefs.placement !== 'any' && c.placement !== prefs.placement) {
      excluded.push({ candidate: c, reason: 'posição diferente da preferida' });
      continue;
    }
    if (prefs.budgetMinor !== undefined) {
      if (c.priceMinor === undefined) {
        if (prefs.strictBudget) {
          excluded.push({ candidate: c, reason: 'preço desconhecido (orçamento estrito)' });
          continue;
        }
      } else if (c.priceMinor > prefs.budgetMinor) {
        excluded.push({ candidate: c, reason: 'acima do orçamento' });
        continue;
      }
    }
    pool.push(c);
  }
  const criteria = (Object.keys(UTILITY) as CriterionId[]).filter((k) => (prefs.weights[k] ?? 0) > 0);
  const ranges = new Map<CriterionId, [number, number]>();
  for (const k of criteria) {
    const vals = pool.map((c) => (k === 'price' ? c.priceMinor : c.values[k])).filter((v): v is number => v !== undefined && Number.isFinite(v));
    if (vals.length) ranges.set(k, [Math.min(...vals), Math.max(...vals)]);
  }
  const totalW = criteria.reduce((s, k) => s + (prefs.weights[k] ?? 0), 0);
  const ranked: Ranked[] = pool.map((c) => {
    const contributions: Contribution[] = [];
    let num = 0, den = 0;
    const flags: string[] = [];
    for (const k of criteria) {
      const w = prefs.weights[k] ?? 0;
      const raw = k === 'price' ? c.priceMinor : c.values[k];
      const r = ranges.get(k);
      let u: number | null = null;
      if (raw !== undefined && Number.isFinite(raw) && r) {
        const span = r[1] - r[0];
        const x = span > 0 ? (raw - r[0]) / span : 1; // todos iguais → neutro máximo
        u = UTILITY[k].better === 'higher' ? x : 1 - x;
        num += w * u;
        den += w;
      } else {
        flags.push(`${UTILITY[k].label}: desconhecido`);
      }
      contributions.push({ criterion: k, weight: w, utility: u });
    }
    if (c.priceMinor === undefined && prefs.budgetMinor !== undefined) flags.push('preço desconhecido — confira no canal oficial');
    return { candidate: c, score: den > 0 ? num / den : null, coverage: totalW > 0 ? den / totalW : 0, contributions, flags };
  });
  ranked.sort((a, b) => {
    // Sem score vai para o fim; depois score desc; cobertura desc; ID asc (estável).
    if (a.score === null && b.score !== null) return 1;
    if (b.score === null && a.score !== null) return -1;
    const ds = (b.score ?? 0) - (a.score ?? 0);
    if (Math.abs(ds) > 1e-12) return ds;
    const dc = b.coverage - a.coverage;
    if (Math.abs(dc) > 1e-12) return dc;
    return a.candidate.id < b.candidate.id ? -1 : a.candidate.id > b.candidate.id ? 1 : 0;
  });
  let message: string | null = null;
  if (!candidates.length) message = 'Nenhum setor disponível para avaliar.';
  else if (!pool.length) message = 'Nenhuma opção atende às restrições. Relaxe orçamento, posição ou acessibilidade.';
  else if (totalW === 0) message = 'Todos os pesos estão em zero: a lista não está ordenada por preferência.';
  return { ranked, excluded, message };
}
