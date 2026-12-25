import { useEffect, useMemo, useState } from 'react';
import {
  type Candidate, type CriterionId, findGroupSeats, mulberry32, recommend, representativePosition, type RowSegment, topSensitivity,
  sectorReferencePositions, UTILITY,
} from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import type { PositionMetrics } from '../workers/protocol.ts';
import { formatBrl, parseBrlToMinor } from '../storage/local.ts';
import { num, t } from '../i18n/index.ts';
import { coreText } from '../i18n/core.ts';

const criterion = (k: CriterionId) => t(UTILITY[k].label);

const DEFAULT_W: Record<CriterionId, number> = { visibility: 3, proximity: 2, centrality: 2, price: 2, shade: 0, height: 0 };

export function RecommendPanel() {
  const { venue, batch } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const [w, setW] = useState(DEFAULT_W);
  const [budget, setBudget] = useState('');
  const [strict, setStrict] = useState(false);
  const [placement, setPlacement] = useState<'any' | 'lateral' | 'behind-goal'>('any');
  const [metrics, setMetrics] = useState<Map<string, PositionMetrics> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const sectors = useMemo(() => model.sectors.filter((x) => x.angularRangeDeg), [model]);
  const reps = useMemo(() => sectors.map((x) => ({ sector: x, pos: representativePosition(model, x) })).filter((x) => x.pos), [sectors, model]);

  useEffect(() => {
    if (!batch) return;
    let live = true;
    setMetrics(null);
    batch.batch(reps.map((r) => r.pos!.id), s.scenario.when)
      .then((res) => live && setMetrics(new Map(res.map((m) => [m.positionId, m]))))
      .catch((e: Error) => live && e.message !== 'cancelado' && setErr(e.message));
    return () => { live = false; };
  }, [batch, reps, s.scenario.when]);

  const budgetMinor = budget.trim() ? parseBrlToMinor(budget) : undefined;
  const candidates: Candidate[] = reps.map(({ sector, pos }) => {
    const m = metrics?.get(pos!.id);
    const price = s.userPrices.find((p) => p.sectorId === sector.id)?.amountMinor;
    const bearing = m ? (m.distances.bearingDeg * Math.PI) / 180 : null;
    return {
      id: sector.id,
      label: sector.name,
      placement: sector.placement,
      accessible: sector.accessibility === 'documented' ? true : undefined,
      ...(price !== undefined ? { priceMinor: price } : {}),
      values: m ? {
        visibility: m.visibility.physicalVisibility,
        proximity: m.distances.toNearestFieldM,
        centrality: Math.abs(Math.sin(bearing!)),
        height: m.distances.eyeHeightM,
        ...(m.shade === 'sun' || m.shade === 'shade' ? { shade: m.shade === 'shade' ? 1 : 0 } : {}),
      } : {},
    };
  });
  const prefs = { weights: w, ...(budgetMinor !== undefined && budgetMinor !== null ? { budgetMinor } : {}), strictBudget: strict, placement };
  const result = recommend(candidates, prefs);
  const sens = metrics && result.ranked.length > 1 ? topSensitivity(candidates, prefs) : null;
  const sensLabel = (id: string | null) => (id ? result.ranked.find((r) => r.candidate.id === id)?.candidate.label ?? id : t('nenhum'));

  return (
    <div>
      <h2>{t('Recomendar setores')}</h2>
      <p className="lead">{t('Diga o que importa para você. A nota compara o ponto central de cada setor; dado que falta não conta a favor nem contra.')}</p>
      {err && <div className="notice err">{err}</div>}

      <h3>{t('O que importa')}</h3>
      {(Object.keys(DEFAULT_W) as CriterionId[]).map((k) => (
        <label key={k} className="field weight">
          <span>{criterion(k)}</span><output>{w[k] === 0 ? t('ignorar') : num(w[k])}</output>
          <input type="range" min={0} max={5} step={1} value={w[k]} aria-label={t('Peso de {k}', { k: criterion(k) })} onChange={(e) => setW({ ...w, [k]: +e.target.value })} />
        </label>
      ))}
      <div className="row">
        <label className="field" style={{ flex: 1 }}>
          {t('Posição')}
          <select value={placement} onChange={(e) => setPlacement(e.target.value as typeof placement)}>
            <option value="any">{t('Qualquer')}</option>
            <option value="lateral">{t('Lateral')}</option>
            <option value="behind-goal">{t('Atrás do gol')}</option>
          </select>
        </label>
        <label className="field" style={{ flex: 1 }}>
          {t('Orçamento por pessoa (R$)')}
          <input type="text" inputMode="decimal" placeholder={t('ex.: 110,00')} value={budget} onChange={(e) => setBudget(e.target.value)} aria-invalid={budgetMinor === null} />
        </label>
      </div>
      {budgetMinor === null && <div className="notice err">{t('Valor inválido. Use vírgula para os centavos: 110, 110,50 ou 1.234,56.')}</div>}
      <label className="check">
        <input type="checkbox" checked={strict} onChange={(e) => setStrict(e.target.checked)} /> {t('Excluir setores sem preço informado')}
      </label>

      <h3>{t('Resultado')}</h3>
      {!metrics && !err && <p className="lead" role="status">{t('Calculando os setores…')}</p>}
      {result.message && <div className="notice">{coreText(result.message)}</div>}
      {result.constantCriteria.length > 0 && (
        <div className="notice" role="note">
          {t('Fora da nota, porque não diferenciam os setores agora: {k}.', { k: result.constantCriteria.map(criterion).join(', ') })}
        </div>
      )}
      {sens && sens.topId && (
        <div className="notice info" role="note" aria-label={t('Robustez do 1º lugar')}>
          <strong>{t('Robustez do 1º lugar.')}</strong>{' '}
          {sens.stable
            ? t('Continua em 1º se você mudar qualquer peso em ±50% ou zerá-lo.')
            : t('Muda se você mexer em {k}: {p}.', {
              k: sens.flippingCriteria.map((k) => criterion(k).toLowerCase()).join(', '),
              p: sens.probes.filter((p) => p.topId !== sens.topId).slice(0, 3).map((p) => t('com {k} {f}, passa {s}', { k: criterion(p.criterion).toLowerCase(), f: p.factor === 0 ? t('zerado') : `×${num(p.factor, 1)}`, s: sensLabel(p.topId) })).join('; '),
            })}
          {sens.missingDataCouldFlip && ` ${t('Com os dados que faltam, o 2º colocado ainda pode passar o 1º.')}`}
        </div>
      )}
      <ol className="list" aria-label={t('Setores recomendados')}>
        {result.ranked.map((r, i) => (
          <li key={r.candidate.id} className="ranked">
            <div className="spread">
              <strong><span className="rank">{i + 1}</span> {r.candidate.label}</strong>
              <span>{r.score === null ? t('sem dados comparáveis') : <><b>{Math.round(r.score * 100)}</b>/100</>}</span>
            </div>
            {r.score !== null && <div className="bar" aria-hidden="true"><span style={{ width: `${r.score * 100}%` }} /></div>}
            <p className="hint">
              {r.contributions.filter((c) => c.weight > 0).map((c) => `${criterion(c.criterion)} ${c.status === 'scored' ? Math.round(c.utility! * 100) : c.status === 'constant' ? t('igual em todos') : '?'}`).join(', ')}.{' '}
              {r.coverage < 0.995 && t('Dados disponíveis: {n}%.', { n: Math.round(r.coverage * 100) })}
              {r.scoreRange && r.scoreRange[1] - r.scoreRange[0] > 0.005 && <> {t('Entre {a} e {b}, conforme os dados que faltam.', { a: Math.round(r.scoreRange[0] * 100), b: Math.round(r.scoreRange[1] * 100) })}</>}
            </p>
            {r.flags.length > 0 && <p className="hint warn">{r.flags.map(coreText).join('; ')}</p>}
            <div className="row" style={{ marginTop: 6 }}>
              <button className="btn small" onClick={() => { const sec = model.sectorById(r.candidate.id)!; s.selectSector(sec.id, sec.levelId); const p = representativePosition(model, sec); if (p) { s.selectPosition(p.id); if (!s.view2dOnly) s.setMode('seat'); } }}>{t('Ver deste setor')}</button>
            </div>
          </li>
        ))}
      </ol>
      {result.excluded.length > 0 && (
        <details>
          <summary>{t('Excluídos ({n})', { n: result.excluded.length })}</summary>
          <ul>{result.excluded.map((x) => <li key={x.candidate.id}>{x.candidate.label}: {coreText(x.reason)}</li>)}</ul>
        </details>
      )}

      <h3>{t('Preços que você viu')}</h3>
      <p className="lead">{t('Não temos preços oficiais. Anote o que você viu no canal oficial: fica só neste dispositivo e entra na nota como “informado por você”.')}</p>
      <PriceTable />

      <GroupSection />
      {pack.kind === 'real' && <p className="hint">{t('A nota vem da geometria estimada. Ela ordena setores; não prevê se você vai gostar.')}</p>}
    </div>
  );
}

