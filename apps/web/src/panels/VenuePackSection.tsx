import { useRef, useState } from 'react';
import { IMPORT_LIMITS } from '@m360/stadium-core';
import { useVenue } from '../app/context.tsx';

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
      <h3 id="venue-pack-h">Venue pack</h3>
      <p className="lead" style={{ fontSize: 13 }}>
        Em uso: <strong>{venue.pack.name}</strong> v{venue.pack.packVersion}
        {venue.origin === 'imported' ? <> — importado de <code>{venue.fileName}</code>, <strong>não verificado pelo projeto</strong>.</> : ' — dados do projeto.'}
      </p>
      <div className="row" style={{ marginBottom: 8 }}>
        <label className="btn small" aria-disabled={busy}>
          {busy ? 'Lendo…' : 'Abrir venue pack (.json)'}
          <input ref={input} type="file" accept=".json,application/json" className="sr-only" disabled={busy}
            aria-label="Abrir venue pack de um arquivo JSON" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
        <button className="btn small ghost" onClick={exportPack}>Exportar pack atual</button>
        {venue.origin === 'imported' && restoreBundled && <button className="btn small" onClick={restoreBundled}>Voltar aos dados do projeto</button>}
      </div>
      {error && <div className="notice" role="alert" aria-label="Pack recusado"><strong>Pack recusado.</strong> {error}</div>}
      <p className="lead" style={{ fontSize: 12 }}>
        O arquivo é lido só neste navegador (nada é enviado) e passa pela mesma validação dos packs do projeto, com limite
        de {IMPORT_LIMITS.bytes / 1024 / 1024} MB, {IMPORT_LIMITS.levelsPerLayout} níveis e {IMPORT_LIMITS.rowsPerLayout} fileiras por layout
        e raio de até {IMPORT_LIMITS.maxRadiusM} m. Links só aceitam https. Um pack importado não traz o entorno do mapa e não gera links compartilháveis.
      </p>
    </section>
  );
}
