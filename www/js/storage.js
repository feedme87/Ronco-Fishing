import { CACHE_KEY, CACHE_TTL_MS } from './config.js';

export function loadCache(storage = localStorage) {
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveCache(data, storage = localStorage) {
  storage.setItem(CACHE_KEY, JSON.stringify(data));
}

export function isStale(data, nowMs = Date.now()) {
  if (!data || !Number.isFinite(data.fetchedAt)) return true;
  return nowMs - data.fetchedAt > CACHE_TTL_MS;
}
