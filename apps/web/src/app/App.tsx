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
      .catch((e) => setError(e instanceof VenueLoadError ? e.message : 'Falha inesperada ao carregar o estádio.'));
  }, [activate]);

  /** Seleção, comparação e heatmap pertencem ao estádio anterior: voltam ao início na troca. */
  const resetSelection = () => {
    if (location.hash) history.replaceState(null, '', `${location.pathname}${location.search}`);
    useApp.setState({
      selectedSectorId: null, selectedLevelId: null, positionId: null, compareIds: [null, null], hoverSectorId: null,
      hiddenLevels: [], heat: 'none', heatRange: null, mode: 'orbit', tab: 'explorar',
    });
  };
  const importPack = useCallback(async (file: File): Promise<string | null> => {
    try {
      const v = await loadVenueFromFile(file);
      resetSelection();
      activate(v);
      useApp.getState().notify(`Pack "${v.pack.name}" carregado deste arquivo. Não foi verificado pelo projeto.`);
      return null;
    } catch (e) {
      return e instanceof VenueLoadError ? e.message : 'Falha inesperada ao ler o arquivo.';
    }
  }, [activate]);
  const restoreBundled = useCallback(() => {
    loadVenue(venueIdFromLocation(location.search))
      .then((v) => { resetSelection(); activate(v); useApp.getState().notify('De volta aos dados do projeto.'); })
      .catch(() => useApp.getState().notify('Falha ao recarregar os dados do projeto.'));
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
    const t = setTimeout(() => useApp.getState().notify(null), 3200);
    return () => clearTimeout(t);
  }, [s.toast]);

  useEffect(() => { document.documentElement.classList.toggle('hc', s.settings.highContrast); }, [s.settings.highContrast]);

  const ctx = useMemo(() => (venue ? { venue, analysis: clients.analysis, batch: clients.batch, rendererRef, importPack, restoreBundled } : null), [venue, clients, importPack, restoreBundled]);

  if (error) {
    return (
      <div className="loading" role="alert">
        <div>
          <p>{error}</p>
          <button className="btn" onClick={() => location.reload()}>Tentar de novo</button>
        </div>
      </div>
    );
  }
  if (!venue || !ctx) {
    return (
      <div className="loading" role="status">
        <div><div className="spinner" />Carregando o estádio…</div>
      </div>
    );
  }

  const show3d = s.webglAvailable && !s.view2dOnly;
  return (
    <VenueContext.Provider value={ctx}>
      <a href="#painel" className="skip">Pular para o painel</a>
      <div className="app">
        <header className="header">
          <div className="brand">
            <Logo />
            <div>
              Morumbi360
              <small>{venue.pack.kind === 'synthetic' ? 'Venue sintético de teste' : `${venue.pack.officialName ?? venue.pack.name}`}</small>
            </div>
          </div>
          {venue.origin === 'imported'
            ? <span className="badge-unofficial badge-imported" title={`Arquivo ${venue.fileName ?? ''}: lido só neste navegador, não verificado pelo projeto.`}>Pack importado · não verificado</span>
            : <span className="badge-unofficial" title={venue.pack.disclaimer}>Projeto independente · não oficial</span>}
        </header>
        <main className="main">
          <section className="stage" aria-label={show3d ? 'Visualização do estádio' : 'Planta do estádio'}>
            {show3d ? (
              <>
                <Viewer3D />
                <div className="overlay ov-top">
                  {s.mode === 'orbit' && (
                    <div className="glass row" style={{ padding: 6 }} role="group" aria-label="Câmeras predefinidas">
                      <button className="btn small ghost" onClick={() => rendererRef.current?.controls.setOrbitPreset(0.6, 0.95, 360)}>Visão geral</button>
                      <button className="btn small ghost" onClick={() => rendererRef.current?.controls.setOrbitPreset(0, 0.06, 330)}>Aérea</button>
                      <button className="btn small ghost" onClick={() => rendererRef.current?.controls.setOrbitPreset(Math.PI / 2, 1.2, 200)}>Lado Leste</button>
                      <button className="btn small ghost" onClick={() => rendererRef.current?.controls.setOrbitPreset(0, 1.2, 230)}>Lado Norte</button>
                      <button className="btn small ghost" onClick={() => rendererRef.current?.controls.setOrbitPreset(0.9, 1.42, 420)}>Fachada</button>
                    </div>
                  )}
                  <button className="btn small glass" style={{ marginLeft: 'auto' }} onClick={() => s.setView2dOnly(true)}>Planta 2D</button>
                </div>
                <div className="overlay glass minimap" aria-label="Planta sincronizada">
                  <PlanView compact />
                </div>
              </>
            ) : (
              <div className="plan2d-full">
                <div className="row">
                  {!s.webglAvailable && <div className="notice" role="status">WebGL indisponível neste dispositivo: usando a planta 2D. Todas as funções de escolha, comparação e planejamento continuam disponíveis.</div>}
                  {s.webglAvailable && <button className="btn small" onClick={() => s.setView2dOnly(false)}>Voltar ao 3D</button>}
                </div>
                <PlanView />
              </div>
            )}
          </section>
          <aside id="painel" className={`sidebar ${s.sheetOpen ? '' : 'collapsed'}`} aria-label="Painel">
            <button className="sheet-handle" aria-label={s.sheetOpen ? 'Recolher painel' : 'Expandir painel'} aria-expanded={s.sheetOpen} onClick={() => s.setSheetOpen(!s.sheetOpen)}><span /></button>
            <nav className="tabs" role="tablist" aria-label="Seções">
              {TABS.map((t) => (
                <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={s.tab === t.id} aria-controls="tabpanel" onClick={() => s.setTab(t.id)}>{t.label}</button>
              ))}
            </nav>
            <div className="panel" role="tabpanel" id="tabpanel" aria-labelledby={`tab-${s.tab}`} tabIndex={0}>
              {s.tab === 'explorar' && <ExplorePanel />}
              {s.tab === 'lugar' && <PositionPanel />}
              {s.tab === 'comparar' && <ComparePanel />}
              {s.tab === 'recomendar' && <RecommendPanel />}
              {s.tab === 'planejar' && <PlanPanel />}
              {s.tab === 'fontes' && <SourcesPanel />}
              {s.tab === 'ajustes' && <SettingsPanel />}
            </div>
          </aside>
        </main>
      </div>
      {s.toast && <div className="toast glass" role="status">{s.toast}</div>}
    </VenueContext.Provider>
  );
}

function applyHash(v: LoadedVenue) {
  if (!location.hash || location.hash.length < 3) return;
  const r = decodeShare(location.hash, { venue: v.pack.id, pack: v.pack.packVersion, layouts: v.pack.layouts.map((l) => l.id) });
  const st = useApp.getState();
  if (!r.ok) { st.notify(r.error); return; }
  const { state } = r;
  if (state.posture) st.setPosture(state.posture);
  if (state.fov) st.setFov(state.fov);
  if (state.when) st.setScenario({ when: state.when });
  const pos = state.pos ? resolvePosition(v.model, state.pos) : null;
  if (state.pos && !pos) st.notify('A posição do link não existe nesta versão dos dados.');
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
  if (r.warnings.length) st.notify(r.warnings.join(' '));
}
