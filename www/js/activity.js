import { TIMEZONE, WINDOW_START_HOUR, WINDOW_END_HOUR, BEST_WINDOW_HOURS } from './config.js';
import { moonPhase, moonPosition, moonTimes } from './moon.js';
import { currentLevel, toWita } from './tides.js';

const HOUR_MS = 3600000;
const hourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE,
  hour: '2-digit',
  hourCycle: 'h23'
});

function witaHour(epochMs) {
  return Number(hourFormatter.format(new Date(epochMs)));
}

export function canScore({ samples = [] }) {
  return samples.length > 0;
}

export function scoreHour({ hour, trend, illumination, altitudeDeg, nearMoonEvent }) {
  let score = 50;
  score += trend === 'rising' ? 12 : 6;
  score += 15 * Math.abs(2 * illumination - 1);
  score += 12 * Math.max(0, (Math.abs(altitudeDeg) - 45) / 45);
  if (nearMoonEvent) score += 10;
  if ((hour >= 5 && hour <= 7) || (hour >= 16 && hour <= 19)) score += 10;
  if (hour < WINDOW_START_HOUR || hour > WINDOW_END_HOUR) score -= 25;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function reasonFor({ hour, trend, illumination, altitudeDeg, nearMoonEvent, extremeNear }) {
  if (extremeNear) return 'Air mulai berbalik arus';
  if (nearMoonEvent) return 'Bulan terbit atau terbenam';
  if (Math.abs(altitudeDeg) >= 60) return altitudeDeg >= 0 ? 'Bulan tinggi di langit' : 'Bulan di bawah kaki';
  if (illumination < 0.2 || illumination > 0.8) return 'Bulan baru atau purnama';
  if (trend === 'rising') return 'Air sedang naik';
  if (hour >= 5 && hour <= 7) return 'Pagi hari';
  if (hour >= 16 && hour <= 19) return 'Menjelang senja';
  return 'Air sedang surut';
}

export function scoreDay({ samples, extremes = [], lat, lon, nowMs }) {
  const dateKey = toWita(nowMs).dateKey;
  const todaysSamples = samples.filter((s) => toWita(s.epochMs).dateKey === dateKey);
  const fallback = todaysSamples[0] ?? samples[0] ?? { epochMs: nowMs, levelM: 0 };
  const byHour = [];

  for (let hour = 0; hour < 24; hour++) {
    const sample = todaysSamples.find((s) => witaHour(s.epochMs) === hour) ?? fallback;
    const epochMs = sample.epochMs;
    const date = new Date(epochMs);
    const phase = moonPhase(date);
    const position = moonPosition(date, lat, lon);
    const moonTimesForDay = moonTimes(date, lat, lon);
    const nearMoonEvent = [moonTimesForDay.rise, moonTimesForDay.set].some(
      (t) => t && Math.abs(t.valueOf() - epochMs) <= HOUR_MS
    );
    const extremeNear = extremes.some((e) => Math.abs(e.epochMs - epochMs) <= HOUR_MS);
    const trend = currentLevel(samples, epochMs).trend;

    byHour[hour] = {
      hour,
      epochMs,
      hidden: hour < WINDOW_START_HOUR || hour > WINDOW_END_HOUR,
      score: scoreHour({
        hour,
        trend,
        illumination: phase.illumination,
        altitudeDeg: position.altitudeDeg,
        nearMoonEvent
      }),
      reason: reasonFor({
        hour,
        trend,
        illumination: phase.illumination,
        altitudeDeg: position.altitudeDeg,
        nearMoonEvent,
        extremeNear
      })
    };
  }

  const hourly = byHour;
  const currentHour = witaHour(nowMs);
  const headlineHour = currentHour >= WINDOW_START_HOUR && currentHour <= WINDOW_END_HOUR
    ? currentHour
    : WINDOW_START_HOUR;

  let bestWindow = {
    startHour: WINDOW_START_HOUR,
    endHour: WINDOW_START_HOUR + BEST_WINDOW_HOURS - 1,
    avgScore: -1
  };
  for (let h = WINDOW_START_HOUR; h + BEST_WINDOW_HOURS - 1 <= WINDOW_END_HOUR; h++) {
    let total = 0;
    for (let i = 0; i < BEST_WINDOW_HOURS; i++) total += byHour[h + i].score;
    const avgScore = total / BEST_WINDOW_HOURS;
    if (avgScore > bestWindow.avgScore) {
      bestWindow = { startHour: h, endHour: h + BEST_WINDOW_HOURS - 1, avgScore };
    }
  }

  return { hourly, headline: byHour[headlineHour].score, bestWindow };
}
