import { SPOT } from './config.js';
import { fetchTides, toWita, groupByWitaDay, currentLevel } from './tides.js';
import { moonPhase } from './moon.js';
import { scoreDay, canScore } from './activity.js';
import { loadCache, saveCache, isStale } from './storage.js';

const DAY_MS = 86400000;
const MOON_NAMES = {
  'bulan-baru': 'Bulan Baru',
  'bulan-sabit-meningkat': 'Sabit Meningkat',
  'bulan-separuh-pertama': 'Separuh Pertama',
  'bulan-cembung-meningkat': 'Cembung Meningkat',
  'bulan-purnama': 'Bulan Purnama',
  'bulan-cembung-menurun': 'Cembung Menurun',
  'bulan-separuh-akhir': 'Separuh Akhir',
  'bulan-sabit-menurun': 'Sabit Menurun'
};

const app = document.getElementById('app');
const statusBar = document.getElementById('status');
const state = { data: null, tab: 'tides', saved: false };

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function card(title) {
  const section = el('section', 'card');
  section.appendChild(el('h2', '', title));
  return section;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function sourceNote() {
  return state.data.source === 'open-waters'
    ? `Sumber: Open Waters — stasiun ${state.data.station?.name ?? 'terdekat'}, ` +
      `${Math.round(state.data.station?.distanceKm ?? 0)} km (CC BY 4.0). Perkiraan, bukan jaminan tangkapan.`
    : 'Sumber: Open-Meteo Marine (CC BY 4.0). Perkiraan, bukan jaminan tangkapan.';
}

function renderStatus() {
  let now = document.getElementById('now');
  if (!now) {
    now = el('div', 'small');
    now.id = 'now';
    statusBar.insertBefore(now, document.getElementById('refresh'));
  }
  if (!state.data || !state.data.samples?.length) {
    now.textContent = state.data ? 'Status air tidak tersedia' : 'Menunggu data';
    return;
  }
  const current = currentLevel(state.data.samples, Date.now());
  now.textContent = `Air ${current.trend === 'rising' ? 'naik' : 'surut'} · ${current.levelM.toFixed(2)} m`;
}

function chartSvg(samples, extremes) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 320 130');
  svg.setAttribute('class', 'chart');
  svg.setAttribute('role', 'img');
  const view = samples.slice(0, 24);
  if (view.length < 2) {
    const t = document.createElementNS(ns, 'text');
    t.setAttribute('x', '160');
    t.setAttribute('y', '65');
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('fill', '#a9c2d6');
    t.textContent = 'Grafik tidak tersedia';
    svg.appendChild(t);
    return svg;
  }
  const levels = view.map((s) => s.levelM);
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const span = max - min || 1;
  const x = (i) => 10 + (i / (view.length - 1)) * 300;
  const y = (v) => 115 - ((v - min) / span) * 95;

  const line = document.createElementNS(ns, 'polyline');
  line.setAttribute('points', view.map((s, i) => `${x(i).toFixed(1)},${y(s.levelM).toFixed(1)}`).join(' '));
  line.setAttribute('class', 'chart-line');
  svg.appendChild(line);

  for (const e of extremes) {
    const idx = view.findIndex((s) => Math.abs(s.epochMs - e.epochMs) <= 3600000);
    if (idx < 0) continue;
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', x(idx).toFixed(1));
    dot.setAttribute('cy', y(view[idx].levelM).toFixed(1));
    dot.setAttribute('r', '4');
    dot.setAttribute('class', `chart-dot ${e.type}`);
    svg.appendChild(dot);
  }
  return svg;
}

function renderTides() {
  const { samples, extremes } = state.data;

  const summary = card('Pasang Surut Hari Ini');
  if (samples.length) {
    const current = currentLevel(samples, Date.now());
    summary.appendChild(el('div', 'big', current.trend === 'rising' ? 'Air naik' : 'Air surut'));
    summary.appendChild(el('div', 'muted', `Tinggi ${current.levelM.toFixed(2)} m di atas datum stasiun`));
  } else {
    summary.appendChild(el('div', 'muted', 'Tinggi air tidak tersedia pada sumber cadangan.'));
  }
  const now = Date.now();
  for (const [type, label] of [['high', 'Pasang berikutnya'], ['low', 'Surut berikutnya']]) {
    const next = extremes.find((e) => e.type === type && e.epochMs > now);
    const row = el('div', 'row');
    row.appendChild(el('span', '', label));
    row.appendChild(el('strong', '', next ? `${toWita(next.epochMs).timeLabel} WITA · ${next.levelM.toFixed(2)} m` : '—'));
    summary.appendChild(row);
  }
  app.appendChild(summary);

  const graph = card('Grafik 24 jam');
  graph.appendChild(chartSvg(samples, extremes));
  app.appendChild(graph);

  const list = card('Jadwal 7 hari');
  for (const group of groupByWitaDay(extremes).slice(0, 7)) {
    const row = el('div', 'row');
    const left = el('div');
    left.appendChild(el('div', 'day', toWita(group.extremes[0].epochMs).dateLabel));
    row.appendChild(left);
    const right = el('div');
    for (const e of group.extremes) {
      right.appendChild(el('span', `badge ${e.type}`,
        `${e.type === 'high' ? 'Pasang' : 'Surut'} ${toWita(e.epochMs).timeLabel} · ${e.levelM.toFixed(2)} m`));
    }
    row.appendChild(right);
    list.appendChild(row);
  }
  app.appendChild(list);

  const source = state.data.source === 'open-waters'
    ? `Sumber: Open Waters — stasiun ${state.data.station?.name ?? 'terdekat'}, ` +
      `${Math.round(state.data.station?.distanceKm ?? 0)} km (CC BY 4.0)`
    : 'Sumber: Open-Meteo Marine (CC BY 4.0)';
  const note = el('div', 'hint', `${source} · Perkiraan, bukan jaminan tangkapan.`);
  app.appendChild(note);
}

