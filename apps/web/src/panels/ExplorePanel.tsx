import { representativePosition, sectorReferencePositions, type Sector } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp, type HeatMetric } from '../state/store.ts';
import { ConfidenceChip, EvidenceLine } from '../components/common.tsx';
import { HEAT_STOPS_CSS } from '../engine/build/seats.ts';

const HEAT_LABEL: Record<HeatMetric, string> = {
  none: 'Nenhum',
  visibility: 'Campo visível',
  distance: 'Proximidade do gramado',
  height: 'Altura dos olhos',
  shade: 'Sombra no horário',
};

export function ExplorePanel() {
  const { venue } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const sector = s.selectedSectorId ? model.sectorById(s.selectedSectorId) : undefined;

  const viewFrom = (sec: Sector) => {
    const p = representativePosition(model, sec);
    if (!p) return;
    s.selectSector(sec.id, sec.levelId);
    s.selectPosition(p.id);
    if (!s.view2dOnly) s.setMode('seat');
  };

  return (
    <div>
      <h2>Explorar o estádio</h2>
      <p className="lead">Escolha um nível e um setor no 3D, na planta ou nesta lista. Toque em uma arquibancada para ver de lá.</p>
      {pack.kind === 'synthetic' && <div className="notice">Venue SINTÉTICO de teste — não representa um estádio real.</div>}

      <h3>Níveis</h3>
      <div className="row" role="group" aria-label="Mostrar ou ocultar níveis no 3D">
        {model.levels.map((l) => (
          <button key={l.id} className="btn small" aria-pressed={!s.hiddenLevels.includes(l.id)} onClick={() => s.toggleLevel(l.id)}>
            {s.hiddenLevels.includes(l.id) ? 'Mostrar' : 'Ocultar'} {l.name.toLowerCase()}
          </button>
        ))}
      </div>

      <h3>Mapa de calor</h3>
      <label className="field">
        Colorir posições por
        <select value={s.heat} onChange={(e) => s.setHeat(e.target.value as HeatMetric)}>
          {(Object.keys(HEAT_LABEL) as HeatMetric[]).map((k) => <option key={k} value={k}>{HEAT_LABEL[k]}</option>)}
        </select>
      </label>
      {s.heat !== 'none' && (
        <div className="card">
          <div className="legend">
            <span>{s.heat === 'shade' ? 'sol' : 'menor'}</span>
            <span className="ramp" style={{ background: `linear-gradient(90deg, ${HEAT_STOPS_CSS.join(',')})` }} />
            <span>{s.heat === 'shade' ? 'sombra' : 'melhor'}</span>
          </div>
          <p className="lead" style={{ fontSize: 12, margin: '6px 0 0' }}>
            {s.heat === 'visibility' && s.heatRange && <>Faixa: {(s.heatRange.lo * 100).toFixed(1)}%–{(s.heatRange.hi * 100).toFixed(1)}% do gramado visível (sentado, sem torcida). </>}
            {s.heat === 'distance' && s.heatRange && <>Distância dos olhos ao ponto mais próximo do gramado: {s.heatRange.lo.toFixed(0)}–{s.heatRange.hi.toFixed(0)} m (amarelo = mais perto). </>}
            {s.heat === 'height' && s.heatRange && <>Altura dos olhos sobre o gramado: {s.heatRange.lo.toFixed(0)}–{s.heatRange.hi.toFixed(0)} m. </>}
            {s.heat === 'shade' && <>Sombra geométrica da estrutura modelada em {s.scenario.when.replace('T', ' ')} (sem nuvens; sem cobertura não documentada). </>}
            Cinza = sem dado. Valores derivados da geometria <strong>estimada</strong>.
          </p>
        </div>
      )}

      <h3>Setores</h3>
      {model.levels.slice().reverse().map((l) => (
        <div key={l.id} style={{ marginBottom: 10 }}>
          <div className="spread" style={{ margin: '4px 0' }}>
            <strong style={{ fontSize: 14 }}>{l.name}</strong>
            {l.documentedCapacity && <span className="sub" style={{ fontSize: 12, color: 'var(--muted)' }}>{l.documentedCapacity.value.toLocaleString('pt-BR')} lugares (alvará 2023)</span>}
          </div>
          <ul className="list">
            {model.sectors.filter((x) => x.levelId === l.id).map((x) => (
              <li key={x.id}>
                <button className="sector-btn" aria-pressed={s.selectedSectorId === x.id} onClick={() => s.selectSector(x.id, x.levelId)} onMouseEnter={() => s.setHoverSector(x.id)} onMouseLeave={() => s.setHoverSector(null)}>
                  <span>
                    {x.name}
                    <span className="sub"> {x.sponsorAlias ? `· ${x.sponsorAlias}` : ''}{x.gateIds.length ? ` · ${x.gateIds.map((g) => pack.gates.find((gg) => gg.id === g)?.label ?? g).join(', ')}` : ''}</span>
                  </span>
                  <ConfidenceChip c={x.geometryEvidence.confidence} title={x.angularRangeDeg ? 'Localização estimada' : 'Sem localização pública'} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {sector && (
        <div className="card" aria-live="polite">
          <div className="spread"><h2 style={{ fontSize: 16 }}>{sector.name}</h2><ConfidenceChip c={sector.geometryEvidence.confidence} /></div>
          <p className="lead" style={{ margin: '4px 0' }}>
            {model.levelById(sector.levelId)?.name} · {{ lateral: 'lateral do campo', 'behind-goal': 'atrás do gol', corner: 'canto', unknown: 'posição não documentada' }[sector.placement]}
            {' · '}ocupação: {{ numbered: 'numerada', 'general-admission': 'livre', unknown: 'não documentada (confira no ingresso)' }[sector.occupancy]}
          </p>
          {sector.notes && <div className="notice">{sector.notes}</div>}
          <EvidenceLine e={sector.geometryEvidence} sources={pack.sources} />
          <EvidenceLine e={sector.namingEvidence} sources={pack.sources} />
          {sector.angularRangeDeg ? (
            <>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn primary" onClick={() => viewFrom(sector)}>Ver deste setor</button>
                <button className="btn" onClick={() => { const p = representativePosition(model, sector); if (p) { s.setCompare(s.compareIds[0] ? 1 : 0, p.id); s.setTab('comparar'); } }}>Comparar</button>
              </div>
              <h3>Pontos de referência (frente, meio e fundo)</h3>
              <div className="row">
                {pickRefs(model, sector).map((p) => (
                  <button key={p.id} className="btn small" onClick={() => { s.selectPosition(p.id); if (!s.view2dOnly) s.setMode('seat'); }}>
                    Fileira {p.row}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="notice info">Este setor existe nas fontes, mas não há localização pública suficiente para desenhá-lo. Não inventamos sua posição.</div>
          )}
        </div>
      )}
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
