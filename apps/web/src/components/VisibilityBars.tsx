import type { PositionMetrics } from '../workers/protocol.ts';
import { t } from '../i18n/index.ts';
import { fmtPct } from './common.tsx';

function Row({ label, value, range, hint, main }: { label: string; value: number; range?: { lo: number; hi: number } | null; hint: string; main?: boolean }) {
  return (
    <div className={`vis-row${main ? ' main' : ''}`}>
      <div className="vis-head metric"><span className="k">{label}</span><span className="v">{fmtPct(value)}</span></div>
      <div className="vis-track" aria-hidden="true">
        <span className="vis-fill" style={{ width: `${value * 100}%` }} />
        {range && range.hi - range.lo > 0.002 && <span className="vis-range" style={{ left: `${range.lo * 100}%`, width: `${(range.hi - range.lo) * 100}%` }} />}
      </div>
      <p className="hint">{hint}</p>
    </div>
  );
}

/** Quanto do gramado se vê em três situações, na mesma escala de 0 a 100%. */
export function VisibilityBars({ m }: { m: PositionMetrics }) {
  const r = m.visibilityRange;
  const wide = r && r.hi - r.lo > 0.002;
  return (
    <div className="vis">
      <Row main label={t('Campo fisicamente visível')} value={m.visibility.physicalVisibility} range={r}
        hint={r ? (wide ? t('Entre {a} e {b}, conforme a incerteza do perfil da arquibancada (faixa listrada).', { a: fmtPct(r.lo), b: fmtPct(r.hi) }) : t('Não muda dentro da incerteza do perfil da arquibancada.')) : t('Este perfil não tem margem informada.')} />
      {m.visibilityMatchday !== null && <Row label={t('Em dia de jogo, com as placas de publicidade')} value={m.visibilityMatchday} hint={t('As placas são móveis; altura e posição são estimadas.')} />}
      <Row label={t('Com a torcida em pé à frente')} value={m.visibilityCrowdStanding} hint={t('Cenário simulado: duas fileiras em pé, mais as placas.')} />
    </div>
  );
}
