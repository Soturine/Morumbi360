import { DEG, type Vec3 } from '../math.ts';

/**
 * Posição solar pelo algoritmo NOAA (Meeus simplificado). Precisão típica ~0,01°–0,1° para
 * 1800–2100, suficiente para sombra arquitetônica. Entrada em UTC (Date). Não modela nuvens/clima.
 */
export interface SolarPosition {
  /** Azimute verdadeiro (graus, 0 = norte, 90 = leste). */
  readonly azimuthDeg: number;
  /** Elevação aparente com refração (graus). */
  readonly elevationDeg: number;
}

export function solarPosition(date: Date, latDeg: number, lonDeg: number): SolarPosition {
  const ms = date.getTime();
  if (!Number.isFinite(ms)) throw new RangeError('solarPosition: data inválida');
  const jd = ms / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const L0 = mod360(280.46646 + T * (36000.76983 + T * 0.0003032));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    Math.sin(M * DEG) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * DEG) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * DEG) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * DEG);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * DEG);
  const decl = Math.asin(Math.sin(eps * DEG) * Math.sin(lambda * DEG)) / DEG;
  const y = Math.tan((eps / 2) * DEG) ** 2;
  const eqTime =
    (4 / DEG) *
    (y * Math.sin(2 * L0 * DEG) -
      2 * e * Math.sin(M * DEG) +
      4 * e * y * Math.sin(M * DEG) * Math.cos(2 * L0 * DEG) -
      0.5 * y * y * Math.sin(4 * L0 * DEG) -
      1.25 * e * e * Math.sin(2 * M * DEG)); // minutos
  const utcMin = (((ms % 86400000) + 86400000) % 86400000) / 60000;
  const trueSolarTime = mod(utcMin + eqTime + 4 * lonDeg, 1440);
  let hourAngle = trueSolarTime / 4 - 180;
  if (hourAngle < -180) hourAngle += 360;
  const lat = latDeg * DEG;
  const cosZen = Math.sin(lat) * Math.sin(decl * DEG) + Math.cos(lat) * Math.cos(decl * DEG) * Math.cos(hourAngle * DEG);
  const zenith = Math.acos(Math.max(-1, Math.min(1, cosZen))) / DEG;
  const elevGeom = 90 - zenith;
  // azimute (a partir do norte, horário)
  const az =
    Math.atan2(
      Math.sin(hourAngle * DEG),
      Math.cos(hourAngle * DEG) * Math.sin(lat) - Math.tan(decl * DEG) * Math.cos(lat),
    ) / DEG + 180;
  return { azimuthDeg: mod360(az), elevationDeg: elevGeom + refraction(elevGeom) };
}

function refraction(h: number): number {
  if (h > 85) return 0;
  const te = Math.tan(h * DEG);
  let r: number;
  if (h > 5) r = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (h > -0.575) r = 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711)));
  else r = -20.774 / te;
  return r / 3600;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const mod360 = (a: number) => mod(a, 360);

/** Vetor unitário apontando PARA o sol no frame ENU-Up [leste, norte, cima]. */
export function sunDirectionEnu(p: SolarPosition): Vec3 {
  const az = p.azimuthDeg * DEG;
  const el = p.elevationDeg * DEG;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
}

/**
 * Converte data/hora local de um fuso IANA para instante UTC, sem bibliotecas.
 * Resolve o offset iterativamente via Intl (lida com horário de verão histórico).
 */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let ts = guess;
  for (let i = 0; i < 3; i++) {
    const off = tzOffsetMinutes(new Date(ts), timeZone);
    ts = guess - off * 60000;
  }
  return new Date(ts);
}

export function tzOffsetMinutes(date: Date, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((asUtc - date.getTime()) / 60000);
}
