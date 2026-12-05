// Self-contained SunCalc-style astronomy (algorithm by Vladimir Agafonkin, MIT).
// No network calls: phase, geometry and rise/set are computed from the date.

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const E = RAD * 23.4397;
const SYNODIC_MONTH = 29.530588853;

function toJulian(date) {
  return date.valueOf() / DAY_MS - 0.5 + J1970;
}

function toDays(date) {
  return toJulian(date) - J2000;
}

function rightAscension(l, b) {
  return Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l));
}

function declination(l, b) {
  return Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l));
}

function solarMeanAnomaly(d) {
  return RAD * (357.5291 + 0.98560028 * d);
}

function eclipticLongitude(M) {
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  return M + C + RAD * 102.9372 + Math.PI;
}

function sunCoords(d) {
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.229350 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  const dist = 385001 - 20905 * Math.cos(M);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist };
}

function siderealTime(d, lw) {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function phaseNameId(p) {
  if (p < 0.03 || p >= 0.97) return 'bulan-baru';
  if (p < 0.22) return 'bulan-sabit-meningkat';
  if (p < 0.28) return 'bulan-separuh-pertama';
  if (p < 0.47) return 'bulan-cembung-meningkat';
  if (p < 0.53) return 'bulan-purnama';
  if (p < 0.72) return 'bulan-cembung-menurun';
  if (p < 0.78) return 'bulan-separuh-akhir';
  return 'bulan-sabit-menurun';
}

export function moonPhase(date) {
  const d = toDays(date);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sdist = 149598000;
  const phi = Math.acos(
    Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)
  );
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
  );
  const phase = (0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI + 1) % 1;
  const illumination = (1 + Math.cos(inc)) / 2;
  return { phase, illumination, ageDays: phase * SYNODIC_MONTH, nameId: phaseNameId(phase) };
}

export function moonPosition(date, lat, lon) {
  const lw = -lon * RAD;
  const phi = lat * RAD;
  const d = toDays(date);
  const m = moonCoords(d);
  const H = siderealTime(d, lw) - m.ra;
  const altitude = Math.asin(
    Math.sin(phi) * Math.sin(m.dec) + Math.cos(phi) * Math.cos(m.dec) * Math.cos(H)
  );
  const azimuth = Math.atan2(
    Math.sin(H),
    Math.cos(H) * Math.sin(phi) - Math.tan(m.dec) * Math.cos(phi)
  ) + Math.PI;
  return {
    altitudeDeg: altitude / RAD,
    azimuthDeg: ((azimuth / RAD) % 360 + 360) % 360
  };
}

function crossing(t0, t1, h0, h1) {
  const f = h0 / (h0 - h1);
  return new Date(t0 + f * (t1 - t0));
}

export function moonTimes(date, lat, lon) {
  const dayStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const step = 10 * 60 * 1000;
  let prevT = dayStart;
  let prevH = moonPosition(new Date(prevT), lat, lon).altitudeDeg;
  let rise = null;
  let set = null;

  for (let t = dayStart + step; t <= dayStart + DAY_MS; t += step) {
    const h = moonPosition(new Date(t), lat, lon).altitudeDeg;
    if (prevH < 0 && h >= 0 && rise === null) rise = crossing(prevT, t, prevH, h);
    if (prevH >= 0 && h < 0 && set === null) set = crossing(prevT, t, prevH, h);
    prevT = t;
    prevH = h;
  }
  return { rise, set };
}
