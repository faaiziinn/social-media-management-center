/**
 * js/modules/dashboard.js
 * Dashboard: kartu KPI dan grafik followers dari metrik harian yang tersimpan.
 *
 * Angka berasal dari IndexedDB (store metricsDaily) milik akun pengguna.
 * Bila tidak ada data, nilai tampil "—", bukan 0.
 * Perhitungan ada di js/services/analytics.js.
 */

import { accountsRepo, metricsDailyRepo } from '../db/repositories.js';
import { FEATURES } from '../../config/app-config.js';
import {
  groupByAccount,
  summarize,
  followerSeries,
  rangeForDays,
  formatNumber,
  formatPercent,
  formatDelta,
} from '../services/analytics.js';

const PERIOD_LABELS = { 1: 'hari ini', 7: '7 hari terakhir', 30: '30 hari terakhir', 90: '90 hari terakhir' };

let periodDays = 30;
let lastSummary = null;

/** Definisi kartu KPI. `value` menerima ringkasan dan daftar akun. */
const STATS = [
  { label: 'Akun', hint: () => 'total akun terdaftar', value: (s, accounts) => formatNumber(accounts.length) },
  { label: 'Followers', hint: (p) => `terakhir, ${p}`, value: (s) => (s.available.followers ? formatNumber(s.followers) : '—') },
  { label: 'Following', hint: (p) => `terakhir, ${p}`, value: (s) => (s.available.following ? formatNumber(s.following) : '—') },
  { label: 'Postingan', hint: (p) => `terakhir, ${p}`, value: (s) => (s.available.postCount ? formatNumber(s.postCount) : '—') },
  { label: 'Views', hint: (p) => p, value: (s) => (s.available.views ? formatNumber(s.views) : '—') },
  { label: 'Reach', hint: (p) => p, value: (s) => (s.available.reach ? formatNumber(s.reach) : '—') },
  { label: 'Impressions', hint: (p) => p, value: (s) => (s.available.impressions ? formatNumber(s.impressions) : '—') },
  { label: 'Engagement', hint: () => 'like + komentar + bagikan + simpan', value: (s) => (s.available.engagement ? formatNumber(s.engagement) : '—') },
  { label: 'Engagement rate', hint: () => 'engagement / reach', value: (s) => formatPercent(s.engagementRate) },
  { label: 'Likes', hint: (p) => p, value: (s) => (s.available.likes ? formatNumber(s.likes) : '—') },
  { label: 'Komentar', hint: (p) => p, value: (s) => (s.available.comments ? formatNumber(s.comments) : '—') },
  { label: 'Shares', hint: (p) => p, value: (s) => (s.available.shares ? formatNumber(s.shares) : '—') },
  { label: 'Saves', hint: (p) => p, value: (s) => (s.available.saves ? formatNumber(s.saves) : '—') },
  { label: 'Pertumbuhan followers', hint: (p) => p, value: (s) => (s.available.followers ? formatDelta(s.growth) : '—') },
];

const els = {};

/* -------------------------------------------------------------- render */

function renderStats(summary, accounts) {
  if (!els.statGrid) return;
  const periodLabel = PERIOD_LABELS[periodDays] || `${periodDays} hari`;

  const fragment = document.createDocumentFragment();
  for (const stat of STATS) {
    const card = document.createElement('article');
    card.className = 'stat-card';

    const labelEl = document.createElement('p');
    labelEl.className = 'stat-label';
    labelEl.textContent = stat.label;

    const value = stat.value(summary, accounts);
    const valueEl = document.createElement('p');
    valueEl.className = 'stat-value';
    if (value === '—') valueEl.classList.add('is-empty');
    valueEl.textContent = value;
    if (summary.accountsWithData === 0 && stat.label !== 'Akun') valueEl.setAttribute('aria-label', 'Belum ada data');

    const hintEl = document.createElement('p');
    hintEl.className = 'stat-hint';
    hintEl.textContent = stat.hint(periodLabel);

    card.append(labelEl, valueEl, hintEl);
    fragment.appendChild(card);
  }

  els.statGrid.replaceChildren(fragment);
}

function renderChart(summary, grouped, accounts) {
  if (!els.chart) return;
  const range = rangeForDays(periodDays);
  const series = accounts.length ? followerSeries(grouped, range) : [];
  const hasValues = series.some((point) => point.value !== null);

  if (els.chartBadge) {
    els.chartBadge.textContent = hasValues ? `${series.length} titik` : 'Belum ada data';
    els.chartBadge.className = `badge ${hasValues ? 'badge-ok' : 'badge-neutral'}`;
  }

  if (!hasValues) {
    els.chart.replaceChildren();
    if (els.chartCaption) {
      els.chartCaption.textContent = accounts.length
        ? 'Belum ada metrik followers pada periode ini. Isi lewat tombol Input metrik di halaman Akun.'
        : 'Tambahkan akun dan isi metrik untuk melihat grafik.';
    }
    return;
  }

  const bars = series.map((point) => {
    const bar = document.createElement('span');
    bar.style.setProperty('--h', `${Math.max(4, Math.round(point.height))}%`);
    bar.title = `${point.date}: ${formatNumber(point.value)} follower`;
    return bar;
  });
  els.chart.replaceChildren(...bars);

  if (els.chartCaption) {
    const first = series.find((point) => point.value !== null);
    const last = [...series].reverse().find((point) => point.value !== null);
    els.chartCaption.textContent = `Followers total semua akun, ${first?.date || range.start} sampai ${last?.date || range.end}.`;
    void summary;
  }
}

