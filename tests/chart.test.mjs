import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR_TICKS, samplesForWitaDay, chartPoints, witaDayKeys, dayTabLabel } from '../www/js/chart.js';

const start = Date.parse('2026-12-05T16:00:00Z'); // 2026-12-06 00:00 WITA
const samples = Array.from({ length: 48 }, (_, h) => ({
  epochMs: start + h * 3600000,
  levelM: Math.sin(h / 4)
}));

test('hour ticks avoid overlapping labels', () => {
  assert.deepEqual(HOUR_TICKS, [0, 3, 6, 9, 12, 15, 18, 21]);
});

test('samples are selected by WITA date, not UTC date', () => {
  const day = samplesForWitaDay(samples, '2026-12-06');
  assert.equal(day.length, 24);
  assert.equal(day[0].hour, 0);
  assert.equal(day[0].epochMs, start);
  assert.equal(day[23].hour, 23);
  assert.equal(samplesForWitaDay(samples, '2026-12-05').length, 0);
});

test('chartPoints returns 24 hourly points, day extremes and y-range', () => {
  const ex = [{ epochMs: start + 3 * 3600000, type: 'high', levelM: 1 }];
  const r = chartPoints(samples, ex, '2026-12-06');
  assert.equal(r.hourly.length, 24);
  assert.equal(r.extremes.length, 1);
  assert.ok(r.min <= Math.min(...samples.map(s => s.levelM)));
  assert.ok(r.max >= Math.max(...samples.map(s => s.levelM)));
});

test('available WITA days are unique, sorted and capped', () => {
  assert.deepEqual(witaDayKeys(samples, [], 7), ['2026-12-06', '2026-12-07']);
  assert.equal(witaDayKeys(samples, [], 1).length, 1);
});

test('witaDayKeys starts from the given day and falls back on a stale cache', () => {
  const withPast = [{ epochMs: start - 24 * 3600000, levelM: 0 }, ...samples];
  assert.deepEqual(witaDayKeys(withPast, [], 7, '2026-12-06'), ['2026-12-06', '2026-12-07']);
  assert.deepEqual(witaDayKeys(withPast, [], 2, '2026-12-10'), ['2026-12-06', '2026-12-07']);
});

test('day tab labels are fixed Indonesian strings', () => {
  assert.equal(dayTabLabel(0), 'Hari ini');
  assert.equal(dayTabLabel(1), 'Besok');
  assert.equal(dayTabLabel(2), 'Besok lusa');
  assert.equal(dayTabLabel(3), '+3 hari');
  assert.equal(dayTabLabel(6), '+6 hari');
});
