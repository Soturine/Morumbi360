import type { Confidence, Evidence, Source } from '@m360/stadium-core';

const LABEL: Record<Confidence, string> = {
  VERIFIED: 'Verificado',
  DOCUMENTED: 'Documentado',
  RECONSTRUCTED: 'Reconstruído',
  ESTIMATED: 'Estimado',
  SYNTHETIC: 'Sintético',
  UNKNOWN: 'Desconhecido',
};

export function ConfidenceChip({ c, title }: { c: Confidence; title?: string }) {
  return (
    <span className={`chip c-${c}`} title={title ?? `Confiança: ${LABEL[c]}`}>
      {LABEL[c]}
    </span>
  );
}

export function EvidenceLine({ e, sources }: { e: Evidence; sources: readonly Source[] }) {
  const srcs = e.sourceIds.map((id) => sources.find((s) => s.id === id)).filter((s): s is Source => !!s);
  return (
    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
      <ConfidenceChip c={e.confidence} /> {e.method}
      {e.uncertaintyM !== undefined && <> · incerteza ≈ ±{e.uncertaintyM} m</>}
      {srcs.length > 0 && (
        <> · Fontes: {srcs.map((s, i) => (
          <span key={s.id}>{i > 0 && ', '}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}</a> : s.publisher}{!s.official && ' (não oficial)'}</span>
        ))}</>
      )}
      {e.note && <div>{e.note}</div>}
    </div>
  );
}

export function Metric({ k, v, h }: { k: string; v: string; h?: string | undefined }) {
  return (
    <div className="metric">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
      {h && <div className="h">{h}</div>}
    </div>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  // Marca própria: anel elíptico com três faixas (sem escudo, sem marca de terceiros).
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <ellipse cx="16" cy="16" rx="14" ry="11" fill="#111" stroke="#fff" strokeWidth="1.5" />
      <ellipse cx="16" cy="16" rx="10" ry="7.5" fill="none" stroke="#e1252f" strokeWidth="3" />
      <rect x="11" y="13" width="10" height="6" rx="1" fill="#2f7d32" stroke="#fff" strokeWidth="0.8" />
    </svg>
  );
}

export const fmtM = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: m < 10 ? 1 : 0 })} m`;
export const fmtPct = (x: number) => `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
export const fmtDeg = (d: number) => `${d.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}°`;