function toggleEmpty(accounts) {
  if (!els.empty) return;
  els.empty.hidden = accounts.length > 0;
}

function renderPeriodButtons() {
  document.querySelectorAll('#period-modes [data-period]').forEach((button) => {
    button.setAttribute('aria-checked', String(Number(button.dataset.period) === periodDays));
  });
}

/* ---------------------------------------------------------------- muat */

export async function refreshDashboard() {
  try {
    const [accounts, metricsRows] = await Promise.all([accountsRepo.list(), metricsDailyRepo.list()]);
    const grouped = groupByAccount(metricsRows);
    const range = rangeForDays(periodDays);
    const summary = summarize(grouped, range);
    lastSummary = summary;

    renderStats(summary, accounts);
    renderChart(summary, grouped, accounts);
    toggleEmpty(accounts);
  } catch (error) {
    console.error('[dashboard] Gagal memuat data:', error);
    if (els.statGrid) {
      const notice = document.createElement('p');
      notice.className = 'small text-danger';
      notice.textContent = 'Gagal memuat data dari database.';
      els.statGrid.replaceChildren(notice);
    }
  }
}

/* ------------------------------------------------ pemeriksaan sistem */

function makeItem(label, ok, detail) {
  const li = document.createElement('li');
  li.className = `checklist-item ${ok ? 'is-ok' : 'is-missing'}`;

  const icon = document.createElement('span');
  icon.className = 'checklist-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = ok ? '✓' : '×';

  const labelEl = document.createElement('span');
  labelEl.className = 'checklist-label';
  labelEl.textContent = label;

  const detailEl = document.createElement('span');
  detailEl.className = 'checklist-detail';
  detailEl.textContent = detail;

  li.append(icon, labelEl, detailEl);
  return li;
}

async function renderSystemStatus() {
  const list = document.getElementById('capability-list');
  if (!list) return;

  const checks = [];
  const has = (key, scope = window) => key in scope;

  checks.push(makeItem('Penyimpanan lokal', has('indexedDB'), has('indexedDB') ? 'IndexedDB siap' : 'tidak didukung'));
  checks.push(makeItem('Service worker', has('serviceWorker', navigator), has('serviceWorker', navigator) ? 'aktif' : 'tidak didukung'));
  checks.push(makeItem('Koneksi API platform', false, 'Fase 7'));

  if (navigator.storage?.estimate) {
    try {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      const mb = (value) => `${(value / 1024 / 1024).toFixed(1)} MB`;
      checks.push(makeItem('Ruang penyimpanan', quota > 0, quota > 0 ? `${mb(usage)} dari ${mb(quota)}` : 'tidak terbaca'));
    } catch (error) {
      checks.push(makeItem('Ruang penyimpanan', false, 'tidak terbaca'));
    }
  }

  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  checks.push(makeItem('Mode aplikasi', true, standalone ? 'terpasang' : 'tab browser'));

  list.replaceChildren(...checks);
}

/* ---------------------------------------------------------------- init */

export function initDashboard() {
  els.statGrid = document.getElementById('stat-grid');
  els.chart = document.getElementById('follower-chart');
  els.chartBadge = document.getElementById('chart-badge');
  els.chartCaption = document.getElementById('follower-chart-caption');
  els.empty = document.getElementById('dashboard-empty');

  document.getElementById('period-modes')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-period]');
    if (!button) return;
    const value = Number(button.dataset.period);
    if (!Number.isFinite(value) || value <= 0) return;
    periodDays = value;
    renderPeriodButtons();
    refreshDashboard();
  });

  // Perbarui saat data akun atau metrik berubah, dan saat kembali ke dashboard.
  document.addEventListener('data:accounts-changed', () => refreshDashboard());
  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'overview') refreshDashboard();
  });

  renderPeriodButtons();
  refreshDashboard();
  renderSystemStatus();
}

/** Ringkasan fitur untuk halaman Pengaturan. */
export function renderFeatureList(listElement) {
  if (!listElement) return;
  const labels = {
    router: 'Navigasi antar halaman (router)',
    database: 'Database lokal (IndexedDB)',
    analytics: 'Analitik & grafik',
    ai: 'Fitur AI',
    apiConnectors: 'Koneksi API platform',
    backup: 'Backup & restore',
    reports: 'Laporan',
  };

  const rows = Object.entries(FEATURES).map(([key, active]) => {
    const li = document.createElement('li');
    li.className = `checklist-item ${active ? 'is-ok' : 'is-pending'}`;

    const icon = document.createElement('span');
    icon.className = 'checklist-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = active ? '✓' : '·';

    const label = document.createElement('span');
    label.className = 'checklist-label';
    label.textContent = labels[key] || key;

    const detail = document.createElement('span');
    detail.className = 'checklist-detail';
    detail.textContent = active ? 'aktif' : 'belum aktif';

    li.append(icon, label, detail);
    return li;
  });

  listElement.replaceChildren(...rows);
}

export { lastSummary };