function PriceTable() {
  const { venue } = useVenue();
  const s = useApp();
  const [draft, setDraft] = useState<Record<string, string>>({});
  return (
    <table>
      <tbody>
        {venue.model.sectors.filter((x) => x.angularRangeDeg).map((x) => {
          const cur = s.userPrices.find((p) => p.sectorId === x.id);
          const val = draft[x.id] ?? (cur ? (cur.amountMinor / 100).toFixed(2).replace('.', ',') : '');
          const parsed = val.trim() ? parseBrlToMinor(val) : null;
          return (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td style={{ width: 130 }}>
                <input type="text" inputMode="decimal" aria-label={t('Preço visto para {s}', { s: x.name })} aria-invalid={val.trim() !== "" && parsed === null} placeholder="R$" value={val}
                  onChange={(e) => setDraft({ ...draft, [x.id]: e.target.value })}
                  onBlur={() => { if (!val.trim()) s.setUserPrice(x.id, null); else if (parsed !== null) s.setUserPrice(x.id, parsed, 'informado pelo usuário'); }} />
              </td>
              <td style={{ width: 90, fontSize: 12, color: 'var(--muted)' }}>{cur ? formatBrl(cur.amountMinor) : val.trim() && parsed === null ? t('inválido') : ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Grupos: no Morumbi não há inventário numerado público → só região. Demonstração com inventário FICTÍCIO no venue sintético. */
function GroupSection() {
  const { venue } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const [size, setSize] = useState(4);
  const [split, setSplit] = useState(false);
  const sector = s.selectedSectorId ? model.sectorById(s.selectedSectorId) : undefined;
  const isDemo = pack.kind === 'synthetic' && sector?.occupancy === 'numbered';
  const segments: RowSegment[] = useMemo(() => {
    if (!sector) return [];
    const refs = sectorReferencePositions(model, sector, 10);
    const rnd = mulberry32(42);
    // DEMO: segmentos de 12 lugares por fileira de referência com disponibilidade fictícia determinística
    return [...new Set(refs.map((p) => p.row))].flatMap((row) =>
      [0, 1].map((seg) => ({
        id: `${sector.id}-f${String(row).padStart(2, '0')}-s${seg}`,
        sectorId: sector.id,
        row,
        seats: Array.from({ length: 12 }, (_, i) => ({
          id: `${sector.id}-f${row}-s${seg}-${i + 1}`,
          state: isDemo ? (rnd() < 0.55 ? 'available' as const : 'unavailable' as const) : 'unknown' as const,
          priceMinor: 8000,
        })),
      })));
  }, [sector, model, isDemo]);
  const res = sector ? findGroupSeats(segments, { size, allowSplitAdjacentRows: split }) : null;
  return (
    <>
      <h3>{t('Ir em grupo')}</h3>
      {!sector && <p className="lead">{t('Escolha um setor em Explorar para ver o que dá para sugerir ao grupo.')}</p>}
      {sector && (
        <div className="card">
          <div className="row">
            <label className="field" style={{ flex: 1 }}>{t('Pessoas')}<input type="number" min={1} max={20} value={size} onChange={(e) => setSize(Math.max(1, Math.min(20, Math.round(+e.target.value) || 1)))} /></label>
            <label className="check"><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> {t('Aceito dividir em fileiras vizinhas')}</label>
          </div>
          {isDemo && <div className="notice">{t('DEMONSTRAÇÃO com inventário fictício. Não é disponibilidade real.')}</div>}
          {res?.status === 'region-only' && <div className="notice info">{sector.name}: {coreText(res.reason ?? '')} {t('Chegue cedo e combine um ponto de encontro.')}</div>}
          {res?.status === 'none' && <div className="notice">{coreText(res.reason ?? '')}</div>}
          {res?.status === 'invalid' && <div className="notice err">{coreText(res.reason ?? '')}</div>}
          {res?.status === 'found' && (
            <ul className="list">{res.options.map((o, i) => <li key={i}>{o.split ? t('Dividido:') : t('Juntos:')} {o.segments.map((g) => `${g.segmentId} (${g.seatIds.length})`).join(' + ')}{o.totalMinor !== null ? `, ${t('total fictício {v}', { v: formatBrl(o.totalMinor) })}` : ''}</li>)}</ul>
          )}
        </div>
      )}
    </>
  );
}
