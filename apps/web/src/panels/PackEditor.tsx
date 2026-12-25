import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildBowlModel, editLevelProfile, packBudgetViolations, PROFILE_FIELDS, pushHistory, redo, startHistory, undo, validateVenuePack,
  type ProfileField,
} from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { BowlSection } from '../components/BowlSection.tsx';
import { levelShort, num, t } from '../i18n/index.ts';

const LABEL: Record<ProfileField, string> = {
  startHeightM: 'Altura da primeira fileira (m)',
  startOffsetM: 'Recuo a partir da borda (m)',
  rows: 'Fileiras',
  treadM: 'Profundidade do degrau (m)',
  riserM: 'Altura do degrau (m)',
  frontWallM: 'Parapeito da frente (m)',
};

/**
 * Editor das medidas das arquibancadas (M12). O corte mostra o rascunho na hora; o 3D e as métricas só mudam ao
 * aplicar, pelo mesmo caminho de um pack importado (validação, orçamento de tamanho e selo de "não verificado").
 */
export function PackEditor() {
  const { venue, importPack } = useVenue();
  const [h, setH] = useState(() => startHistory(venue.pack));
  const [levelId, setLevelId] = useState(venue.model.levels[0]!.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const applying = useRef(false);
  // depois de aplicar, o histórico continua: dá para desfazer e aplicar de novo
  useEffect(() => {
    const kept = applying.current;
    applying.current = false;
    setH((x) => (kept ? { ...x, now: venue.pack } : startHistory(venue.pack)));
    setLevelId((id) => (venue.model.levelById(id) ? id : venue.model.levels[0]!.id));
    setError(null);
  }, [venue]);

  const draft = h.now;
  const model = useMemo(() => buildBowlModel(draft, venue.model.layout.id), [draft, venue.model.layout.id]);
  const level = model.levelById(levelId);
  const problems = useMemo(() => [...validateVenuePack(draft).issues.filter((i) => i.level === 'error').map((i) => i.message), ...packBudgetViolations(draft)], [draft]);
  if (!level) return null;

  const set = (k: ProfileField, raw: string) => {
    const v = raw.trim() === '' ? Number.NaN : Number(raw); // campo vazio não é zero
    try {
      setH(pushHistory(h, editLevelProfile(draft, model.layout.id, levelId, { [k]: v })));
      setError(null);
    } catch {
      const f = PROFILE_FIELDS[k];
      setError(t('{c}: use um valor de {a} a {b}.', { c: t(LABEL[k]), a: num(f.min, 1), b: num(f.max, 1) }));
    }
  };
  const apply = async () => {
    if (!importPack) return;
    setBusy(true);
    applying.current = true;
    const err = await importPack(new File([JSON.stringify(draft)], t('edição feita neste navegador')), { stayInSettings: true });
    if (err) applying.current = false;
    setError(err);
    setBusy(false);
  };

  return (
    <details className="pack-editor">
      <summary>{t('Experimentar outras medidas')}</summary>
      <p className="hint">{t('Mude as medidas de um nível e veja o efeito no corte. Ao aplicar, o 3D e os cálculos passam a usar os seus números, marcados como não verificados. Os dados do projeto não mudam.')}</p>
      <BowlSection model={model} active={levelId} onPick={setLevelId} />
      <div className="segmented" role="group" aria-label={t('Nível')}>
        {model.levels.map((l) => <button key={l.id} aria-pressed={l.id === levelId} onClick={() => setLevelId(l.id)}>{levelShort(l.name)}</button>)}
      </div>
      <div className="grid2">
        {(Object.keys(PROFILE_FIELDS) as ProfileField[]).map((k) => {
          const f = PROFILE_FIELDS[k], v = level.profile[k];
          // a chave refaz o campo quando o valor muda por fora (desfazer, trocar de nível)
          return (
            <label className="field" key={`${levelId}-${k}-${v}`}>
              {t(LABEL[k])}
              <input type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step} defaultValue={v}
                onBlur={(e) => { if (e.target.value !== String(v)) set(k, e.target.value); }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </label>
          );
        })}
      </div>
      {(error || problems.length > 0) && <div className="notice" role="alert">{error ?? problems[0]}</div>}
      <div className="row">
        <button className="btn small primary" disabled={busy || draft === venue.pack || problems.length > 0} onClick={() => void apply()}>{busy ? t('Aplicando…') : t('Aplicar ao 3D')}</button>
        <button className="btn small" disabled={!h.past.length} onClick={() => { setH(undo(h)); setError(null); }}>{t('Desfazer')}</button>
        <button className="btn small" disabled={!h.future.length} onClick={() => { setH(redo(h)); setError(null); }}>{t('Refazer')}</button>
      </div>
    </details>
  );
}
