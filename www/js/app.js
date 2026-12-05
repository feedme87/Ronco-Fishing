import { SPOT } from './config.js';
import { fetchTides, toWita, groupByWitaDay, currentLevel } from './tides.js';
import { moonPhase } from './moon.js';
import { scoreDay, canScore } from './activity.js';
import { loadCache, saveCache, isStale } from './storage.js';
import { HOUR_TICKS, samplesForWitaDay, chartPoints, witaDayKeys, dayTabLabel } from './chart.js';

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
const state = { data: null, tab: 'tides', saved: false, dayIndex: 0 };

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

function svgNode(ns, tag, attrs, text) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function chartSvg(samples, extremes, dateKey) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 320 160');
  svg.setAttribute('class', 'chart');
  svg.setAttribute('role', 'img');

  if (!samplesForWitaDay(samples, dateKey).length) {
    svg.appendChild(svgNode(ns, 'text',
      { x: 160, y: 80, 'text-anchor': 'middle', class: 'chart-label' },
      'Grafik tidak tersedia untuk hari yang dipilih.'));
    return svg;
  }

  const { hourly, extremes: dayExtremes, min, max } = chartPoints(samples, extremes, dateKey);
  const span = max - min || 1;
  const x = (hour) => 26 + (hour / 23) * 282;
  const y = (level) => 120 - ((level - min) / span) * 100;

  for (const level of [min, (min + max) / 2, max]) {
    svg.appendChild(svgNode(ns, 'line',
      { x1: 26, x2: 308, y1: y(level).toFixed(1), y2: y(level).toFixed(1), class: 'chart-grid' }));
    svg.appendChild(svgNode(ns, 'text',
      { x: 22, y: (y(level) + 3).toFixed(1), 'text-anchor': 'end', class: 'chart-label' },
      level.toFixed(1)));
  }

  svg.appendChild(svgNode(ns, 'polyline', {
    points: hourly.map((h) => `${x(h.hour).toFixed(1)},${y(h.levelM).toFixed(1)}`).join(' '),
    class: 'chart-line'
  }));

  for (const h of hourly) {
    svg.appendChild(svgNode(ns, 'circle', {
      cx: x(h.hour).toFixed(1), cy: y(h.levelM).toFixed(1), r: 1.8, class: 'chart-hour-dot'
    }));
  }

  for (const e of dayExtremes) {
    const hour = Number(toWita(e.epochMs).timeLabel.slice(0, 2));
    const cx = x(hour);
    const cy = y(e.levelM);
    const anchor = hour >= 14 ? 'end' : 'start';
    svg.appendChild(svgNode(ns, 'circle', {
      cx: cx.toFixed(1), cy: cy.toFixed(1), r: 4, class: `chart-dot ${e.type}`
    }));
    svg.appendChild(svgNode(ns, 'text', {
      x: (anchor === 'end' ? cx - 6 : cx + 6).toFixed(1),
      y: (cy - 7).toFixed(1),
      'text-anchor': anchor,
      class: 'chart-peak-label'
    }, `${toWita(e.epochMs).timeLabel} · ${e.levelM.toFixed(2)} m`));
  }

  for (const hour of HOUR_TICKS) {
    svg.appendChild(svgNode(ns, 'text', {
      x: x(hour).toFixed(1), y: 146, 'text-anchor': 'middle', class: 'chart-label'
    }, pad(hour)));
  }
  return svg;
}

function renderTides() {
  const { samples, extremes } = state.data;
  const todayKey = toWita(Date.now()).dateKey;
  const keys = witaDayKeys(samples, extremes, 7, todayKey);

  if (!keys.length) {
    const empty = card('Pasang Surut');
    empty.appendChild(el('div', 'banner', 'Data pasang surut tidak tersedia.'));
    app.appendChild(empty);
    return;
  }

  state.dayIndex = Math.max(0, Math.min(state.dayIndex, keys.length - 1));
  const selectedKey = keys[state.dayIndex];
  const dayExtremes = extremes.filter((e) => toWita(e.epochMs).dateKey === selectedKey);
  const selectedLabel = dayExtremes.length
    ? toWita(dayExtremes[0].epochMs).dateLabel
    : selectedKey;

  const tabs = el('div', 'day-tabs');
  keys.forEach((key, index) => {
    const button = el('button', index === state.dayIndex ? 'active' : '', dayTabLabel(index));
    button.dataset.dayIndex = String(index);
    button.addEventListener('click', () => {
      state.dayIndex = index;
      render();
    });
    tabs.appendChild(button);
  });
  app.appendChild(tabs);

  const summary = card(`Pasang Surut — ${dayTabLabel(state.dayIndex)}`);
  summary.appendChild(el('div', 'muted', selectedLabel));
  const daySamples = samplesForWitaDay(samples, selectedKey);
  if (daySamples.length) {
    const current = currentLevel(daySamples, Date.now());
    const trend = current.trend === 'rising' ? 'naik' : 'surut';
    if (selectedKey === todayKey) {
      summary.appendChild(el('div', 'big', `Air ${trend}`));
      summary.appendChild(el('div', 'muted', `Tinggi ${current.levelM.toFixed(2)} m`));
    } else {
      summary.appendChild(el('div', 'big', `Perkiraan ${pad(daySamples[0].hour)}.00 WITA`));
      summary.appendChild(el('div', 'muted', `Air ${trend} · ${current.levelM.toFixed(2)} m`));
    }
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

  const graph = card(`Grafik per jam — ${selectedLabel}`);
  graph.appendChild(chartSvg(samples, extremes, selectedKey));
  app.appendChild(graph);

  const schedule = card(`Jadwal — ${selectedLabel}`);
  if (dayExtremes.length) {
    for (const e of dayExtremes) {
      const row = el('div', 'row');
      row.appendChild(el('span', '', e.type === 'high' ? 'Pasang' : 'Surut'));
      row.appendChild(el('strong', '', `${toWita(e.epochMs).timeLabel} WITA · ${e.levelM.toFixed(2)} m`));
      schedule.appendChild(row);
    }
  } else {
    schedule.appendChild(el('div', 'muted', 'Tidak ada ekstrem pada hari ini.'));
  }
  app.appendChild(schedule);

  const list = card('Jadwal 7 hari ke depan');
  for (const group of groupByWitaDay(extremes).filter((g) => keys.includes(g.dateKey)).slice(0, 7)) {
    const row = el('div', 'row');
    row.dataset.dayKey = group.dateKey;
    if (group.dateKey === selectedKey) row.classList.add('selected');
    row.addEventListener('click', () => {
      const index = keys.indexOf(group.dateKey);
      if (index >= 0) {
        state.dayIndex = index;
        render();
      }
    });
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

  const note = el('div', 'hint', sourceNote());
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
