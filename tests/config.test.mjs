import test from 'node:test';
import assert from 'node:assert/strict';
import { SPOT, TIMEZONE, CACHE_KEY, CACHE_TTL_MS, WINDOW_START_HOUR, WINDOW_END_HOUR, BEST_WINDOW_HOURS, FORECAST_DAYS } from '../www/js/config.js';

test('pinned spec constants', () => {
  assert.equal(SPOT.lat, -2.680302);
  assert.equal(SPOT.lon, 118.873480);
  assert.equal(SPOT.name, 'Titik Mamuju');
  assert.equal(TIMEZONE, 'Asia/Makassar');
  assert.equal(CACHE_KEY, 'ronco-fishing:tides');
  assert.equal(CACHE_TTL_MS, 86400000);
  assert.equal(WINDOW_START_HOUR, 5);
  assert.equal(WINDOW_END_HOUR, 20);
  assert.equal(BEST_WINDOW_HOURS, 3);
  assert.equal(FORECAST_DAYS, 7);
});
