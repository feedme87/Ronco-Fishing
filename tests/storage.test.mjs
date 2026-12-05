import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCache, saveCache, isStale } from '../www/js/storage.js';
import { CACHE_TTL_MS } from '../www/js/config.js';

function fakeStorage() {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
}

test('cache round-trips through localStorage-compatible storage', () => {
  const s = fakeStorage();
  const data = { source: 'open-meteo', fetchedAt: 1000, extremes: [] };
  saveCache(data, s);
  assert.deepEqual(loadCache(s), data);
});

test('cache is fresh at exactly the TTL and stale one millisecond later', () => {
  const data = { fetchedAt: 1000 };
  assert.equal(isStale(data, 1000 + CACHE_TTL_MS), false);
  assert.equal(isStale(data, 1001 + CACHE_TTL_MS), true);
});
