import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreHour, scoreDay, canScore } from '../www/js/activity.js';

test('scoreHour is always an integer in 0..100', () => {
  for (let h = 0; h < 24; h++) {
    const s = scoreHour({ hour: h, trend: h % 2 ? 'rising' : 'falling', illumination: 0.7, altitudeDeg: 60, nearMoonEvent: false });
    assert.ok(Number.isInteger(s) && s >= 0 && s <= 100);
  }
});

test('bestWindow is a contiguous three-hour block inside 05:00-20:00 with the top average', () => {
  const start = Date.parse('2026-12-06T00:00:00Z');
  const samples = Array.from({ length: 25 }, (_, h) => ({ epochMs: start + h * 3600000, levelM: Math.sin(h / 4) }));
  const r = scoreDay({ samples, extremes: [], lat: -2.680302, lon: 118.873480, nowMs: start });
  assert.ok(r.bestWindow.startHour >= 5);
  assert.ok(r.bestWindow.endHour <= 20);
  assert.equal(r.bestWindow.endHour - r.bestWindow.startHour + 1, 3);
  const all = [];
  for (let h = 5; h <= 18; h++) {
    const avg = [0, 1, 2].reduce((sum, i) => sum + r.hourly[h + i].score, 0) / 3;
    all.push({ h, avg });
  }
  const top = Math.max(...all.map(a => a.avg));
  assert.ok(Math.abs(r.bestWindow.avgScore - top) < 1e-9);
});

test('headline is the score of the current WITA hour', () => {
  const start = Date.parse('2026-12-06T00:00:00Z');
  const samples = Array.from({ length: 25 }, (_, h) => ({ epochMs: start + h * 3600000, levelM: Math.sin(h / 4) }));
  const nowMs = Date.parse('2026-12-06T02:00:00Z'); // 10:00 WITA
  const r = scoreDay({ samples, extremes: [], lat: -2.680302, lon: 118.873480, nowMs });
  assert.equal(r.headline, r.hourly.find(h => h.hour === 10).score);
});

test('scoreDay does not borrow early hours from the next WITA day', () => {
  const samples = Array.from({ length: 168 }, (_, i) => ({
    epochMs: Date.parse('2026-12-06T00:00:00Z') + i * 3600000,
    levelM: Math.sin(i / 4)
  }));
  const nowMs = Date.parse('2026-12-06T06:00:00Z'); // 14:00 WITA on 2026-12-06
  const r = scoreDay({ samples, extremes: [], lat: -2.680302, lon: 118.873480, nowMs });
  assert.equal(r.hourly[5].epochMs, samples[0].epochMs);
  assert.notEqual(r.hourly[5].epochMs, Date.parse('2026-12-06T21:00:00Z'));
});

test('canScore rejects fallback data that has no tide samples', () => {
  assert.equal(canScore({ samples: [] }), false);
  assert.equal(canScore({ samples: [{ epochMs: 1, levelM: 0 }] }), true);
});

test('hourly reasons are human-readable Indonesian strings', () => {
  const start = Date.parse('2026-12-06T00:00:00Z');
  const samples = Array.from({ length: 25 }, (_, h) => ({ epochMs: start + h * 3600000, levelM: Math.sin(h / 4) }));
  const r = scoreDay({ samples, extremes: [], lat: -2.680302, lon: 118.873480, nowMs: start });
  assert.ok(r.hourly.every(h => typeof h.reason === 'string' && h.reason.length > 3));
});
