/**
 * Recomendação explicável: filtros duros → utilidades normalizadas [0,1] → média ponderada.
 *
 * Regras (auditoria GAP-03, 2026-12-19):
 *  - Só critérios que DISCRIMINAM (valores conhecidos com variação no conjunto) entram no score.
 *    Um critério sem variação, ou que só um candidato conhece, não informa nada sobre a ordem e fica de fora
 *    para todos (antes, preço único virava utilidade 0 e punia quem tinha o dado).
 *  - Dado ausente num critério discriminante entra como utilidade neutra 0,5 no score pontual, e o
 *    intervalo `scoreRange` mostra o pior (0) e o melhor (1) caso. Assim a falta de dado não esconde
 *    uma fraqueza nem vira vantagem.
 *  - score = null quando o candidato não tem nenhum dado conhecido num critério discriminante.
 *  - Empates: score desc → cobertura desc → ID asc (determinístico).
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
  /** Cobertura mínima (0–1) do peso por dados conhecidos; abaixo disso o candidato é excluído. */
  readonly minCoverage?: number;
}

export interface Contribution {
  readonly criterion: CriterionId;
  readonly weight: number;
  /** Utilidade em [0,1]; null quando desconhecida ou quando o critério não discrimina. */
  readonly utility: number | null;
  /** scored = dado conhecido e critério discriminante; unknown = dado ausente; constant = critério sem variação no conjunto. */
  readonly status: 'scored' | 'unknown' | 'constant';
}

export interface Ranked {
  readonly candidate: Candidate;
  readonly score: number | null;
  /** [pior, melhor] caso para os dados ausentes (igual a [score, score] com cobertura total). */
  readonly scoreRange: readonly [number, number] | null;
  /** Fração do peso total coberta por dados conhecidos. */
  readonly coverage: number;
  readonly contributions: readonly Contribution[];
  readonly flags: readonly string[];
}

export interface RecommendationResult {
  readonly ranked: readonly Ranked[];
  readonly excluded: readonly { readonly candidate: Candidate; readonly reason: string }[];
  readonly message: string | null;
  /** Critérios com peso que não discriminam neste conjunto (todos iguais ou só um valor conhecido). */
  readonly constantCriteria: readonly CriterionId[];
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
  const rawOf = (c: Candidate, k: CriterionId) => { const v = k === 'price' ? c.priceMinor : c.values[k]; return v !== undefined && Number.isFinite(v) ? v : undefined; };
  const ranges = new Map<CriterionId, [number, number]>();
  const constantCriteria: CriterionId[] = [];
  for (const k of criteria) {
    const vals = pool.map((c) => rawOf(c, k)).filter((v): v is number => v !== undefined);
    if (!vals.length) continue;
    const lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo > 1e-12 * Math.max(1, Math.abs(hi))) ranges.set(k, [lo, hi]);
    else constantCriteria.push(k);
  }
  const totalW = criteria.reduce((s, k) => s + (prefs.weights[k] ?? 0), 0);
  let ranked: Ranked[] = pool.map((c) => {
    const contributions: Contribution[] = [];
    let num = 0, den = 0, unknownW = 0, knownW = 0, scoredW = 0;
    const flags: string[] = [];
    for (const k of criteria) {
      const w = prefs.weights[k] ?? 0;
      const raw = rawOf(c, k);
      const r = ranges.get(k);
      if (raw === undefined) {
        flags.push(`${UTILITY[k].label}: desconhecido`);
        if (r) { num += w * 0.5; den += w; unknownW += w; }
        contributions.push({ criterion: k, weight: w, utility: null, status: 'unknown' });
        continue;
      }
      knownW += w;
      if (!r) { contributions.push({ criterion: k, weight: w, utility: null, status: 'constant' }); continue; }
      const x = (raw - r[0]) / (r[1] - r[0]);
      const u = UTILITY[k].better === 'higher' ? x : 1 - x;
      num += w * u; den += w; scoredW += w;
      contributions.push({ criterion: k, weight: w, utility: u, status: 'scored' });
    }
    if (c.priceMinor === undefined && prefs.budgetMinor !== undefined) flags.push('preço desconhecido — confira no canal oficial');
    const hasScore = den > 0 && scoredW > 0;
    const score = hasScore ? num / den : null;
    const half = hasScore ? (0.5 * unknownW) / den : 0;
    return {
      candidate: c, score,
      scoreRange: score === null ? null : [score - half, score + half] as const,
      coverage: totalW > 0 ? knownW / totalW : 0,
      contributions, flags,
    };
  });
  if (prefs.minCoverage !== undefined && prefs.minCoverage > 0) {
    const min = prefs.minCoverage;
    ranked = ranked.filter((r) => {
      if (r.coverage + 1e-12 >= min) return true;
      excluded.push({ candidate: r.candidate, reason: `dados insuficientes (cobertura ${Math.round(r.coverage * 100)}% < ${Math.round(min * 100)}%)` });
      return false;
    });
  }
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
  else if (!pool.length || !ranked.length) message = 'Nenhuma opção atende às restrições. Relaxe orçamento, posição ou acessibilidade.';
  else if (totalW === 0) message = 'Todos os pesos estão em zero: a lista não está ordenada por preferência.';
  return { ranked, excluded, message, constantCriteria };
}

