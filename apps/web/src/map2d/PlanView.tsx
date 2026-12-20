import { useMemo, useState, type KeyboardEvent } from 'react';
import {
  type Vec2, evalCurve, levelPlanPolygon, resolvePosition, sectorPlanPolygon,
} from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';

const path = (pts: readonly Vec2[]) => 'M' + pts.map(([x, z]) => `${x.toFixed(2)},${(-z).toFixed(2)}`).join('L') + 'Z';
const line = (pts: readonly Vec2[]) => 'M' + pts.map(([x, z]) => `${x.toFixed(2)},${(-z).toFixed(2)}`).join('L');

/**
 * Planta 2D sincronizada. Usa o frame do campo ([x, z], +Z para cima = "norte" do layout).
 * Mesmos IDs de setor/posição do 3D; navegável por teclado; funciona sem WebGL.
 */
export function PlanView({ compact = false, onActivateSector }: { compact?: boolean; onActivateSector?: (id: string) => void }) {
  const { venue } = useVenue();
  const { model, pack } = venue;
  const selected = useApp((s) => s.selectedSectorId);
  const hover = useApp((s) => s.hoverSectorId);
  const positionId = useApp((s) => s.positionId);
  const selectSector = useApp((s) => s.selectSector);
  const setHover = useApp((s) => s.setHoverSector);
  const selLevel = useApp((s) => s.selectedLevelId);
  const levels = model.levels;
  const [levelId, setLevelId] = useState<string>(selLevel ?? levels[levels.length - 1]!.id);
  // o nível local pode ser de outro estádio (troca de venue pack em tempo de execução): só vale se existir aqui
  const has = (id: string | null | undefined): id is string => !!id && levels.some((l) => l.id === id);
  const activeLevel = has(selLevel) ? selLevel : has(levelId) ? levelId : levels[levels.length - 1]!.id;

  const geom = useMemo(() => {
    const ring = (c: { coeffs: readonly (readonly [number, number])[] }) => Array.from({ length: 180 }, (_, i) => evalCurve(c, i / 180));
    return {
      outer: ring(pack.bowl.outer),
      inner: ring(pack.bowl.inner),
      trackO: pack.bowl.track ? ring(pack.bowl.track.outer) : null,
      trackI: pack.bowl.track ? ring(pack.bowl.track.inner) : null,
      levels: Object.fromEntries(levels.map((l) => [l.id, levelPlanPolygon(model, l.id, 120)])),
      sectors: model.sectors.map((s) => ({ s, poly: sectorPlanPolygon(model, s, 32) })),
    };
  }, [model, pack, levels]);

  const pos = positionId ? resolvePosition(model, positionId) : null;
  // na planta grande, o enquadramento inclui portões e trechos de rua fora da envoltória
  const extra: Vec2[] = compact ? [] : pack.gates.flatMap((g) => (g.positionXZ ? [g.positionXZ as Vec2] : ((g.frontageXZ ?? []) as Vec2[])));
  const xs = [...geom.outer, ...extra].map((p) => p[0]);
  const zs = [...geom.outer, ...extra].map((p) => p[1]);
  const pad = compact ? 8 : 14;
  const vb = `${Math.min(...xs) - pad} ${-Math.max(...zs) - pad} ${Math.max(...xs) - Math.min(...xs) + 2 * pad} ${Math.max(...zs) - Math.min(...zs) + 2 * pad}`;
  const hw = pack.field.widthM / 2, hl = pack.field.lengthM / 2;
  // portões sem posição, agrupados pelo mesmo trecho de rua
  const frontages = useMemo(() => {
    const m = new Map<string, { key: string; line: [number, number][]; labels: string[]; street: string; at: [number, number] }>();
    for (const g of pack.gates) {
      if (g.positionXZ || !g.frontageXZ) continue;
      const key = JSON.stringify(g.frontageXZ);
      const f = m.get(key) ?? { key, line: g.frontageXZ as [number, number][], labels: [], street: g.street ?? '', at: g.frontageXZ[Math.floor(g.frontageXZ.length / 2)] as [number, number] };
      f.labels.push(g.label);
      m.set(key, f);
    }
    return [...m.values()];
  }, [pack]);

  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectSector(id, model.sectorById(id)?.levelId ?? null);
      onActivateSector?.(id);
    }
  };

  return (
    <div className="plan" style={{ height: '100%', minHeight: 0, display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', gap: 6 }}>
      <div className="row" role="group" aria-label="Nível exibido na planta">
        {levels.map((l) => (
          <button key={l.id} className="btn small" aria-pressed={activeLevel === l.id} onClick={() => { setLevelId(l.id); useApp.setState({ selectedLevelId: l.id }); }}>
            {compact ? l.name.split(' ')[1] ?? l.name : l.name}
          </button>
        ))}
      </div>
      <svg viewBox={vb} role="group" aria-label={`Planta do ${pack.name}. Norte do layout para cima.`} preserveAspectRatio="xMidYMid meet">
        <path d={path(geom.outer)} fill="#24272e" stroke="#4b505b" strokeWidth={1} />
        <path d={path(geom.inner)} fill="#1b1d22" stroke="#3a3f49" strokeWidth={0.6} />
        {levels.filter((l) => l.id !== activeLevel).map((l) => (
          <path key={l.id} d={path(geom.levels[l.id]!)} fill="none" stroke="#3a3f49" strokeDasharray="2 2" strokeWidth={0.5} />
        ))}
        <path d={path(geom.levels[activeLevel]!)} fill="#3a1a1d" stroke="#5c2a2f" strokeWidth={0.6} />
        {geom.trackO && geom.trackI && (
          <path d={path(geom.trackO) + path(geom.trackI)} fill="#6e3027" fillRule="evenodd" opacity={0.85} />
        )}
        <rect x={-hw} y={-hl} width={hw * 2} height={hl * 2} fill="#2f7d32" stroke="#fff" strokeWidth={0.5} />
        <line x1={-hw} y1={0} x2={hw} y2={0} stroke="#fff" strokeWidth={0.4} />
        <circle cx={0} cy={0} r={9.15} fill="none" stroke="#fff" strokeWidth={0.4} />
        {geom.sectors.filter(({ s, poly }) => poly && s.levelId === activeLevel).map(({ s, poly }) => {
          const isSel = selected === s.id;
          const isHover = hover === s.id;
          return (
            <path
              key={s.id}
              className="sector"
              d={path(poly!)}
              fill={isSel ? '#ffd23f' : isHover ? '#ff7a59' : '#b3131f'}
              fillOpacity={isSel ? 0.85 : 0.6}
              stroke="#0d0e11"
              strokeWidth={0.8}
              tabIndex={0}
              role="button"
              aria-pressed={isSel}
              aria-label={`${s.name}${s.sponsorAlias ? ` (${s.sponsorAlias})` : ''}. Geometria ${s.geometryEvidence.confidence === 'ESTIMATED' ? 'estimada' : s.geometryEvidence.confidence.toLowerCase()}.`}
              onClick={() => { selectSector(s.id, s.levelId); onActivateSector?.(s.id); }}
              onKeyDown={(e) => onKey(e, s.id)}
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(s.id)}
              onBlur={() => setHover(null)}
            >
              <title>{s.name}</title>
            </path>
          );
        })}
        {!compact && frontages.map((f) => (
          <g key={f.key} className="gate-frontage">
            <path d={line(f.line)} fill="none" stroke="#5aa9e6" strokeWidth={1.2} strokeDasharray="3 2" opacity={0.8}>
              <title>{`${f.labels.join(', ')}: ${f.street}. Posição exata desconhecida; o portão fica em algum ponto deste trecho.`}</title>
            </path>
            <text x={f.at[0]} y={-f.at[1] - 4} fontSize={6.5} textAnchor="middle" fill="#9fd0f5">{f.labels.map((l) => l.replace('Portão ', 'P')).join(' · ')} (trecho)</text>
          </g>
        ))}
        {!compact && pack.gates.filter((g) => g.positionXZ).map((g) => (
          <g key={g.id} transform={`translate(${g.positionXZ![0]},${-g.positionXZ![1]})`}>
            <circle r={3} fill="#5aa9e6" stroke="#fff" strokeWidth={0.6} />
            <text y={-5} fontSize={7} textAnchor="middle" fill="#e6edf5">{g.label.replace('Portão ', 'P')}</text>
          </g>
        ))}
        {pos && (
          <g transform={`translate(${pos.floor[0]},${-pos.floor[2]})`} aria-hidden="true">
            <circle r={compact ? 5 : 3.5} fill="#ffd23f" stroke="#000" strokeWidth={1} />
          </g>
        )}
        <g transform={`translate(${Math.min(...xs) + 4},${-Math.max(...zs) + 6})`} aria-hidden="true">
          <text fontSize={compact ? 12 : 9} fill="#a3a9b3">▲ N (layout)</text>
        </g>
      </svg>
    </div>
  );
}
