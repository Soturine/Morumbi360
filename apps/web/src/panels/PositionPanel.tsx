import { useEffect, useState } from 'react';
import { IMPORTED_SHARE_MSG } from '../data/venues.ts';
import { encodeShare, resolvePosition } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { useApp } from '../state/store.ts';
import type { PositionMetrics } from '../workers/protocol.ts';
import { ConfidenceChip, confidenceLabel, fmtCm, fmtDeg, fmtM, fmtPct, Metric } from '../components/common.tsx';
import { BowlSection } from '../components/BowlSection.tsx';
import { VisibilityBars } from '../components/VisibilityBars.tsx';
import { num, t, tx } from '../i18n/index.ts';
import { coreText } from '../i18n/core.ts';

export function usePositionMetrics(positionId: string | null, posture: 'seated' | 'standing', when: string, fov?: number, slot?: string) {
  const { analysis } = useVenue();
  const [m, setM] = useState<PositionMetrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!positionId || !analysis) { setM(null); return; }
    let live = true;
    setErr(null);
    analysis.position({ positionId, posture, whenLocal: when, ...(fov ? { pose: { yaw: 0, pitch: 0, vFovDeg: fov } } : {}) }, slot)
      .then((r) => live && setM(r))
      .catch((e: Error) => live && e.message !== 'cancelado' && setErr(e.message));
    return () => { live = false; };
  }, [positionId, posture, when, analysis, fov, slot]);
  return { metrics: m, error: err };
}

const STATE_LABEL = { sun: 'sol', shade: 'sombra', night: 'noite' } as const;

/** Sol e sombra ao longo do jogo (de 15 em 15 min), com texto para leitor de tela. */
export function ShadeTimeline({ when, items }: { when: string; items: NonNullable<PositionMetrics['shadeTimeline']> }) {
  const base = new Date(`${when}:00Z`); // só para somar minutos ao horário local exibido
  const hhmm = (m: number) => new Date(base.getTime() + m * 60000).toISOString().slice(11, 16);
  // trechos contínuos no mesmo estado: "16:30–17:15: sol"
  const spans: { from: number; to: number; state: keyof typeof STATE_LABEL }[] = [];
  for (const it of items) {
    const last = spans[spans.length - 1];
    if (last && last.state === it.state) last.to = it.minute;
    else spans.push({ from: it.minute, to: it.minute, state: it.state });
  }
  const runs = spans.map((r) => `${r.from === r.to ? hhmm(r.from) : `${hhmm(r.from)}–${hhmm(r.to)}`}: ${t(STATE_LABEL[r.state])}`);
  return (
    <figure className="shade-timeline" aria-label={t('Sol e sombra ao longo do jogo')}>
      <figcaption>{t('Sol e sombra ao longo do jogo, sem contar nuvens')}</figcaption>
      <div className="tl-row" aria-hidden="true">
        {items.map((it) => (
          <span key={it.minute} className={`tl-cell tl-${it.state}`} title={`${hhmm(it.minute)}: ${t(STATE_LABEL[it.state])}`}>
            <span className="tl-time">{it.minute % 30 === 0 ? hhmm(it.minute) : ''}</span>
          </span>
        ))}
      </div>
      <p className="sr-only">{runs.join('; ')}.</p>
      <div className="tl-legend" aria-hidden="true"><span className="tl-cell tl-sun" /> {t('sol')} <span className="tl-cell tl-shade" /> {t('sombra')} <span className="tl-cell tl-night" /> {t('noite')} <span className="tl-start">{t('Início do jogo às {h}', { h: hhmm(0) })}</span></div>
    </figure>
  );
}

