/**
 * Exporta, no frame do campo, os contornos usados para recortar a pintura do entorno do gramado lida no
 * LiDAR (tools/venue-build/lidar/infield_paint.py): bordas interna e externa da pista (a pintura fica fora
 * da pista, entre ela e o fosso, e nas cabeceiras dentro dela) e borda interna do anel.
 *
 * Uso: node tools/venue-build/lidar/export-infield-clip.ts venues/morumbi/venue.json saída.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildArcTable, evalCurve, tAtArc, type FourierCurve } from '../../../packages/stadium-core/src/index.ts';

const [venuePath, outPath] = process.argv.slice(2);
if (!venuePath || !outPath) throw new Error('uso: export-infield-clip.ts venue.json saída.json');
const pack = JSON.parse(readFileSync(venuePath, 'utf8'));
const sample = (c: FourierCurve, n = 720) => {
  const arc = buildArcTable(c);
  return Array.from({ length: n }, (_, i) => evalCurve(c, tAtArc(arc, (i / n) * arc.length)).map((v) => +v.toFixed(3)));
};
writeFileSync(outPath, JSON.stringify({
  venueId: pack.id,
  geo: { lat: pack.geo.lat, lon: pack.geo.lon, fieldBearingDeg: pack.geo.fieldBearingDeg },
  field: { lengthM: pack.field.lengthM, widthM: pack.field.widthM },
  trackOuter: sample(pack.bowl.track.outer),
  trackInner: sample(pack.bowl.track.inner),
  bowlInner: sample(pack.bowl.inner),
}));
console.log(`OK ${outPath}`);
