import { useEffect } from 'react';
import { useApp, type Quality, type Theme } from '../state/store.ts';
import { clearAll } from '../storage/local.ts';
import { CrowdAudio } from '../audio/crowd.ts';
import { type Lang, getLang, t } from '../i18n/index.ts';
import { VenuePackSection } from './VenuePackSection.tsx';

export function SettingsPanel() {
  const s = useApp();
  const sc = s.scenario;
  return (
    <div>
      <h2>{t('Cenário e ajustes')}</h2>
      <h3>{t('A partida (simulação)')}</h3>
      <label className="field">
        {t('Data e hora no estádio (horário de Brasília)')}
        <input type="datetime-local" value={sc.when} onChange={(e) => e.target.value && s.setScenario({ when: e.target.value.slice(0, 16) })} />
      </label>
      <div className="row">
        <button className="btn small" onClick={() => s.setScenario({ when: `${sc.when.slice(0, 11)}21:30` })}>{t('Jogo noturno (21:30)')}</button>
        <button className="btn small" onClick={() => s.setScenario({ when: `${sc.when.slice(0, 11)}16:00` })}>{t('Jogo à tarde (16:00)')}</button>
        <button className="btn small" aria-pressed={sc.clouds} onClick={() => s.setScenario({ clouds: !sc.clouds })}>{t('Nuvens (ilustrativo)')}</button>
      </div>
      <p className="hint">{t('A posição do sol é calculada para o dia, a hora e o lugar. Nuvens são só ambiente: não mudam o cálculo de sol e sombra.')}</p>
      <label className="field">
        {t('Torcida simulada: {n}%', { n: Math.round(sc.crowdDensity * 100) })}
        <input type="range" min={0} max={1} step={0.05} value={sc.crowdDensity} onChange={(e) => s.setScenario({ crowdDensity: +e.target.value })} />
      </label>
      <div className="row">
        <button className="btn small" aria-pressed={sc.crowdStanding} onClick={() => s.setScenario({ crowdStanding: !sc.crowdStanding })}>{t('Torcida em pé')}</button>
        <button className="btn small" aria-pressed={sc.simulateMatch} onClick={() => s.setScenario({ simulateMatch: !sc.simulateMatch })}>{t('Jogadores (ilustrativo)')}</button>
        <button className="btn small" aria-pressed={sc.flags} onClick={() => s.setScenario({ flags: !sc.flags })}>{t('Bandeiras')}</button>
        <button className="btn small" aria-pressed={sc.labels} onClick={() => s.setScenario({ labels: !sc.labels })}>{t('Nomes no mapa')}</button>
      </div>
      <p className="hint">{t('Torcida, jogadores e bandeiras são ilustrativos: não representam público, escalação nem jogo real.')} {t('Se o aparelho desenhar devagar, eles param de se mexer.')}</p>

      <h3>{t('Som')}</h3>
      <AudioControls />

      <h3>{t('Aparência e desempenho')}</h3>
      <div className="row">
        <label className="field grow">
          {t('Tema')}
          <select value={s.settings.theme ?? 'auto'} onChange={(e) => s.setSettings({ theme: e.target.value as Theme })}>
            <option value="auto">{t('Do sistema')}</option>
            <option value="light">{t('Claro')}</option>
            <option value="dark">{t('Escuro')}</option>
          </select>
        </label>
        <label className="field grow">
          Idioma / Language
          <select value={getLang()} onChange={(e) => s.setSettings({ lang: e.target.value as Lang })}>
            <option value="pt">Português</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      {getLang() === 'en' && <p className="hint">Evidence notes and source texts stay in Portuguese, the language of the sources.</p>}
      <label className="field">
        {t('Qualidade gráfica')}
        <select value={s.settings.quality} onChange={(e) => s.setSettings({ quality: e.target.value as Quality })}>
          <option value="baixa">{t('Baixa (celular, econômico)')}</option>
          <option value="media">{t('Média')}</option>
          <option value="alta">{t('Alta')}</option>
        </select>
      </label>
      <div className="row">
        <button className="btn small" aria-pressed={s.settings.reducedMotion} onClick={() => s.setSettings({ reducedMotion: !s.settings.reducedMotion })}>{t('Reduzir movimento')}</button>
        <button className="btn small" aria-pressed={s.settings.highContrast} onClick={() => s.setSettings({ highContrast: !s.settings.highContrast })}>{t('Alto contraste')}</button>
        <button className="btn small" aria-pressed={s.view2dOnly} disabled={!s.webglAvailable} onClick={() => s.setView2dOnly(!s.view2dOnly)}>{t('Modo 2D (leve)')}</button>
      </div>
      <h3>{t('Atalhos')}</h3>
      <dl className="keys">
        {([['← → ↑ ↓', t('girar a câmera ou olhar em volta')], ['+  −', t('aproximar e afastar')], ['R', t('recentralizar')], ['Esc', t('sair da visão do lugar')], ['Tab', t('percorrer os setores na planta')]] as const).map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}
      </dl>

      <VenuePackSection />

      <h3>{t('Privacidade')}</h3>
      <p className="lead">{t('Sem conta e sem rastreamento. Favoritos, preços anotados e ajustes ficam só neste navegador.')}</p>
      <div className="row" style={{ marginBottom: 8 }}>
        <button className="btn small" aria-pressed={!!s.settings.historyEnabled} onClick={() => s.setHistoryEnabled(!s.settings.historyEnabled)}>{t('Guardar histórico de posições vistas')}</button>
        {s.history.length > 0 && <button className="btn small ghost" onClick={() => { s.clearHistory(); s.notify(t('Histórico apagado.')); }}>{t('Apagar histórico ({n})', { n: s.history.length })}</button>}
      </div>
      <p className="hint">{t('Desligado por padrão. Ligado, guarda até 20 posições neste navegador; desligar apaga tudo.')}</p>
      <button className="btn" onClick={() => { clearAll(); s.resetLocalData(); s.notify(t('Dados locais apagados.')); }}>{t('Apagar meus dados locais')}</button>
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
        s.notify(t('Áudio indisponível neste navegador.'));
      }
    }
  };
  return (
    <>
      <button className="btn small" aria-pressed={s.settings.audioEnabled} onClick={toggle}>{s.settings.audioEnabled ? t('Desligar som ambiente') : t('Ligar som ambiente (sintetizado)')}</button>
      <label className="field">{t('Volume')}<input type="range" min={0} max={1} step={0.05} value={s.settings.volume} onChange={(e) => s.setSettings({ volume: +e.target.value })} /></label>
    </>
  );
}