export interface WeightProbe {
  readonly criterion: CriterionId;
  /** Fator aplicado ao peso (0 = critério removido). */
  readonly factor: number;
  /** ID do 1º lugar com esse peso alterado (null se ninguém tiver score). */
  readonly topId: string | null;
}

export interface Sensitivity {
  /** 1º lugar com os pesos atuais. */
  readonly topId: string | null;
  readonly probes: readonly WeightProbe[];
  /** Critérios cuja mudança de peso troca o 1º lugar. */
  readonly flippingCriteria: readonly CriterionId[];
  /** true quando nenhuma variação testada troca o 1º lugar. */
  readonly stable: boolean;
  /**
   * true quando as faixas [pior, melhor] de score do 1º e do 2º se sobrepõem: os dados que faltam
   * poderiam inverter a ordem, mesmo sem mexer nos pesos.
   */
  readonly missingDataCouldFlip: boolean;
}

/**
 * Análise de sensibilidade do 1º lugar (RF08): refaz a recomendação com cada peso ativo multiplicado
 * pelos fatores dados (padrão: 0, 0,5 e 1,5) e diz quais critérios trocam o vencedor.
 * Não altera a recomendação nem esconde critérios; só informa a robustez da ordem.
 */
export function topSensitivity(candidates: readonly Candidate[], prefs: Preferences, factors: readonly number[] = [0, 0.5, 1.5]): Sensitivity {
  const top = (p: Preferences) => {
    const r = recommend(candidates, p).ranked;
    return r[0] && r[0].score !== null ? r[0] : null;
  };
  const base = recommend(candidates, prefs).ranked;
  const first = base[0] && base[0].score !== null ? base[0] : null;
  const second = base[1] && base[1].score !== null ? base[1] : null;
  const probes: WeightProbe[] = [];
  const flipping = new Set<CriterionId>();
  for (const k of Object.keys(UTILITY) as CriterionId[]) {
    const w = prefs.weights[k] ?? 0;
    if (w <= 0) continue;
    for (const f of factors) {
      const t = top({ ...prefs, weights: { ...prefs.weights, [k]: w * f } });
      const topId = t ? t.candidate.id : null;
      probes.push({ criterion: k, factor: f, topId });
      if (topId !== (first?.candidate.id ?? null)) flipping.add(k);
    }
  }
  const missingDataCouldFlip = !!(first?.scoreRange && second?.scoreRange && second.scoreRange[1] > first.scoreRange[0] + 1e-12);
  return {
    topId: first?.candidate.id ?? null,
    probes,
    flippingCriteria: [...flipping],
    stable: flipping.size === 0,
    missingDataCouldFlip,
  };
}
