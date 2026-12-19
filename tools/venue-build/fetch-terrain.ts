/**
 * Baixa tiles de elevação "Terrarium" (Terrain Tiles, AWS Open Data; base SRTM/NASA em São Paulo)
 * em zoom 14 (~8,8 m/px; dado de origem ~30 m) ao redor do estádio e grava um extrato bruto
 * lat/lon → altitude (m) em venues/morumbi/sources/terrain-dem.json. Uso: node tools/venue-build/fetch-terrain.ts
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { decodePng } from './png.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LAT = -23.6001178, LON = -46.7201026, HALF_M = 750, Z = 14;
const n = 2 ** Z;
const tx = (lon: number) => ((lon + 180) / 360) * n;
const ty = (lat: number) => ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
const dLat = HALF_M / 110540, dLon = HALF_M / (111320 * Math.cos((LAT * Math.PI) / 180));
const x0 = Math.floor(tx(LON - dLon) * 256), x1 = Math.ceil(tx(LON + dLon) * 256);
const y0 = Math.floor(ty(LAT + dLat) * 256), y1 = Math.ceil(ty(LAT - dLat) * 256);
const tiles = new Map<string, Uint8Array>();
for (let X = Math.floor(x0 / 256); X <= Math.floor(x1 / 256); X++) for (let Y = Math.floor(y0 / 256); Y <= Math.floor(y1 / 256); Y++) {
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${X}/${Y}.png`;
  const res = await fetch(url, { headers: { 'User-Agent': 'm360-venue-build' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  const png = decodePng(new Uint8Array(await res.arrayBuffer()));
  tiles.set(`${X}/${Y}`, Uint8Array.from(png.data));
  tiles.set(`${X}/${Y}:ch`, Uint8Array.of(png.channels));
}
const rows: number[][] = [];
const lats: number[] = [], lons: number[] = [];
for (let py = y0; py <= y1; py++) {
  const row: number[] = [];
  for (let px = x0; px <= x1; px++) {
    const X = Math.floor(px / 256), Y = Math.floor(py / 256);
    const d = tiles.get(`${X}/${Y}`)!, ch = tiles.get(`${X}/${Y}:ch`)![0]!;
    const i = ((py % 256) * 256 + (px % 256)) * ch;
    row.push(Math.round((d[i]! * 256 + d[i + 1]! + d[i + 2]! / 256 - 32768) * 10) / 10);
  }
  rows.push(row);
}
// coordenadas do centro de cada pixel
for (let py = y0; py <= y1; py++) { const yy = (py + 0.5) / 256 / n; lats.push(+((Math.atan(Math.sinh(Math.PI * (1 - 2 * yy))) * 180) / Math.PI).toFixed(7)); }
for (let px = x0; px <= x1; px++) lons.push(+(((px + 0.5) / 256 / n) * 360 - 180).toFixed(7));
writeFileSync(join(root, 'venues/morumbi/sources/terrain-dem.json'), JSON.stringify({
  source: 'Terrain Tiles (AWS Open Data, formato Terrarium), zoom 14',
  url: 'https://registry.opendata.aws/terrain-tiles/',
  attribution: 'Elevação: Terrain Tiles (Mapzen/AWS Open Data); em São Paulo derivado de SRTM (NASA/USGS, domínio público)',
  note: 'Modelo de superfície de ~30 m de resolução de origem; inclui vegetação/edificações; erro vertical de alguns metros.',
  retrievedAt: new Date().toISOString().slice(0, 10),
  lats, lons, elevM: rows,
}) + '\n');
console.log(`OK ${rows.length}×${rows[0]!.length} amostras`);
