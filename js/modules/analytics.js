/**
 * js/modules/analytics.js
 * Halaman Analitik: ringkasan, grafik followers, perbandingan platform,
 * tabel per akun, dan deteksi penurunan engagement.
 *
 * Semua angka dihitung dari store metricsDaily dan accounts.
 * Bila data tidak ada, nilai tampil "—" dan tabel kosong diberi keterangan.
 */

import { accountsRepo, metricsDailyRepo, contentRepo } from '../db/repositories.js';
import { getPlatform } from '../../config/platforms.js';
import {
  groupByAccount,
  summarize,
  followerSeries,
  rangeForDays,
  formatNumber,
  formatPercent,
  formatDelta,
  growthPercent,
  byPlatform,
  dailyTotals,
  detectAnomalies,
} from '../services/analytics.js';

const state = { days: 30 };

const els = {};

/* -------------------------------------------------------------- bantuan */

function card(label, value, hint) {
  const wrapper = document.createElement('article');
  wrapper.className = 'stat-card';

  const labelEl = document.createElement('p');
  labelEl.className = 'stat-label';
  labelEl.textContent = label;

  const valueEl = document.createElement('p');
  valueEl.className = 'stat-value';
  if (value === '—') valueEl.classList.add('is-empty');
  valueEl.textContent = value;

  const hintEl = document.createElement('p');
  hintEl.className = 'stat-hint';
  hintEl.textContent = hint;

  wrapper.append(labelEl, valueEl, hintEl);
  return wrapper;
}