export function PositionPanel() {
  const { venue } = useVenue();
  const { model, pack } = venue;
  const s = useApp();
  const pos = s.positionId ? resolvePosition(model, s.positionId) : null;
  const { metrics, error } = usePositionMetrics(pos?.id ?? null, s.posture, s.scenario.when);
  const histLabel = pos ? `${(pos.sectorId ? model.sectorById(pos.sectorId)?.name : undefined) ?? model.levelById(pos.levelId)?.name ?? pos.id}, ${t('fileira {n}', { n: pos.row })}` : null;
  const { recordHistory } = s;
  useEffect(() => {
    if (pos && histLabel) recordHistory({ positionId: pos.id, venueId: pack.id, label: histLabel });
  }, [pos?.id, pack.id, histLabel, recordHistory]);

  if (!pos) {
    return (
      <div>
        <h2>{t('Seu lugar')}</h2>
        <p className="lead">{t('Nenhum lugar escolhido ainda. Toque numa arquibancada no 3D ou escolha um setor em Explorar.')}</p>
        <button className="btn primary" onClick={() => s.setTab('explorar')}>{t('Escolher um setor')}</button>
      </div>
    );
  }
  const sector = pos.sectorId ? model.sectorById(pos.sectorId) : undefined;
  const level = model.levelById(pos.levelId)!;
  const profileEv = level.profile.evidence;
  const unc = profileEv.uncertaintyM ?? null;
  const pm = unc !== null ? ` ±${num(unc, 1)}` : '';
  const isFav = s.favorites.some((f) => f.positionId === pos.id && f.venueId === pack.id);
  const ticket = pack.officialLinks.find((l) => l.id === 'ingressos');

  const share = async () => {
    if (venue.origin === 'imported') { s.notify(t(IMPORTED_SHARE_MSG)); return; }
    const hash = encodeShare({ venue: pack.id, pack: pack.packVersion, layout: model.layout.id, pos: pos.id, posture: s.posture, fov: s.fovDeg, when: s.scenario.when });
    const url = `${location.origin}${location.pathname}${location.search}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      s.notify(t('Link copiado. Ele não contém dados pessoais.'));
    } catch {
      history.replaceState(null, '', `#${hash}`);
      s.notify(t('O link está na barra de endereço.'));
    }
  };

  const shadeText = metrics?.shade === 'sun' ? t('Sol direto') : metrics?.shade === 'shade' ? t('Sombra') : metrics?.shade === 'night' ? t('Noite') : '—';

  return (
    <div>
      <h2>{sector?.name ?? t('Região sem setor identificado')}</h2>
      <p className="lead">{tx('{l}, fileira {n}. É uma {v}, não um assento numerado.', { l: t(level.name), n: pos.row, v: <strong key="v">{t('posição virtual')}</strong> })}</p>
      <div className="row">
        {!s.view2dOnly && (s.mode === 'seat'
          ? <button className="btn" onClick={() => s.setMode('orbit')}>{t('Voltar à visão geral')}</button>
          : <button className="btn primary" onClick={() => s.setMode('seat')}>{t('Ver desta posição')}</button>)}
        <button className="btn" aria-pressed={isFav} onClick={() => s.toggleFavorite({ positionId: pos.id, venueId: pack.id, packVersion: pack.packVersion, label: histLabel! })}>
          {isFav ? t('★ Favorito') : t('☆ Favoritar')}
        </button>
        <button className="btn" onClick={() => { s.setCompare(s.compareIds[0] && s.compareIds[0] !== pos.id ? 1 : 0, pos.id); s.setTab('comparar'); }}>{t('Comparar')}</button>
        <button className="btn" onClick={share}>{t('Compartilhar')}</button>
      </div>

      <BowlSection model={model} eye={{ levelId: pos.levelId, row: pos.row, t: pos.t, posture: s.posture }} />
      <div className="segmented" role="group" aria-label={t('Postura')}>
        <button aria-pressed={s.posture === 'seated'} onClick={() => s.setPosture('seated')}>{t('Sentado (olhos a 1,20 m)')}</button>
        <button aria-pressed={s.posture === 'standing'} onClick={() => s.setPosture('standing')}>{t('Em pé (1,60 m)')}</button>
      </div>

      <h3>{t('Quanto do campo se vê')}</h3>
      {error && <div className="notice err">{t('Não foi possível calcular: {e}', { e: error })}</div>}
      {!metrics && !error && <p className="lead" role="status">{t('Calculando linhas de visão…')}</p>}
      {metrics && (
        <>
          <VisibilityBars m={metrics} />
          {metrics.visibility.obstructions.length > 0 && (
            <p className="hint">{t('O que tapa: {o}.', { o: metrics.visibility.obstructions.map((o) => `${coreText(o.label)} (${fmtPct(o.areaFraction)})`).join(', ') })}</p>
          )}

          <h3>{t('Distâncias')}</h3>
          <dl className="metrics">
            <Metric k={t('Centro do campo')} v={`${fmtM(metrics.distances.toCenterM)}${pm}`} />
            <Metric k={t('Ponto mais próximo do gramado')} v={`${fmtM(metrics.distances.toNearestFieldM)}${pm}`} />
            <Metric k={t('Gol mais próximo e mais distante')} v={t('{a} e {b}', { a: fmtM(metrics.distances.toNearGoalM), b: fmtM(metrics.distances.toFarGoalM) })} h={unc !== null ? t('cada uma ±{n} m', { n: num(unc, 1) }) : undefined} />
            <Metric k={t('Altura dos olhos')} v={`${fmtM(metrics.distances.eyeHeightM)}${pm}`} h={t('olhando {n} para baixo até o centro', { n: fmtDeg(metrics.distances.depressionToCenterDeg) })} />
            <Metric k={t('Folga sobre quem está à frente')} v={metrics.cValueM === null ? '—' : fmtCm(metrics.cValueM)} h={metrics.cValueM === null ? t('primeira fileira: quem limita é o parapeito') : t('C-value, medido nos olhos')} />
          </dl>

          <h3>{t('Sol às {h}', { h: s.scenario.when.slice(11) })}</h3>
          <dl className="metrics"><Metric k={shadeText} v={metrics.sunElevationDeg !== null && metrics.sunElevationDeg > 0 ? t('sol a {n}', { n: fmtDeg(metrics.sunElevationDeg) }) : ''} /></dl>
          {metrics.shadeTimeline && <ShadeTimeline when={s.scenario.when} items={metrics.shadeTimeline} />}

          <details>
            <summary>{t('Como calculamos e qual a margem')} <ConfidenceChip c={profileEv.confidence} title={profileEv.method} /></summary>
            <p className="hint">{unc !== null
              ? t('Incerteza: o perfil do {l} é {c} (±{n} m). Distâncias e altura herdam essa margem.', { l: t(level.name), c: confidenceLabel(profileEv.confidence).toLowerCase(), n: num(unc, 1) })
              : t('Incerteza: o perfil do {l} é {c}, sem margem numérica informada.', { l: t(level.name), c: confidenceLabel(profileEv.confidence).toLowerCase() })}{' '}
              {t('A faixa da visibilidade sai de refazer a conta com a arquibancada inteira mais baixa e mais alta nessa margem, mantendo os vãos entre os níveis. É um teste de sensibilidade, não um intervalo estatístico.')}</p>
            <p className="hint">{t('Raios saem dos olhos para {n} pontos do gramado e são testados contra arquibancadas, bancos de reservas, telões, mastros e postes. Tribunas e camarotes envidraçados e as treliças vazadas não contam. O C-value segue as diretrizes da FIFA.', { n: num(metrics.visibility.samples) })}</p>
            <p className="hint">{t('Método {v}, calculado em {ms} ms.', { v: metrics.visibility.methodologyVersion, ms: metrics.computeMs.toFixed(0) })}</p>
          </details>
        </>
      )}
      {ticket && (
        <div className="callout">
          <h3>{t('Gostou deste lugar?')}</h3>
          <p>{t('Preço, disponibilidade e regras de cada partida só existem no canal oficial. O Morumbi360 não vende ingressos nem garante lugares.')}</p>
          <a className="btn primary" href={ticket.url} target="_blank" rel="noopener noreferrer">{t('Abrir {s} ↗', { s: ticket.label })}</a>
        </div>
      )}
    </div>
  );
}
