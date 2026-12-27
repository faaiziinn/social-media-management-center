/**
 * js/modules/audience.js
 * Halaman Audiens.
 *
 * Yang dapat dihitung dari data lokal:
 * - jumlah follower per platform dan per grup
 * - pertumbuhan follower
 * - engagement rate per platform
 *
 * Yang TIDAK dapat dihitung tanpa API platform resmi:
 * - demografi (usia, jenis kelamin, kota)
 * - waktu aktif audiens
 * - retensi penonton
 *
 * Kartu untuk data yang tidak tersedia ditandai jelas. Tidak ada angka karangan.
 */

import { accountsRepo, metricsDailyRepo, groupsRepo } from '../db/repositories.js';
import { getPlatform } from '../../config/platforms.js';
import {
  groupByAccount,
  summarize,
  rangeForDays,
  formatNumber,
  formatPercent,
  formatDelta,
  growthPercent,
  byPlatform,
} from '../services/analytics.js';

const state = { days: 30 };
const els = {};

/** Kartu untuk data yang butuh API platform. */
function unavailableCard(title, reason) {
  const card = document.createElement('article');
  card.className = 'stat-card is-unavailable';

  const label = document.createElement('p');
  label.className = 'stat-label';
  label.textContent = title;

  const value = document.createElement('p');
  value.className = 'stat-value is-empty';
  value.textContent = '—';

  const hint = document.createElement('p');
  hint.className = 'stat-hint';
  hint.textContent = reason;

  const badge = document.createElement('span');
  badge.className = 'badge badge-warn';
  badge.textContent = 'Butuh API';

  card.append(label, value, hint, badge);
  return card;
}

function barRow(label, value, max, detail) {
  const row = document.createElement('div');
  row.className = 'hbar-row';

  const name = document.createElement('span');
  name.className = 'hbar-label';
  name.textContent = label;

  const track = document.createElement('span');
  track.className = 'hbar-track';
  const fill = document.createElement('span');
  fill.className = 'hbar-fill';
  const ratio = max > 0 ? Math.round((value / max) * 100) : 0;
  fill.style.width = `${Math.max(2, ratio)}%`;
  track.appendChild(fill);

  const amount = document.createElement('span');
  amount.className = 'hbar-value';
  amount.textContent = detail;

  row.append(name, track, amount);
  return row;
}

async function render() {
  const range = rangeForDays(state.days);
  const [accounts, metricsRows, groups] = await Promise.all([
    accountsRepo.list(),
    metricsDailyRepo.list(),
    groupsRepo.list(),
  ]);

  const grouped = groupByAccount(metricsRows);
  const totals = summarize(grouped, range);
  const growth = growthPercent(grouped, range);

  /* --- ringkasan --- */
  if (els.summary) {
    const card = (label, value, hint) => {
      const wrapper = document.createElement('article');
      wrapper.className = 'stat-card';
      const labelEl = document.createElement('p');
      labelEl.className = 'stat-label';
      labelEl.textContent = label;
      const valueEl = document.createElement('p');
      valueEl.className = `stat-value${value === '—' ? ' is-empty' : ''}`;
      valueEl.textContent = value;
      const hintEl = document.createElement('p');
      hintEl.className = 'stat-hint';
      hintEl.textContent = hint;
      wrapper.append(labelEl, valueEl, hintEl);
      return wrapper;
    };

    els.summary.replaceChildren(
      card('Total followers', totals.available.followers ? formatNumber(totals.followers) : '—', 'semua akun, nilai terakhir'),
      card('Pertumbuhan', totals.available.followers ? formatDelta(totals.growth) : '—', 'follower awal vs akhir'),
      card('Pertumbuhan %', growth === null ? '—' : `${growth >= 0 ? '+' : '−'}${Math.abs(growth).toFixed(1)}%`, 'periode terpilih'),
      card('Engagement rate', formatPercent(totals.engagementRate), 'engagement / reach')
    );
  }

  /* --- per platform --- */
  if (els.platform) {
    const rows = byPlatform(accounts, grouped, range);
    if (!rows.length) {
      const p = document.createElement('p');
      p.className = 'muted small';
      p.textContent = 'Belum ada akun.';
      els.platform.replaceChildren(p);
    } else {
      const max = Math.max(...rows.map((row) => row.followers ?? 0), 1);
      els.platform.replaceChildren(
        ...rows.map((row) =>
          barRow(
            getPlatform(row.platform)?.name || row.platform,
            row.followers ?? 0,
            max,
            row.followers === null ? 'belum ada data' : formatNumber(row.followers)
          )
        )
      );
    }
  }

  /* --- per grup --- */
  if (els.groups) {
    const buckets = [...groups.map((group) => ({ id: group.id, name: group.name })), { id: null, name: 'Tanpa grup' }];
    const rows = buckets.map((bucket) => {
      const ids = accounts.filter((account) => (bucket.id ? account.groupId === bucket.id : !account.groupId)).map((account) => account.id);
      const subset = {};
      ids.forEach((id) => {
        if (grouped[id]) subset[id] = grouped[id];
      });
      const totalsGroup = summarize(subset, range);
      return {
        name: bucket.name,
        accounts: ids.length,
        followers: totalsGroup.available.followers ? totalsGroup.followers : null,
      };
    }).filter((row) => row.accounts > 0);

    if (!rows.length) {
      const p = document.createElement('p');
      p.className = 'muted small';
      p.textContent = 'Belum ada grup dengan akun.';
      els.groups.replaceChildren(p);
    } else {
      const max = Math.max(...rows.map((row) => row.followers ?? 0), 1);
      els.groups.replaceChildren(
        ...rows.map((row) =>
          barRow(
            `${row.name} (${row.accounts} akun)`,
            row.followers ?? 0,
            max,
            row.followers === null ? 'belum ada data' : formatNumber(row.followers)
          )
        )
      );
    }
  }

  /* --- data yang butuh API --- */
  if (els.unavailable) {
    els.unavailable.replaceChildren(
      unavailableCard('Demografi audiens', 'Usia, jenis kelamin, dan kota memerlukan insight API platform.'),
      unavailableCard('Waktu aktif audiens', 'Jam aktif audiens hanya tersedia dari API platform resmi.'),
      unavailableCard('Retensi & preferensi konten', 'Retensi penonton dan preferensi konten memerlukan data per konten dari API.')
    );
  }
}

export function initAudience() {
  els.summary = document.getElementById('audience-summary');
  els.platform = document.getElementById('audience-platform');
  els.groups = document.getElementById('audience-groups');
  els.unavailable = document.getElementById('audience-unavailable');

  document.getElementById('audience-period')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-days]');
    if (!button) return;
    state.days = Number(button.dataset.days);
    document.querySelectorAll('#audience-period [data-days]').forEach((item) => {
      item.setAttribute('aria-checked', String(Number(item.dataset.days) === state.days));
    });
    render();
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'audience') render();
  });
  document.addEventListener('data:accounts-changed', () => render());

  render();
}