function table(columns, rows, emptyText) {
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'muted small';
    p.textContent = emptyText;
    return p;
  }

  const wrap = document.createElement('div');
  wrap.className = 'table-wrap';
  const el = document.createElement('table');
  el.className = 'table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  columns.forEach((column) => {
    const th = document.createElement('th');
    th.textContent = column.label;
    if (column.align === 'num') th.className = 'num';
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);

  const tbody = document.createElement('tbody');
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    columns.forEach((column) => {
      const td = document.createElement('td');
      td.textContent = row[column.key] ?? '—';
      if (column.align === 'num') td.className = 'num';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  el.append(thead, tbody);
  wrap.appendChild(el);
  return wrap;
}

/* --------------------------------------------------------------- render */

async function render() {
  const range = rangeForDays(state.days);
  const [accounts, metricsRows, content] = await Promise.all([
    accountsRepo.list(),
    metricsDailyRepo.list(),
    contentRepo.list(),
  ]);

  const grouped = groupByAccount(metricsRows);
  const totals = summarize(grouped, range);
  const growth = growthPercent(grouped, range);

  /* --- kartu ringkasan --- */
  if (els.kpis) {
    els.kpis.replaceChildren(
      card('Followers', totals.available.followers ? formatNumber(totals.followers) : '—', 'nilai terakhir dalam periode'),
      card('Pertumbuhan', totals.available.followers ? formatDelta(totals.growth) : '—', 'selisih follower awal dan akhir'),
      card('Pertumbuhan %', growth === null ? '—' : `${growth >= 0 ? '+' : '−'}${Math.abs(growth).toFixed(1)}%`, 'dibanding follower awal'),
      card('Reach', totals.available.reach ? formatNumber(totals.reach) : '—', 'jumlah seluruh periode'),
      card('Impressions', totals.available.impressions ? formatNumber(totals.impressions) : '—', 'jumlah seluruh periode'),
      card('Engagement', totals.available.engagement ? formatNumber(totals.engagement) : '—', 'like + komentar + bagikan + simpan'),
      card('Engagement rate', formatPercent(totals.engagementRate), 'engagement / reach'),
      card('Akun dengan data', String(totals.accountsWithData), `dari ${accounts.length} akun`)
    );
  }

  /* --- grafik followers --- */
  if (els.chart) {
    const series = accounts.length ? followerSeries(grouped, range) : [];
    const hasValues = series.some((point) => point.value !== null);
    if (!hasValues) {
      els.chart.replaceChildren();
      els.chartCaption.textContent = 'Belum ada metrik followers pada periode ini.';
    } else {
      els.chart.replaceChildren(
        ...series.map((point) => {
          const bar = document.createElement('span');
          bar.style.setProperty('--h', `${Math.max(4, Math.round(point.height))}%`);
          bar.title = `${point.date}: ${formatNumber(point.value)}`;
          return bar;
        })
      );
      const first = series.find((point) => point.value !== null);
      const last = [...series].reverse().find((point) => point.value !== null);
      els.chartCaption.textContent = `Followers total, ${first?.date} sampai ${last?.date}.`;
    }
  }

  /* --- tabel per akun --- */
  if (els.accounts) {
    const rows = accounts.map((account) => {
      const single = { [account.id]: grouped[account.id] || [] };
      const totalsAccount = summarize(single, range);
      return {
        name: account.displayName || account.handle || '(tanpa nama)',
        platform: getPlatform(account.platform)?.name || account.platform,
        followers: totalsAccount.available.followers ? formatNumber(totalsAccount.followers) : '—',
        growth: totalsAccount.available.followers ? formatDelta(totalsAccount.growth) : '—',
        reach: totalsAccount.available.reach ? formatNumber(totalsAccount.reach) : '—',
        engagement: totalsAccount.available.engagement ? formatNumber(totalsAccount.engagement) : '—',
        rate: formatPercent(totalsAccount.engagementRate),
      };
    });

    els.accounts.replaceChildren(
      table(
        [
          { key: 'name', label: 'Akun' },
          { key: 'platform', label: 'Platform' },
          { key: 'followers', label: 'Followers', align: 'num' },
          { key: 'growth', label: 'Pertumbuhan', align: 'num' },
          { key: 'reach', label: 'Reach', align: 'num' },
          { key: 'engagement', label: 'Engagement', align: 'num' },
          { key: 'rate', label: 'Rate', align: 'num' },
        ],
        rows,
        'Belum ada akun. Tambahkan akun di menu Akun.'
      )
    );
  }

  /* --- tabel per platform --- */
  if (els.platform) {
    const rows = byPlatform(accounts, grouped, range).map((row) => ({
      platform: getPlatform(row.platform)?.name || row.platform,
      accounts: String(row.accounts),
      followers: row.followers === null ? '—' : formatNumber(row.followers),
      growth: row.growth === null ? '—' : formatDelta(row.growth),
      reach: row.reach === null ? '—' : formatNumber(row.reach),
      engagement: row.engagement === null ? '—' : formatNumber(row.engagement),
      rate: formatPercent(row.engagementRate),
    }));

    els.platform.replaceChildren(
      table(
        [
          { key: 'platform', label: 'Platform' },
          { key: 'accounts', label: 'Akun', align: 'num' },
          { key: 'followers', label: 'Followers', align: 'num' },
          { key: 'growth', label: 'Pertumbuhan', align: 'num' },
          { key: 'reach', label: 'Reach', align: 'num' },
          { key: 'engagement', label: 'Engagement', align: 'num' },
          { key: 'rate', label: 'Rate', align: 'num' },
        ],
        rows,
        'Belum ada data platform.'
      )
    );
  }

  /* --- anomali --- */
  if (els.anomalies) {
    const anomalies = detectAnomalies(dailyTotals(grouped, range));
    if (!anomalies.length) {
      const p = document.createElement('p');
      p.className = 'muted small';
      p.textContent = 'Tidak ada penurunan engagement lebih dari 30% pada periode ini.';
      els.anomalies.replaceChildren(p);
    } else {
      els.anomalies.replaceChildren(
        ...anomalies.map((item) => {
          const row = document.createElement('div');
          row.className = 'agenda-row';
          const when = document.createElement('span');
          when.className = 'agenda-when';
          when.textContent = item.date;
          const text = document.createElement('span');
          text.className = 'agenda-title';
          text.textContent = `Engagement turun ${Math.abs(item.change).toFixed(0)}% (${item.previous} → ${item.current}).`;
          const badge = document.createElement('span');
          badge.className = 'badge badge-warn';
          badge.textContent = 'Perhatian';
          row.append(when, text, badge);
          return row;
        })
      );
    }
  }

  /* --- sebaran konten --- */
  if (els.content) {
    const byStatus = new Map();
    content.forEach((item) => {
      byStatus.set(item.status || 'tanpa status', (byStatus.get(item.status || 'tanpa status') || 0) + 1);
    });
    const rows = [...byStatus.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([status, count]) => ({ status, count: String(count) }));

    els.content.replaceChildren(
      table(
        [
          { key: 'status', label: 'Status konten' },
          { key: 'count', label: 'Jumlah', align: 'num' },
        ],
        rows,
        'Belum ada konten.'
      )
    );
  }
}

/* ---------------------------------------------------------------- init */

export function initAnalytics() {
  els.kpis = document.getElementById('analytics-kpis');
  els.chart = document.getElementById('analytics-chart');
  els.chartCaption = document.getElementById('analytics-chart-caption');
  els.accounts = document.getElementById('analytics-accounts');
  els.platform = document.getElementById('analytics-platform');
  els.anomalies = document.getElementById('analytics-anomalies');
  els.content = document.getElementById('analytics-content');

  document.getElementById('analytics-period')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-days]');
    if (!button) return;
    state.days = Number(button.dataset.days);
    document.querySelectorAll('#analytics-period [data-days]').forEach((item) => {
      item.setAttribute('aria-checked', String(Number(item.dataset.days) === state.days));
    });
    render();
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'analytics') render();
  });
  document.addEventListener('data:accounts-changed', () => render());

  render();
}
