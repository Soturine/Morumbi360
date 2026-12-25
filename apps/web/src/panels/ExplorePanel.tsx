import { useEffect, useRef } from 'react';
import { representativePosition, sectorReferencePositions, type Sector } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp, type HeatMetric } from '../state/store.ts';
import { ConfidenceChip, Data, EvidenceLine, fmtPct, fmtWhen } from '../components/common.tsx';
import { BowlSection } from '../components/BowlSection.tsx';
import { HEAT_STOPS_CSS } from '../engine/build/seats.ts';
import { num, t } from '../i18n/index.ts';

const HEAT_LABEL: Record<HeatMetric, string> = {
  none: 'Nenhum',
  visibility: 'Campo visível',
  distance: 'Proximidade do gramado',
  height: 'Altura dos olhos',
  shade: 'Sombra no horário',
};
const PLACEMENT = { lateral: 'Lateral do campo', 'behind-goal': 'Atrás do gol', corner: 'Canto', unknown: 'Posição não documentada' } as const;
const OCCUPANCY = { numbered: 'lugares numerados', 'general-admission': 'ocupação livre', unknown: 'numeração não documentada (confira no ingresso)' } as const;

export function ExplorePanel() {
  const { venue } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const selected = useRef<HTMLLIElement>(null);
  useEffect(() => { selected.current?.scrollIntoView({ block: 'nearest' }); }, [s.selectedSectorId]);

  const viewFrom = (sec: Sector) => {
    const p = representativePosition(model, sec);
    if (!p) return;
    s.selectSector(sec.id, sec.levelId);
    s.selectPosition(p.id);
    if (!s.view2dOnly) s.setMode('seat');
  };
  const pickLevel = (id: string) => {
    useApp.setState({ selectedLevelId: id });
    document.getElementById(`nivel-${id}`)?.scrollIntoView({ block: 'start', behavior: s.settings.reducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <div>
      <h2>{t('De onde você quer ver o jogo?')}</h2>
      <p className="lead">{t('Toque num nível do corte, num setor da lista ou direto na arquibancada.')}</p>
      {pack.kind === 'synthetic' && <div className="notice">{t('Estádio SINTÉTICO, só para teste. Não representa um lugar real.')}</div>}

      <BowlSection model={model} active={s.selectedLevelId} hidden={s.hiddenLevels} onPick={pickLevel} />

      <label className="field inline">
        {t('Colorir posições por')}
        <select value={s.heat} onChange={(e) => s.setHeat(e.target.value as HeatMetric)}>
          {(Object.keys(HEAT_LABEL) as HeatMetric[]).map((k) => <option key={k} value={k}>{t(HEAT_LABEL[k])}</option>)}
        </select>
      </label>
      {s.heat !== 'none' && (
        <div className="heat">
          <div className="legend">
            <span>{s.heat === 'shade' ? t('sol') : t('menor')}</span>
            <span className="ramp" style={{ background: `linear-gradient(90deg, ${HEAT_STOPS_CSS.join(',')})` }} />
            <span>{s.heat === 'shade' ? t('sombra') : t('melhor')}</span>
          </div>
          <p className="hint">
            {s.heat === 'visibility' && s.heatRange && <>{t('De {a} a {b} do gramado visível, sentado e sem torcida.', { a: fmtPct(s.heatRange.lo), b: fmtPct(s.heatRange.hi) })} </>}
            {s.heat === 'distance' && s.heatRange && <>{t('Dos olhos ao ponto mais próximo do gramado: {a} a {b} m. Amarelo é mais perto.', { a: num(s.heatRange.lo), b: num(s.heatRange.hi) })} </>}
            {s.heat === 'height' && s.heatRange && <>{t('Altura dos olhos sobre o gramado: {a} a {b} m.', { a: num(s.heatRange.lo), b: num(s.heatRange.hi) })} </>}
            {s.heat === 'shade' && <>{t('Sombra da estrutura modelada em {w}, sem contar nuvens.', { w: fmtWhen(s.scenario.when) })} </>}
            {t('Cinza é sem dado. Os valores vêm da geometria estimada.')}
          </p>
        </div>
      )}

      {model.levels.slice().reverse().map((l) => (
        <section key={l.id} className="level" id={`nivel-${l.id}`}>
          <div className="level-head">
            <div>
              <h3>{t(l.name)}</h3>
              {l.documentedCapacity && <p className="hint">{t('{n} lugares no alvará de 2023', { n: num(l.documentedCapacity.value) })}</p>}
            </div>
            <button className="btn small ghost" aria-pressed={s.hiddenLevels.includes(l.id)} aria-label={t('Ocultar {l} no 3D', { l: t(l.name) })} onClick={() => s.toggleLevel(l.id)}>
              {s.hiddenLevels.includes(l.id) ? t('Mostrar') : t('Ocultar')}
            </button>
          </div>
          <ul className="list">
            {model.sectors.filter((x) => x.levelId === l.id).map((x) => {
              const on = s.selectedSectorId === x.id;
              return (
                <li key={x.id} ref={on ? selected : undefined} className={on ? 'open' : undefined}>
                  <button className="sector-btn" aria-pressed={on} onClick={() => s.selectSector(x.id, x.levelId)} onMouseEnter={() => s.setHoverSector(x.id)} onMouseLeave={() => s.setHoverSector(null)}>
                    <span className="name">{x.name}{x.sponsorAlias && <small>{t('também “{n}”', { n: x.sponsorAlias })}</small>}</span>
                    <span className="gate">{x.angularRangeDeg ? x.gateIds.map((g) => pack.gates.find((gg) => gg.id === g)?.label ?? g).join(', ') : t('sem localização')}</span>
                  </button>
                  {on && <SectorDetail sector={x} onView={() => viewFrom(x)} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="hint">{t('Os limites entre setores são estimados: não há planta pública com eles.')}</p>
    </div>
  );
}

function SectorDetail({ sector, onView }: { sector: Sector; onView: () => void }) {
  const { venue: { model, pack } } = useVenue();
  const s = useApp();
  return (
    <div className="sector-detail" aria-live="polite">
      <p>{t(PLACEMENT[sector.placement])}, {t(OCCUPANCY[sector.occupancy])}.</p>
      {sector.angularRangeDeg ? (
        <>
          <div className="row">
            <button className="btn primary" onClick={onView}>{t('Ver deste setor')}</button>
            <button className="btn" onClick={() => { const p = representativePosition(model, sector); if (p) { s.setCompare(s.compareIds[0] ? 1 : 0, p.id); s.setTab('comparar'); } }}>{t('Comparar')}</button>
          </div>
          <div className="row" role="group" aria-label={t('Fileiras de referência: frente, meio e fundo')}>
            {pickRefs(model, sector).map((p) => (
              <button key={p.id} className="btn small" onClick={() => { s.selectPosition(p.id); if (!s.view2dOnly) s.setMode('seat'); }}>
                {t('Fileira {n}', { n: p.row })}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="notice info">{t('O setor aparece nas fontes, mas não há localização pública suficiente para desenhá-lo. Não inventamos a posição.')}</div>
      )}
      {sector.notes && <div className="notice"><Data>{sector.notes}</Data></div>}
      <details>
        <summary>{t('De onde vem esta informação')} <ConfidenceChip c={sector.geometryEvidence.confidence} /></summary>
        <EvidenceLine e={sector.geometryEvidence} sources={pack.sources} />
        <EvidenceLine e={sector.namingEvidence} sources={pack.sources} />
      </details>
    </div>
  );
}

function pickRefs(model: Parameters<typeof sectorReferencePositions>[0], sector: Sector) {
  const all = sectorReferencePositions(model, sector);
  const rows = [...new Set(all.map((p) => p.row))];
  return rows.map((r) => {
    const inRow = all.filter((p) => p.row === r);
    return inRow[Math.floor(inRow.length / 2)]!;
  });
}
