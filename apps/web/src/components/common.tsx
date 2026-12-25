import type { Confidence, Evidence, Source } from '@m360/stadium-core';
import { locale, t } from '../i18n/index.ts';

const LABEL: Record<Confidence, string> = {
  VERIFIED: 'Verificado',
  DOCUMENTED: 'Documentado',
  RECONSTRUCTED: 'Reconstruído',
  ESTIMATED: 'Estimado',
  SYNTHETIC: 'Sintético',
  UNKNOWN: 'Desconhecido',
};
export const confidenceLabel = (c: Confidence) => t(LABEL[c]);

export function ConfidenceChip({ c, title }: { c: Confidence; title?: string }) {
  return (
    <span className={`chip c-${c}`} title={title ?? t('Confiança: {c}', { c: t(LABEL[c]) })}>
      {t(LABEL[c])}
    </span>
  );
}

/** Texto que vem dos dados e fica no idioma da fonte. */
export const Data = ({ children }: { children: React.ReactNode }) => <span lang="pt-BR">{children}</span>;

export function EvidenceLine({ e, sources }: { e: Evidence; sources: readonly Source[] }) {
  const srcs = e.sourceIds.map((id) => sources.find((s) => s.id === id)).filter((s): s is Source => !!s);
  return (
    <div className="evidence">
      <ConfidenceChip c={e.confidence} /> <Data>{e.method}</Data>
      {e.uncertaintyM !== undefined && <> {t('Incerteza de cerca de ±{n} m.', { n: e.uncertaintyM.toLocaleString(locale()) })}</>}
      {srcs.length > 0 && (
        <> {t('Fontes:')} {srcs.map((s, i) => (
          <span key={s.id}>{i > 0 && ', '}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.publisher}</a> : s.publisher}{!s.official && ` (${t('não oficial')})`}</span>
        ))}.</>
      )}
      {e.note && <div><Data>{e.note}</Data></div>}
    </div>
  );
}

/** Linha de medida: rótulo à esquerda, valor à direita e uma explicação curta embaixo. */
export function Metric({ k, v, h }: { k: string; v: string; h?: string | undefined }) {
  return (
    <div className="metric">
      <dt>{k}{h && <small>{h}</small>}</dt>
      <dd className="v">{v}</dd>
    </div>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  // Marca própria: três anéis da arquibancada e o campo (sem escudo, sem marca de terceiros).
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <ellipse cx="17" cy="17" rx="12.5" ry="15.5" fill="none" stroke="var(--red)" strokeWidth="3" />
      <ellipse cx="17" cy="17" rx="8" ry="11" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="13.4" y="11.5" width="7.2" height="11" rx="0.6" fill="var(--grass)" />
    </svg>
  );
}

export const fmtM = (m: number) => `${m.toLocaleString(locale(), { maximumFractionDigits: m < 10 ? 1 : 0 })} m`;
export const fmtPct = (x: number) => `${(x * 100).toLocaleString(locale(), { maximumFractionDigits: 1 })}%`;
export const fmtDeg = (d: number) => `${d.toLocaleString(locale(), { maximumFractionDigits: 0 })}°`;
export const fmtCm = (m: number) => `${(m * 100).toLocaleString(locale(), { maximumFractionDigits: 1 })} cm`;
/** "dom., 28 de dez., 16:00" a partir do horário local do estádio, sem converter fuso. */
export const fmtWhen = (when: string) => new Date(`${when}:00Z`).toLocaleString(locale(), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
