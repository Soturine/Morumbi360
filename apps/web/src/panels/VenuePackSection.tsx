import { useRef, useState } from 'react';
import { IMPORT_LIMITS } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';
import { t, tx } from '../i18n/index.ts';
import { PackEditor } from './PackEditor.tsx';

/**
 * Importar e exportar venue packs (M12). O arquivo é lido só neste navegador, sem upload, e passa pelo mesmo
 * schema e pelo mesmo orçamento de tamanho que os packs do projeto. Um pack importado não é verificado pelo projeto.
 */
export function VenuePackSection() {
  const { venue, importPack, restoreBundled } = useVenue();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file || !importPack) return;
    setBusy(true);
    setError(null);
    const err = await importPack(file);
    setBusy(false);
    setError(err);
    if (input.current) input.current.value = '';
  };

  const exportPack = () => {
    const blob = new Blob([JSON.stringify(venue.pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${venue.pack.id}-${venue.pack.packVersion}.venue.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section aria-labelledby="venue-pack-h">
      <h3 id="venue-pack-h">{t('Dados do estádio (venue pack)')}</h3>
      <p className="lead">
        {venue.origin === 'imported'
          ? tx('Em uso: {p}, importado de {f} e {v}.', { p: `${venue.pack.name} v${venue.pack.packVersion}`, f: <code>{venue.fileName}</code>, v: <strong>{t('não verificado pelo projeto')}</strong> })
          : t('Em uso: {p}, dados do projeto.', { p: `${venue.pack.name} v${venue.pack.packVersion}` })}
      </p>
      <div className="row" style={{ marginBottom: 8 }}>
        <label className="btn small" aria-disabled={busy}>
          {busy ? t('Lendo…') : t('Abrir arquivo (.json)')}
          <input ref={input} type="file" accept=".json,application/json" className="sr-only" disabled={busy}
            aria-label={t('Abrir venue pack de um arquivo JSON')} onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
        <button className="btn small ghost" onClick={exportPack}>{t('Exportar pack atual')}</button>
        {venue.origin === 'imported' && restoreBundled && <button className="btn small" onClick={restoreBundled}>{t('Voltar aos dados do projeto')}</button>}
      </div>
      {error && <div className="notice" role="alert" aria-label={t('Pack recusado')}><strong>{t('Pack recusado.')}</strong> {error}</div>}
      <p className="hint">
        {t('O arquivo é lido só neste navegador e passa pela mesma validação dos dados do projeto: até {mb} MB, {l} níveis, {r} fileiras e raio de {m} m. Um pack importado não traz o entorno e não gera links.', { mb: IMPORT_LIMITS.bytes / 1024 / 1024, l: IMPORT_LIMITS.levelsPerLayout, r: IMPORT_LIMITS.rowsPerLayout, m: IMPORT_LIMITS.maxRadiusM })}
      </p>
      <PackEditor />
    </section>
  );
}
