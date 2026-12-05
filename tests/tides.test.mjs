import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOpenMeteo, deriveExtremes, groupByWitaDay, toWita, parseOpenWaters, currentLevel, fetchTides } from '../www/js/tides.js';

const omFixture = {
  hourly: {
    time: ['2026-12-06T08:00', '2026-12-06T09:00', '2026-12-06T10:00'],
    sea_level_height_msl: [0.11, 0.10, 0.20]
  }
};

test('Open-Meteo UTC strings without Z are parsed as UTC', () => {
  const { samples } = parseOpenMeteo(omFixture);
  assert.equal(samples[0].epochMs, Date.parse('2026-12-06T08:00:00Z'));
  assert.equal(samples[2].levelM, 0.20);
});

test('a four-turning-point day keeps all four extremes', () => {
  const samples = Array.from({ length: 25 }, (_, h) => ({
    epochMs: Date.parse('2026-12-06T00:00:00Z') + h * 3600000,
    levelM: Math.sin((h / 24) * 4 * Math.PI)
  }));
  const ex = deriveExtremes(samples);
  assert.equal(ex.length, 4);
  assert.deepEqual(ex.map(e => e.type), ['high', 'low', 'high', 'low']);
});

test('extremes are grouped by WITA date', () => {
  const ex = [
    { epochMs: Date.parse('2026-12-05T16:00:00Z'), type: 'high', levelM: 1 },
    { epochMs: Date.parse('2026-12-05T18:00:00Z'), type: 'low', levelM: 0 }
  ];
  const groups = groupByWitaDay(ex);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].dateKey, '2026-12-06');
  assert.equal(groups[0].extremes.length, 2);
});

test('UTC instant is displayed in WITA', () => {
  const r = toWita(Date.parse('2026-12-06T02:24:23Z'));
  assert.equal(r.dateKey, '2026-12-06');
  assert.equal(r.timeLabel, '10:24');
});

test('current level reports trend', () => {
  const samples = [
    { epochMs: 1000, levelM: 0.5 },
    { epochMs: 2000, levelM: 0.8 }
  ];
  assert.deepEqual(currentLevel(samples, 1500), { levelM: 0.65, trend: 'rising' });
});

test('fetchTides falls back to labeled Open Waters when Open-Meteo fails', async () => {
  const ow = {
    station: { name: 'Bajor', distance: 274.8 },
    extremes: [{ time: '2026-12-06T02:24:23Z', level: 0.58, high: false, low: true }]
  };
  const stub = async (url) => {
    if (String(url).includes('marine-api')) throw new Error('offline');
    return { ok: true, json: async () => ow };
  };
  const r = await fetchTides({ fetchImpl: stub, nowMs: Date.parse('2026-12-05T00:00:00Z') });
  assert.equal(r.source, 'open-waters');
  assert.equal(r.station.name, 'Bajor');
  assert.equal(r.station.distanceKm, 274.8);
  assert.equal(r.extremes[0].type, 'low');
});

test('fetchTides requests yesterday so today starts at 00:00 WITA', async () => {
  let captured = '';
  const stub = async (url) => {
    captured = String(url);
    return { ok: true, json: async () => omFixture };
  };
  await fetchTides({ fetchImpl: stub, nowMs: Date.parse('2026-12-05T00:00:00Z') });
  assert.ok(captured.includes('past_days=1'));
  assert.ok(captured.includes('forecast_days=7'));
});
