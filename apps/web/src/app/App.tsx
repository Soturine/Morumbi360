import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeShare, resolvePosition } from '@m360/stadium-core';
import { loadVenue, loadVenueFromFile, venueIdFromLocation, type LoadedVenue, VenueLoadError } from '../data/venues.ts';
import { AnalysisClient } from '../workers/client.ts';
import { useApp, type PanelTab } from '../state/store.ts';
import { VenueContext } from './context.tsx';
import { Logo } from '../components/common.tsx';
import { Viewer3D } from '../engine/Viewer3D.tsx';
import { detectWebGL, type StadiumRenderer } from '../engine/StadiumRenderer.ts';
import { PlanView } from '../map2d/PlanView.tsx';
import { ExplorePanel } from '../panels/ExplorePanel.tsx';
import { PositionPanel } from '../panels/PositionPanel.tsx';
import { ComparePanel } from '../panels/ComparePanel.tsx';
import { RecommendPanel } from '../panels/RecommendPanel.tsx';
import { PlanPanel } from '../panels/PlanPanel.tsx';
import { SourcesPanel } from '../panels/SourcesPanel.tsx';
import { SettingsPanel } from '../panels/SettingsPanel.tsx';
import { TabIcon } from '../components/icons.tsx';
import { t } from '../i18n/index.ts';
import { coreText } from '../i18n/core.ts';

/** Câmeras prontas: ângulo, inclinação e distância da órbita. */
const CAMERAS: { label: string; pose: [number, number, number] }[] = [
  { label: 'Visão geral', pose: [0.6, 0.95, 360] },
  { label: 'Aérea', pose: [0, 0.06, 330] },
  { label: 'Lado Leste', pose: [Math.PI / 2, 1.2, 200] },
  { label: 'Lado Norte', pose: [0, 1.2, 230] },
  { label: 'Fachada', pose: [0.9, 1.42, 230] },
];

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'explorar', label: 'Explorar' },
  { id: 'lugar', label: 'Lugar' },
  { id: 'comparar', label: 'Comparar' },
  { id: 'recomendar', label: 'Recomendar' },
  { id: 'planejar', label: 'Planejar' },
  { id: 'fontes', label: 'Fontes' },
  { id: 'ajustes', label: 'Ajustes' },
];

