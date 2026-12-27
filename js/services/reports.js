/**
 * js/services/reports.js
 * Menyusun laporan dari data yang tersimpan.
 *
 * Tiga jenis laporan:
 * - accounts : ringkasan per akun untuk periode terpilih
 * - daily    : total harian semua akun
 * - content  : sebaran konten per status dan jenis
 *
 * Angka kosong ditulis "—" dan tidak dihitung sebagai 0.
 */

import {
  groupByAccount,
  summarize,
  rangeForDays,
  formatNumber,
  formatPercent,
  formatDelta,
} from './analytics.js';

export const REPORT_TYPES = [
  { value: 'accounts', label: 'Ringkasan per akun' },
  { value: 'daily', label: 'Total harian' },
  { value: 'content', label: 'Sebaran konten' },
];

const ACCOUNT_COLUMNS = [
  { key: 'name', label: 'Akun' },
  { key: 'platform', label: 'Platform' },
  { key: 'followers', label: 'Followers', align: 'num' },
  { key: 'growth', label: 'Pertumbuhan', align: 'num' },
  { key: 'reach', label: 'Reach', align: 'num' },
  { key: 'engagement', label: 'Engagement', align: 'num' },
  { key: 'rate', label: 'Engagement rate', align: 'num' },
  { key: 'days', label: 'Hari ada data', align: 'num' },
];

const DAILY_COLUMNS = [
  { key: 'date', label: 'Tanggal' },
  { key: 'accounts', label: 'Akun', align: 'num' },
  { key: 'followers', label: 'Followers', align: 'num' },
  { key: 'reach', label: 'Reach', align: 'num' },
  { key: 'impressions', label: 'Impressions', align: 'num' },
  { key: 'likes', label: 'Likes', align: 'num' },
  { key: 'comments', label: 'Komentar', align: 'num' },
  { key: 'shares', label: 'Shares', align: 'num' },
  { key: 'saves', label: 'Saves', align: 'num' },
];

const CONTENT_COLUMNS = [
  { key: 'group', label: 'Kelompok' },
  { key: 'value', label: 'Nilai' },
  { key: 'count', label: 'Jumlah', align: 'num' },
];

/**
 * Bangun laporan.
 * @param {{type: string, days: number, accounts: object[], metricsRows: object[], content: object[]}} input
 */
export function buildReport({ type, days, accounts, metricsRows, content }) {
  const range = rangeForDays(days);
  const grouped = groupByAccount(metricsRows);
  const periodLabel = `${range.start} sampai ${range.end}`;

  if (type === 'daily') {
    const byDate = new Map();
    for (const row of metricsRows) {
      if (row.date < range.start || row.date > range.end) continue;
      const entry = byDate.get(row.date) || {
        date: row.date,
        accounts: new Set(),
        followers: 0,
        reach: 0,
        impressions: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        saves: 0,
      };
      entry.accounts.add(row.accountId);
      entry.followers += Number(row.followers) || 0;
      entry.reach += Number(row.reach) || 0;
      entry.impressions += Number(row.impressions) || 0;
      entry.likes += Number(row.likes) || 0;
      entry.comments += Number(row.comments) || 0;
      entry.shares += Number(row.shares) || 0;
      entry.saves += Number(row.saves) || 0;
      byDate.set(row.date, entry);
    }

    const rows = [...byDate.values()]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((entry) => ({
        date: entry.date,
        accounts: entry.accounts.size,
        followers: formatNumber(entry.followers),
        reach: formatNumber(entry.reach),
        impressions: formatNumber(entry.impressions),
        likes: formatNumber(entry.likes),
        comments: formatNumber(entry.comments),
        shares: formatNumber(entry.shares),
        saves: formatNumber(entry.saves),
      }));

    const totals = summarize(grouped, range);
    return {
      title: 'Total harian',
      subtitle: periodLabel,
      columns: DAILY_COLUMNS,
      rows,
      empty: 'Belum ada metrik pada periode ini.',
      summary: [
        ['Hari dengan data', String(rows.length)],
        ['Followers terakhir', totals.available.followers ? formatNumber(totals.followers) : '—'],
        ['Engagement', totals.available.engagement ? formatNumber(totals.engagement) : '—'],
        ['Engagement rate', formatPercent(totals.engagementRate)],
      ],
      csvName: `laporan-harian-${range.start}-${range.end}.csv`,
    };
  }

  if (type === 'content') {
    const statusCount = new Map();
    const typeCount = new Map();
    const periodContent = content.filter((item) => {
      const stamp = item.scheduledAt || item.createdAt || '';
      return stamp >= range.start && stamp <= `${range.end}T23:59`;
    });

    periodContent.forEach((item) => {
      statusCount.set(item.status || 'tanpa status', (statusCount.get(item.status || 'tanpa status') || 0) + 1);
      typeCount.set(item.type || 'tanpa jenis', (typeCount.get(item.type || 'tanpa jenis') || 0) + 1);
    });

    const rows = [];
    [...statusCount.entries()].sort((a, b) => b[1] - a[1]).forEach(([value, count]) => {
      rows.push({ group: 'Status', value, count });
    });
    [...typeCount.entries()].sort((a, b) => b[1] - a[1]).forEach(([value, count]) => {
      rows.push({ group: 'Jenis', value, count });
    });

    return {
      title: 'Sebaran konten',
      subtitle: periodLabel,
      columns: CONTENT_COLUMNS,
      rows,
      empty: 'Belum ada konten pada periode ini.',
      summary: [
        ['Total konten', String(periodContent.length)],
        ['Status berbeda', String(statusCount.size)],
        ['Jenis berbeda', String(typeCount.size)],
      ],
      csvName: `laporan-konten-${range.start}-${range.end}.csv`,
    };
  }

  // accounts (bawaan)
  const rows = accounts.map((account) => {
    const single = { [account.id]: grouped[account.id] || [] };
    const totals = summarize(single, range);
    const daysWithData = (grouped[account.id] || []).filter(
      (row) => row.date >= range.start && row.date <= range.end
    ).length;

    return {
      name: account.displayName || account.handle || '(tanpa nama)',
      platform: account.platform,
      followers: totals.available.followers ? formatNumber(totals.followers) : '—',
      growth: totals.available.followers ? formatDelta(totals.growth) : '—',
      reach: totals.available.reach ? formatNumber(totals.reach) : '—',
      engagement: totals.available.engagement ? formatNumber(totals.engagement) : '—',
      rate: formatPercent(totals.engagementRate),
      days: String(daysWithData),
    };
  });

  const totals = summarize(grouped, range);

  return {
    title: 'Ringkasan per akun',
    subtitle: periodLabel,
    columns: ACCOUNT_COLUMNS,
    rows,
    empty: 'Belum ada akun. Tambahkan akun lebih dulu.',
    summary: [
      ['Jumlah akun', String(accounts.length)],
      ['Akun dengan data', String(totals.accountsWithData)],
      ['Followers total', totals.available.followers ? formatNumber(totals.followers) : '—'],
      ['Pertumbuhan', totals.available.followers ? formatDelta(totals.growth) : '—'],
      ['Engagement rate', formatPercent(totals.engagementRate)],
    ],
    csvName: `laporan-akun-${range.start}-${range.end}.csv`,
  };
}
