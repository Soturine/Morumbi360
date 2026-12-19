/**
 * Baixa do OpenStreetMap (Overpass) o entorno do estádio — ruas, clube social, piscinas, estacionamentos,
 * prédios — e grava um extrato bruto reduzido em venues/morumbi/sources/osm-context.json (ODbL).
 * Executado manualmente (rede); o build é determinístico a partir do extrato salvo.
 * Uso: node tools/venue-build/fetch-morumbi-context.ts
 * Política: uma requisição, com no máximo 3 tentativas e espera exponencial (servidor público, uso leve).
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LAT = -23.6001178, LON = -46.7201026, R = 520;
const sel = (f: string) => `way${f}(around:${R},${LAT},${LON});`;
const q = `[out:json][timeout:90];(${sel('[highway]')}${sel('[building]')}${sel('[leisure]')}${sel('[amenity=parking]')}${sel('[landuse]')}${sel('[natural]')}${sel('[waterway]')}${sel('[club]')}way(96124515););out geom;`;
const KEEP = ['highway', 'name', 'building', 'leisure', 'amenity', 'landuse', 'natural', 'waterway', 'sport', 'lanes', 'oneway', 'layer', 'tunnel', 'bridge', 'building:levels', 'height', 'parking', 'access', 'service', 'operator', 'surface', 'club', 'description'];
const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

let data: { osm3s: { timestamp_osm_base: string }; elements: { type: string; id: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] }[] } | null = null;
for (let attempt = 0; attempt < 3 && !data; attempt++) {
  const url = endpoints[attempt % endpoints.length]!;
  try {
    const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'm360-venue-build' } });
    if (res.ok) data = await res.json();
    else console.warn(`tentativa ${attempt + 1}: HTTP ${res.status} em ${url}`);
  } catch (e) {
    console.warn(`tentativa ${attempt + 1}: ${(e as Error).message}`);
  }
  if (!data) await new Promise((r) => setTimeout(r, 15000 * 2 ** attempt));
}
if (!data) {
  console.error('Overpass indisponível; nada foi escrito.');
  process.exit(1);
}
const elements = data.elements
  .filter((e) => e.type === 'way' && e.geometry && e.geometry.length >= 2)
  .map((e) => ({
    osm: `way/${e.id}`,
    tags: Object.fromEntries(Object.entries(e.tags ?? {}).filter(([k]) => KEEP.includes(k))),
    coords: e.geometry!.map((g) => [Math.round(g.lat * 1e7) / 1e7, Math.round(g.lon * 1e7) / 1e7]),
  }))
  .sort((a, b) => (a.osm < b.osm ? -1 : 1));
const outFile = join(root, 'venues', 'morumbi', 'sources', 'osm-context.json');
writeFileSync(
  outFile,
  JSON.stringify({
    license: 'ODbL-1.0',
    attribution: '© OpenStreetMap contributors',
    osmBaseTimestamp: data.osm3s.timestamp_osm_base,
    retrievedVia: 'Overpass API (around:520 m do centro do gramado)',
    elements,
  }) + '\n',
);
console.log(`OK ${elements.length} elementos → ${outFile}`);