export function App() {
  const [venue, setVenue] = useState<LoadedVenue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rendererRef = useRef<StadiumRenderer | null>(null);
  const [clients, setClients] = useState<{ analysis: AnalysisClient | null; batch: AnalysisClient | null }>({ analysis: null, batch: null });
  const s = useApp();

  const activate = useCallback((v: LoadedVenue) => {
    setVenue(v);
    useApp.setState({ venueId: v.pack.id });
    try {
      setClients({ analysis: new AnalysisClient(v.pack), batch: new AnalysisClient(v.pack) });
    } catch {
      setClients({ analysis: null, batch: null });
    }
  }, []);

  useEffect(() => {
    useApp.getState().setWebgl(detectWebGL());
    const id = venueIdFromLocation(location.search);
    loadVenue(id)
      .then((v) => { activate(v); applyHash(v); })
      .catch((e) => setError(e instanceof VenueLoadError ? e.message : t('Falha inesperada ao carregar o estádio.')));
  }, [activate]);

  /** Seleção, comparação e heatmap pertencem ao estádio anterior: voltam ao início na troca. */
  const resetSelection = (tab: PanelTab = 'explorar') => {
    if (location.hash) history.replaceState(null, '', `${location.pathname}${location.search}`);
    useApp.setState({
      selectedSectorId: null, selectedLevelId: null, positionId: null, compareIds: [null, null], hoverSectorId: null,
      hiddenLevels: [], heat: 'none', heatRange: null, mode: 'orbit', tab,
    });
  };
  const importPack = useCallback(async (file: File, opts: { stayInSettings?: boolean } = {}): Promise<string | null> => {
    try {
      const v = await loadVenueFromFile(file);
      resetSelection(opts.stayInSettings ? 'ajustes' : 'explorar');
      activate(v);
      useApp.getState().notify(t('Pack “{n}” carregado deste arquivo. Não foi verificado pelo projeto.', { n: v.pack.name }));
      return null;
    } catch (e) {
      return e instanceof VenueLoadError ? e.message : t('Falha inesperada ao ler o arquivo.');
    }
  }, [activate]);
  const restoreBundled = useCallback(() => {
    loadVenue(venueIdFromLocation(location.search))
      .then((v) => { resetSelection(); activate(v); useApp.getState().notify(t('De volta aos dados do projeto.')); })
      .catch(() => useApp.getState().notify(t('Falha ao recarregar os dados do projeto.')));
  }, [activate]);

  useEffect(() => () => { clients.analysis?.dispose(); clients.batch?.dispose(); }, [clients]);

  useEffect(() => {
    const onHash = () => venue && applyHash(venue);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [venue]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape' && useApp.getState().mode === 'seat') useApp.getState().setMode('orbit');
      if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) {
        useApp.getState().setMode('orbit');
        rendererRef.current?.controls.resetOrbit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!s.toast) return;
    // conta só o tempo em que a tela está respondendo: com o 3D ainda carregando, um relógio comum apagaria o aviso sem ninguém ver
    let left = 3200, last = performance.now(), raf = 0;
    const tick = () => {
      const now = performance.now();
      left -= Math.min(100, now - last);
      last = now;
      if (left <= 0) useApp.getState().notify(null); else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.toast]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('hc', s.settings.highContrast);
    root.dataset.theme = s.settings.theme ?? 'auto';
  }, [s.settings.highContrast, s.settings.theme]);

  const ctx = useMemo(() => (venue ? { venue, analysis: clients.analysis, batch: clients.batch, rendererRef, importPack, restoreBundled } : null), [venue, clients, importPack, restoreBundled]);

  if (error) {
    return (
      <div className="loading" role="alert">
        <div>
          <p>{error}</p>
          <button className="btn" onClick={() => location.reload()}>{t('Tentar de novo')}</button>
        </div>
      </div>
    );
  }
  if (!venue || !ctx) {
    return (
      <div className="loading" role="status">
        <div><div className="spinner" />{t('Carregando o estádio…')}</div>
      </div>
    );
  }

  const show3d = s.webglAvailable && !s.view2dOnly;
  return (
    <VenueContext.Provider value={ctx}>
      {/* o # do endereço é dos links compartilhados: o atalho só move o foco */}
      <a href="#painel" className="skip" onClick={(e) => { e.preventDefault(); s.setSheetOpen(true); document.getElementById('painel')?.focus(); }}>{t('Pular para o painel')}</a>
      <div className={`app${s.sheetOpen ? '' : ' sheet-closed'}`}>
        <header className="brand">
          <Logo />
          <div>
            <strong>Morumbi360</strong>
            <small>{venue.pack.kind === 'synthetic' ? t('Venue sintético de teste') : venue.pack.officialName ?? venue.pack.name}</small>
          </div>
        </header>
        <nav className="tabs" role="tablist" aria-label={t('Seções')}>
          {TABS.map((x) => (
            <button key={x.id} role="tab" id={`tab-${x.id}`} aria-selected={s.tab === x.id} aria-controls="tabpanel" onClick={() => s.setTab(x.id)}>
              <TabIcon id={x.id} /><span>{t(x.label)}</span>
            </button>
          ))}
        </nav>
        <aside id="painel" tabIndex={-1} className="sidebar" aria-label={t('Painel')}>
          <button className="sheet-handle" aria-label={s.sheetOpen ? t('Recolher painel') : t('Expandir painel')} aria-expanded={s.sheetOpen} onClick={() => s.setSheetOpen(!s.sheetOpen)}><span /></button>
          <div className="panel" role="tabpanel" id="tabpanel" aria-labelledby={`tab-${s.tab}`} tabIndex={0}>
            {s.tab === 'explorar' && <ExplorePanel />}
            {s.tab === 'lugar' && <PositionPanel />}
            {s.tab === 'comparar' && <ComparePanel />}
            {s.tab === 'recomendar' && <RecommendPanel />}
            {s.tab === 'planejar' && <PlanPanel />}
            {s.tab === 'fontes' && <SourcesPanel />}
            {s.tab === 'ajustes' && <SettingsPanel />}
          </div>
          {venue.origin === 'imported'
            ? <p className="origin imported" title={t('Arquivo {f}: lido só neste navegador, não verificado pelo projeto.', { f: venue.fileName ?? '' })}>{t('Pack importado, não verificado')}</p>
            : <p className="origin" title={venue.pack.disclaimer}>{t('Projeto independente, não oficial')}</p>}
        </aside>
        <main className="stage" aria-label={show3d ? t('Visualização do estádio') : t('Planta do estádio')}>
          {show3d ? (
            <>
              <Viewer3D />
              <div className="topbar">
                {s.mode === 'orbit' && (
                  <div className="plate cameras" role="group" aria-label={t('Câmeras')}>
                    {CAMERAS.map((c) => <button key={c.label} onClick={() => rendererRef.current?.controls.setOrbitPreset(...c.pose)}>{t(c.label)}</button>)}
                  </div>
                )}
                <button className="plate planbtn" onClick={() => s.setView2dOnly(true)}>{t('Planta 2D')}</button>
              </div>
              <div className="plate minimap" role="group" aria-label={t('Planta sincronizada')}>
                <PlanView compact />
              </div>
            </>
          ) : (
            <div className="plan2d-full">
              <div className="row">
                {!s.webglAvailable && <div className="notice" role="status">{t('WebGL indisponível neste dispositivo, então você está na planta 2D. Escolher, comparar e planejar funcionam igual.')}</div>}
                {s.webglAvailable && <button className="btn small" onClick={() => s.setView2dOnly(false)}>{t('Voltar ao 3D')}</button>}
              </div>
              <PlanView />
            </div>
          )}
        </main>
      </div>
      {s.toast && <div className="toast plate" role="status">{s.toast}</div>}
    </VenueContext.Provider>
  );
}

function applyHash(v: LoadedVenue) {
  if (!location.hash || location.hash.length < 3) return;
  const r = decodeShare(location.hash, { venue: v.pack.id, pack: v.pack.packVersion, layouts: v.pack.layouts.map((l) => l.id) });
  const st = useApp.getState();
  if (!r.ok) { st.notify(coreText(r.error)); return; }
  const { state } = r;
  if (state.posture) st.setPosture(state.posture);
  if (state.fov) st.setFov(state.fov);
  if (state.when) st.setScenario({ when: state.when });
  const pos = state.pos ? resolvePosition(v.model, state.pos) : null;
  if (state.pos && !pos) st.notify(t('A posição do link não existe nesta versão dos dados.'));
  if (pos) {
    st.selectSector(pos.sectorId, pos.levelId);
    st.selectPosition(pos.id);
  }
  if (state.cmp) {
    if (resolvePosition(v.model, state.cmp)) {
      st.setCompare(0, state.pos ?? null);
      st.setCompare(1, state.cmp);
      st.setTab('comparar');
    }
  }
  if (r.warnings.length) st.notify(r.warnings.map(coreText).join(' '));
}
