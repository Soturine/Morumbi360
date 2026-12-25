import { useMemo } from 'react';
import { solarPosition, zonedToUtc } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import { t } from '../i18n/index.ts';
import { fmtDeg, fmtWhen } from './common.tsx';

const FROM = 6 * 60, TO = 23 * 60;

/** Hora do dia sobre a cena: a faixa mostra dia, fim de tarde e noite pela posição calculada do sol. */
export function TimeBar() {
  const { venue } = useVenue();
  const when = useApp((s) => s.scenario.when);
  const setScenario = useApp((s) => s.setScenario);
  const date = when.slice(0, 11);
  const { lat, lon, timezone } = venue.pack.geo;
  const elevation = (min: number) => {
    const [y, m, d] = date.slice(0, 10).split('-').map(Number) as [number, number, number];
    return solarPosition(zonedToUtc(y, m, d, Math.floor(min / 60), min % 60, timezone), lat, lon).elevationDeg;
  };
  const gradient = useMemo(() => {
    const stops: string[] = [];
    for (let min = FROM; min <= TO; min += 30) {
      const el = elevation(min);
      stops.push(`${el > 12 ? 'var(--t-day)' : el > -2 ? 'var(--t-dusk)' : 'var(--t-night)'} ${(((min - FROM) / (TO - FROM)) * 100).toFixed(1)}%`);
    }
    return `linear-gradient(90deg, ${stops.join(',')})`;
  }, [date, lat, lon, timezone]);
  const min = +when.slice(11, 13) * 60 + +when.slice(14, 16);
  const el = elevation(min);
  const set = (m: number) => setScenario({ when: `${date}${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` });
  return (
    <div className="timebar plate">
      <div className="timebar-label"><strong>{fmtWhen(when)}</strong> <span>{el > 0 ? t('sol a {n}', { n: fmtDeg(el) }) : t('sol abaixo do horizonte')}</span></div>
      <input type="range" min={FROM} max={TO} step={15} value={Math.min(TO, Math.max(FROM, min))} style={{ backgroundImage: gradient }}
        aria-label={t('Hora do dia no estádio')} aria-valuetext={when.slice(11)} onChange={(e) => set(+e.target.value)} />
    </div>
  );
}
