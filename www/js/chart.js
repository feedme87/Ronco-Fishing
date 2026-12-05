import { toWita } from './tides.js';

export const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21];

function witaMeta(sample) {
  const w = toWita(sample.epochMs);
  return { dateKey: w.dateKey, hour: Number(w.timeLabel.slice(0, 2)) };
}

export function samplesForWitaDay(samples, dateKey) {
  const byHour = new Map();
  for (const sample of samples) {
    const meta = witaMeta(sample);
    if (meta.dateKey !== dateKey) continue;
    byHour.set(meta.hour, { epochMs: sample.epochMs, hour: meta.hour, levelM: sample.levelM });
  }
  return [...byHour.values()].sort((a, b) => a.hour - b.hour);
}

export function chartPoints(samples, extremes, dateKey) {
  const hourly = samplesForWitaDay(samples, dateKey);
  const dayExtremes = extremes.filter((e) => toWita(e.epochMs).dateKey === dateKey);
  const levels = hourly.map((h) => h.levelM);
  const rawMin = levels.length ? Math.min(...levels) : 0;
  const rawMax = levels.length ? Math.max(...levels) : 1;
  return { hourly, extremes: dayExtremes, min: rawMin - 0.05, max: rawMax + 0.05 };
}

export function witaDayKeys(samples, extremes, maxDays = 7, fromDateKey = null) {
  const keys = new Set();
  for (const s of samples) keys.add(toWita(s.epochMs).dateKey);
  for (const e of extremes) keys.add(toWita(e.epochMs).dateKey);
  const sorted = [...keys].sort();
  if (!fromDateKey) return sorted.slice(0, maxDays);
  const upcoming = sorted.filter((key) => key >= fromDateKey);
  return (upcoming.length ? upcoming : sorted.slice(-maxDays)).slice(0, maxDays);
}

export function dayTabLabel(index) {
  if (index === 0) return 'Hari ini';
  if (index === 1) return 'Besok';
  if (index === 2) return 'Besok lusa';
  return `+${index} hari`;
}