function category(score) {
  if (score >= 68) return 'Tinggi';
  if (score >= 42) return 'Sedang';
  return 'Rendah';
}

function renderActivity() {
  if (!canScore(state.data)) {
    const unavailable = card('Aktivitas Ikan');
    unavailable.appendChild(el('div', 'banner', 'Aktivitas tidak tersedia pada sumber cadangan.'));
    app.appendChild(unavailable);
    app.appendChild(el('div', 'hint', sourceNote()));
    return;
  }
  const result = scoreDay({
    samples: state.data.samples,
    extremes: state.data.extremes,
    lat: SPOT.lat,
    lon: SPOT.lon,
    nowMs: Date.now()
  });

  const headline = card('Suasana mancing sekarang');
  const score = el('div', 'score');
  score.appendChild(el('span', 'value', String(result.headline)));
  score.appendChild(el('span', 'muted', `/ 100 · ${category(result.headline)}`));
  headline.appendChild(score);
  headline.appendChild(el('div', 'hint', 'Perkiraan, bukan jaminan tangkapan.'));
  app.appendChild(headline);

  const best = card('3 jam terbaik hari ini');
  best.appendChild(el('div', 'big', `${pad(result.bestWindow.startHour)}.00–${pad(result.bestWindow.endHour)}.59 WITA`));
  best.appendChild(el('div', 'muted', `Skor rata-rata ${Math.round(result.bestWindow.avgScore)} / 100`));
  const reasons = new Set();
  for (let h = result.bestWindow.startHour; h <= result.bestWindow.endHour; h++) {
    reasons.add(result.hourly[h].reason);
  }
  for (const reason of reasons) best.appendChild(el('div', 'small', `• ${reason}`));
  app.appendChild(best);

  const hourly = card('Per jam');
  for (const h of result.hourly.filter((entry) => !entry.hidden)) {
    const row = el('div', 'hour-row');
    row.appendChild(el('span', '', `${pad(h.hour)}.00`));
    const track = el('div', 'bar-track');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${h.score}%`;
    track.appendChild(fill);
    row.appendChild(track);
    row.appendChild(el('strong', '', String(h.score)));
    row.appendChild(el('div', 'reason', h.reason));
    hourly.appendChild(row);
  }
  hourly.appendChild(el('div', 'hint', 'Perkiraan, bukan jaminan tangkapan.'));
  app.appendChild(hourly);
  app.appendChild(el('div', 'hint', sourceNote()));
}

function renderMoon() {
  const now = new Date();
  const phase = moonPhase(now);
  const main = card('Fase bulan hari ini');
  main.appendChild(el('div', 'big', MOON_NAMES[phase.nameId] ?? phase.nameId));
  main.appendChild(el('div', 'muted', `Iluminasi ${Math.round(phase.illumination * 100)}% · umur ${phase.ageDays.toFixed(1)} hari`));
  app.appendChild(main);

  const week = card('Fase 7 hari ke depan');
  const grid = el('div', 'moon-grid');
  for (let i = 0; i < 7; i++) {
    const day = new Date(now.valueOf() + i * DAY_MS);
    const p = moonPhase(day);
    const cell = el('div', 'moon-day');
    cell.appendChild(el('strong', '', `${Math.round(p.illumination * 100)}%`));
    cell.appendChild(el('span', '', MOON_NAMES[p.nameId]?.replace('Bulan ', '') ?? p.nameId));
    grid.appendChild(cell);
  }
  week.appendChild(grid);
  app.appendChild(week);
  app.appendChild(el('div', 'hint', sourceNote()));
}

function render() {
  app.replaceChildren();
  renderStatus();
  if (!state.data) {
    renderEmpty();
    return;
  }
  if (state.saved) {
    app.appendChild(el('div', 'banner info', 'Data tersimpan dari perangkat. Tekan Perbarui untuk data terbaru.'));
  }
  if (state.tab === 'tides') renderTides();
  else if (state.tab === 'activity') renderActivity();
  else renderMoon();
}

function renderEmpty() {
  app.replaceChildren();
  app.appendChild(el('div', 'banner', 'Data kedaluwarsa — hubungkan internet lalu perbarui'));
  const retry = el('button', '', 'Coba lagi');
  retry.addEventListener('click', () => load(true));
  app.appendChild(retry);
  renderStatus();
}

async function load(force = false) {
  const cached = loadCache();
  if (!force && cached && !isStale(cached)) {
    state.data = cached;
    state.saved = true;
    render();
    return;
  }
  app.replaceChildren();
  app.appendChild(el('p', 'loading', 'Memuat data pasang surut…'));
  renderStatus();
  try {
    state.data = await fetchTides();
    saveCache(state.data);
    state.saved = false;
    render();
  } catch {
    state.data = null;
    renderEmpty();
  }
}

document.querySelectorAll('.tabs button').forEach((button) => {
  button.addEventListener('click', () => {
    state.tab = button.dataset.tab;
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b === button));
    render();
  });
});

document.getElementById('refresh').addEventListener('click', () => load(true));

load();
