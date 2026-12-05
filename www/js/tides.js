import { SPOT, TIMEZONE, OPEN_METEO_URL, OPEN_WATERS_URL, USER_AGENT, FORECAST_DAYS } from './config.js';

const partsFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});
const labelFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short'
});

function partsAt(epochMs) {
  const parts = partsFormatter.formatToParts(new Date(epochMs));
  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute')
  };
}

export function toWita(epochMs) {
  const p = partsAt(epochMs);
  return {
    dateKey: `${p.year}-${p.month}-${p.day}`,
    dateLabel: labelFormatter.format(new Date(epochMs)),
    timeLabel: `${p.hour}:${p.minute}`
  };
}

export function parseOpenMeteo(json) {
  const times = json?.hourly?.time ?? [];
  const levels = json?.hourly?.sea_level_height_msl ?? [];
  const samples = [];
  for (let i = 0; i < times.length; i++) {
    const iso = times[i].endsWith('Z') ? times[i] : `${times[i]}Z`;
    const epochMs = Date.parse(iso);
    if (Number.isFinite(epochMs) && Number.isFinite(levels[i])) {
      samples.push({ epochMs, levelM: levels[i] });
    }
  }
  return { samples };
}

export function deriveExtremes(samples) {
  const out = [];
  for (let i = 1; i < samples.length - 1; i++) {
    const p = samples[i - 1];
    const c = samples[i];
    const n = samples[i + 1];
    const isHigh = c.levelM > p.levelM && c.levelM > n.levelM;
    const isLow = c.levelM < p.levelM && c.levelM < n.levelM;
    if (!isHigh && !isLow) continue;

    const denom = p.levelM - 2 * c.levelM + n.levelM;
    const spread = p.levelM - n.levelM;
    const d = denom === 0 ? 0 : 0.5 * spread / denom;
    const interval = c.epochMs - p.epochMs;
    out.push({
      epochMs: Math.round(c.epochMs + d * interval),
      type: isHigh ? 'high' : 'low',
      levelM: Math.round((c.levelM - 0.25 * spread * d) * 1000) / 1000
    });
  }
  return out;
}

export function groupByWitaDay(extremes) {
  const groups = [];
  for (const e of extremes) {
    const dateKey = toWita(e.epochMs).dateKey;
    let group = groups.find((g) => g.dateKey === dateKey);
    if (!group) {
      group = { dateKey, extremes: [] };
      groups.push(group);
    }
    group.extremes.push(e);
  }
  return groups;
}

export function parseOpenWaters(json) {
  const station = {
    name: json?.station?.name ?? 'Stasiun terdekat',
    distanceKm: json?.station?.distance ?? json?.distance ?? null
  };
  const extremes = (json?.extremes ?? []).map((e) => ({
    epochMs: Date.parse(e.time),
    type: e.high ? 'high' : 'low',
    levelM: e.level
  }));
  return { station, extremes };
}

export function currentLevel(samples, nowMs) {
  if (!samples.length) return { levelM: 0, trend: 'rising' };
  if (nowMs <= samples[0].epochMs) {
    const rising = samples.length > 1 && samples[1].levelM >= samples[0].levelM;
    return { levelM: samples[0].levelM, trend: rising ? 'rising' : 'falling' };
  }
  for (let i = 1; i < samples.length; i++) {
    if (nowMs <= samples[i].epochMs) {
      const a = samples[i - 1];
      const b = samples[i];
      const f = (nowMs - a.epochMs) / (b.epochMs - a.epochMs);
      return {
        levelM: Math.round((a.levelM * (1 - f) + b.levelM * f) * 1000) / 1000,
        trend: b.levelM >= a.levelM ? 'rising' : 'falling'
      };
    }
  }
  const last = samples[samples.length - 1];
  const prev = samples[samples.length - 2] ?? last;
  return { levelM: last.levelM, trend: last.levelM >= prev.levelM ? 'rising' : 'falling' };
}

export async function fetchTides({ fetchImpl = fetch, nowMs = Date.now() } = {}) {
  const omUrl = `${OPEN_METEO_URL}?latitude=${SPOT.lat}&longitude=${SPOT.lon}` +
    `&hourly=sea_level_height_msl&forecast_days=${FORECAST_DAYS}&past_days=1`;
  try {
    const res = await fetchImpl(omUrl);
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const { samples } = parseOpenMeteo(await res.json());
    if (!samples.length) throw new Error('Open-Meteo returned no samples');
    return {
      source: 'open-meteo',
      station: null,
      samples,
      extremes: deriveExtremes(samples),
      fetchedAt: nowMs
    };
  } catch {
    const endMs = nowMs + FORECAST_DAYS * 86400000;
    const owUrl = `${OPEN_WATERS_URL}?latitude=${SPOT.lat}&longitude=${SPOT.lon}` +
      `&start=${encodeURIComponent(new Date(nowMs).toISOString())}` +
      `&end=${encodeURIComponent(new Date(endMs).toISOString())}`;
    const res = await fetchImpl(owUrl, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Open Waters ${res.status}`);
    const parsed = parseOpenWaters(await res.json());
    return {
      source: 'open-waters',
      station: parsed.station,
      samples: [],
      extremes: parsed.extremes,
      fetchedAt: nowMs
    };
  }
}
