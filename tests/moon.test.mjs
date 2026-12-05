import test from 'node:test';
import assert from 'node:assert/strict';
import { moonPhase, moonPosition, moonTimes } from '../www/js/moon.js';
import { SPOT } from '../www/js/config.js';

test('total solar eclipse 2024-04-08 18:21 UTC is new moon', () => {
  const r = moonPhase(new Date('2024-04-08T18:21:00Z'));
  assert.ok(Math.min(r.phase, 1 - r.phase) < 0.03);
  assert.ok(r.illumination < 0.03);
  assert.equal(r.nameId, 'bulan-baru');
});

test('total lunar eclipse 2025-03-14 06:55 UTC is full moon', () => {
  const r = moonPhase(new Date('2025-03-14T06:55:00Z'));
  assert.ok(Math.abs(r.phase - 0.5) < 0.03);
  assert.ok(r.illumination > 0.97);
  assert.equal(r.nameId, 'bulan-purnama');
});

test('moon geometry at the spot is finite and rise/set exist', () => {
  const t = new Date('2026-12-05T00:00:00Z');
  const p = moonPosition(t, SPOT.lat, SPOT.lon);
  assert.ok(Number.isFinite(p.altitudeDeg));
  assert.ok(p.altitudeDeg >= -90 && p.altitudeDeg <= 90);
  const times = moonTimes(t, SPOT.lat, SPOT.lon);
  assert.ok(times.rise instanceof Date);
  assert.ok(times.set instanceof Date);
});
