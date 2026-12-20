import { useEffect } from 'react';
import { useApp, type Quality } from '../state/store.ts';
import { clearAll } from '../storage/local.ts';
import { CrowdAudio } from '../audio/crowd.ts';

export function SettingsPanel() {
  const s = useApp();
  const sc = s.scenario;
  return (
    <div>
      <h2>Cenário e ajustes</h2>
      <h3>Cenário da partida (simulação)</h3>
      <label className="field">
        Data e hora no estádio (horário de Brasília)
        <input type="datetime-local" value={sc.when} onChange={(e) => e.target.value && s.setScenario({ when: e.target.value.slice(0, 16) })} />
      </label>
      <label className="field">
        Hora: {sc.when.slice(11)}
        <input type="range" min={6 * 60} max={23 * 60} step={15} value={+sc.when.slice(11, 13) * 60 + +sc.when.slice(14, 16)}
          onChange={(e) => { const m = +e.target.value; s.setScenario({ when: `${sc.when.slice(0, 11)}${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }); }} />
      </label>
      <p className="lead" style={{ fontSize: 12 }}>A posição do sol é calculada (NOAA) para o local e horário; a sombra considera só a estrutura modelada. Não é previsão do tempo.</p>
      <label className="field">
        Torcida simulada: {Math.round(sc.crowdDensity * 100)}%
        <input type="range" min={0} max={1} step={0.05} value={sc.crowdDensity} onChange={(e) => s.setScenario({ crowdDensity: +e.target.value })} />
      </label>
      <div className="row">
        <button className="btn small" aria-pressed={sc.crowdStanding} onClick={() => s.setScenario({ crowdStanding: !sc.crowdStanding })}>Torcida em pé</button>
        <button className="btn small" aria-pressed={sc.simulateMatch} onClick={() => s.setScenario({ simulateMatch: !sc.simulateMatch })}>Jogadores (ilustrativo)</button>
        <button className="btn small" aria-pressed={sc.flags} onClick={() => s.setScenario({ flags: !sc.flags })}>Bandeiras</button>
      </div>
      <p className="lead" style={{ fontSize: 12 }}>Torcida, jogadores e bandeiras são ilustrativos: não representam público, escalação ou jogo real.</p>

      <h3>Som</h3>
      <AudioControls />

      <h3>Desempenho e acessibilidade</h3>
      <label className="field">
        Qualidade gráfica
        <select value={s.settings.quality} onChange={(e) => s.setSettings({ quality: e.target.value as Quality })}>
          <option value="baixa">Baixa (celular/econômico)</option>
          <option value="media">Média</option>
          <option value="alta">Alta</option>
        </select>
      </label>
      <div className="row">
        <button className="btn small" aria-pressed={s.settings.reducedMotion} onClick={() => s.setSettings({ reducedMotion: !s.settings.reducedMotion })}>Reduzir movimento</button>
        <button className="btn small" aria-pressed={s.settings.highContrast} onClick={() => s.setSettings({ highContrast: !s.settings.highContrast })}>Alto contraste</button>
        <button className="btn small" aria-pressed={s.view2dOnly} disabled={!s.webglAvailable} onClick={() => s.setView2dOnly(!s.view2dOnly)}>Modo 2D (leve)</button>
      </div>
      <h3>Atalhos</h3>
      <p style={{ fontSize: 13 }}><span className="kbd">←→↑↓</span> orbitar/olhar · <span className="kbd">+</span>/<span className="kbd">−</span> zoom · <span className="kbd">R</span> recentralizar · <span className="kbd">Esc</span> sair da visão · <span className="kbd">Tab</span> navegar pelos setores na planta</p>

      <h3>Privacidade</h3>
      <p className="lead" style={{ fontSize: 13 }}>Sem conta, sem rastreamento. Favoritos, preços anotados e ajustes ficam só neste navegador.</p>
      <button className="btn" onClick={() => { clearAll(); s.resetLocalData(); s.notify('Dados locais apagados.'); }}>Apagar meus dados locais</button>
    </div>
  );
}

/** Instância única: o som continua ao trocar de aba e para só quando o usuário desliga. */
const audio: { current: CrowdAudio | null } = { current: null };

function AudioControls() {
  const s = useApp();
  useEffect(() => { audio.current?.setVolume(s.settings.volume); }, [s.settings.volume]);
  const toggle = async () => {
    if (s.settings.audioEnabled) {
      audio.current?.stop();
      audio.current = null;
      s.setSettings({ audioEnabled: false });
    } else {
      try {
        audio.current = new CrowdAudio();
        await audio.current.start(s.settings.volume);
        s.setSettings({ audioEnabled: true });
      } catch {
        s.notify('Áudio indisponível neste navegador.');
      }
    }
  };
  return (
    <>
      <button className="btn small" aria-pressed={s.settings.audioEnabled} onClick={toggle}>{s.settings.audioEnabled ? 'Desligar som ambiente' : 'Ligar som ambiente (sintetizado)'}</button>
      <label className="field">Volume<input type="range" min={0} max={1} step={0.05} value={s.settings.volume} onChange={(e) => s.setSettings({ volume: +e.target.value })} /></label>
    </>
  );
}
