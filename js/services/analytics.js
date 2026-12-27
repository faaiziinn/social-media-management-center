/**
 * js/services/analytics.js
 * Perhitungan statistik dari metrik harian.
 *
 * Aturan penting:
 * - Nilai yang tidak ada di data menjadi `null`, bukan 0.
 * - Engagement = like + komentar + bagikan + simpan.
 * - Engagement rate = engagement / reach, atau / impressions bila reach kosong.
 * - Jika penyebut kosong, engagement rate = null dan UI menampilkan "—".
 *
 * Dokumen: docs/02-data-model.md (Definisi metrik)
 */

/** Tanggal hari ini dalam format YYYY-MM-DD. */
export function todayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

/** Geser tanggal ISO sejumlah hari (negatif ke belakang). */
export function shiftDate(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

/** Rentang tanggal untuk N hari terakhir, termasuk hari ini. */
export function rangeForDays(days, endDate = todayIso()) {
  const span = Math.max(1, Number(days) || 1);
  return { start: shiftDate(endDate, -(span - 1)), end: endDate };
}

const toNumber = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const SNAPSHOT_FIELDS = ['followers', 'following', 'postCount'];
const SUM_FIELDS = ['views', 'reach', 'impressions', 'likes', 'comments', 'shares', 'saves'];

/** Kelompokkan baris metrik per accountId, urut tanggal naik. */
export function groupByAccount(rows) {
  const grouped = {};
  for (const row of rows) {
    if (!row?.accountId) continue;
    (grouped[row.accountId] ||= []).push(row);
  }
  for (const accountId of Object.keys(grouped)) {
    grouped[accountId].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }
  return grouped;
}

/** Baris metrik terakhir untuk satu akun, atau null. */
export function latestSnapshot(rows = []) {
  if (!rows.length) return null;
  return [...rows].sort((a, b) => String(a.date).localeCompare(String(b.date))).at(-1) || null;
}

/**
 * Ringkas metrik untuk rentang tanggal.
 * @param {Record<string, object[]>} metricsByAccount hasil groupByAccount
 * @param {{start: string, end: string}} range
 */
export function summarize(metricsByAccount, range) {
  const result = {
    hasData: false,
    accountsWithData: 0,
    available: {},      // field -> apakah ada nilai
    followers: 0,
    following: 0,
    postCount: 0,
    growth: 0,
    views: 0,
    reach: 0,
    impressions: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    engagement: 0,
    engagementRate: null,
    growthByAccount: [],
  };

  let reachTotal = 0;
  let impressionsTotal = 0;

  for (const [accountId, rows] of Object.entries(metricsByAccount)) {
    const inRange = rows.filter((row) => row.date >= range.start && row.date <= range.end);
    if (!inRange.length) continue;

    result.hasData = true;
    result.accountsWithData += 1;

    const first = inRange[0];
    const last = inRange[inRange.length - 1];

    for (const key of SNAPSHOT_FIELDS) {
      const value = toNumber(last[key]);
      if (value === null) continue;
      result.available[key] = true;
      if (key === 'postCount') result.postCount += value;
      else result[key] += value;
    }

    const firstFollowers = toNumber(first.followers);
    const lastFollowers = toNumber(last.followers);
    if (firstFollowers !== null && lastFollowers !== null) {
      const delta = lastFollowers - firstFollowers;
      result.growth += delta;
      result.growthByAccount.push({ accountId, delta });
    }

    for (const key of SUM_FIELDS) {
      const sum = inRange.reduce((total, row) => total + (toNumber(row[key]) ?? 0), 0);
      if (sum !== 0 || inRange.some((row) => toNumber(row[key]) !== null)) result.available[key] = true;
      if (key === 'reach') reachTotal += sum;
      if (key === 'impressions') impressionsTotal += sum;
      if (key in result) result[key] += sum;
    }
  }

  result.engagement = result.likes + result.comments + result.shares + result.saves;
  if (result.engagement > 0) result.available.engagement = true;

  const denominator = reachTotal > 0 ? reachTotal : impressionsTotal > 0 ? impressionsTotal : null;
  if (denominator) {
    result.engagementRate = (result.engagement / denominator) * 100;
    result.available.engagementRate = true;
  }

  return result;
}

/**
 * Seri followers untuk grafik: nilai terakhir per hari dalam rentang,
 * diisi ke depan bila hari itu tidak ada input.
 */
export function followerSeries(metricsByAccount, range, maxBuckets = 14) {
  const days = [];
  for (let date = range.start; date <= range.end; date = shiftDate(date, 1)) days.push(date);

  // Batasi jumlah batang agar grafik tetap terbaca di ponsel.
  const step = Math.max(1, Math.ceil(days.length / maxBuckets));
  const buckets = days.filter((_, index) => index % step === 0);
  // Pastikan hari terakhir selalu ikut, agar data terbaru tidak hilang dari grafik.
  if (buckets.at(-1) !== days.at(-1)) buckets.push(days.at(-1));

  const totalsByDate = {};
  for (const rows of Object.values(metricsByAccount)) {
    for (const row of rows) {
      const value = toNumber(row.followers);
      if (value === null) continue;
      totalsByDate[row.date] = (totalsByDate[row.date] || 0) + value;
    }
  }

  const sortedDates = Object.keys(totalsByDate).sort();
  const series = buckets.map((date) => {
    const exact = totalsByDate[date];
    if (exact !== undefined) return { date, value: exact };
    // Pakai nilai terakhir sebelum tanggal ini.
    const previous = sortedDates.filter((d) => d <= date).at(-1);
    return { date, value: previous ? totalsByDate[previous] : null };
  });

  // Buang titik kosong di awal agar grafik mulai dari data pertama.
  while (series.length > 1 && series[0].value === null) series.shift();

  const values = series.map((point) => point.value).filter((value) => value !== null);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 0;

  return series.map((point) => {
    if (point.value === null) return { ...point, height: 0 };
    const span = max - min;
    // Semua nilai sama: tampilkan batang penuh agar terlihat ada data.
    const height = span === 0 ? 60 : 12 + ((point.value - min) / span) * 88;
    return { ...point, height };
  });
}

/**
 * Persentase pertumbuhan follower dalam rentang.
 * Null bila follower awal tidak ada atau 0.
 */
export function growthPercent(metricsByAccount, range) {
  let first = 0;
  let last = 0;
  let hasBase = false;

  for (const rows of Object.values(metricsByAccount)) {
    const inRange = rows.filter((row) => row.date >= range.start && row.date <= range.end);
    if (!inRange.length) continue;
    const startValue = toNumber(inRange[0].followers);
    const endValue = toNumber(inRange[inRange.length - 1].followers);
    if (startValue === null || endValue === null) continue;
    if (startValue > 0) hasBase = true;
    first += startValue;
    last += endValue;
  }

  if (!hasBase || first === 0) return null;
  return ((last - first) / first) * 100;
}

/**
 * Ringkasan per platform: followers, reach, engagement, rate, pertumbuhan.
 * Platform yang tidak punya metrik tetap muncul dengan nilai kosong.
 */
export function byPlatform(accounts, metricsByAccount, range) {
  const groups = new Map();

  for (const account of accounts) {
    const platform = account.platform || 'lainnya';
    if (!groups.has(platform)) {
      groups.set(platform, { platform, accountIds: [], accounts: 0 });
    }
    const group = groups.get(platform);
    group.accountIds.push(account.id);
    group.accounts += 1;
  }

  const rows = [];
  for (const group of groups.values()) {
    const subset = {};
    group.accountIds.forEach((id) => {
      if (metricsByAccount[id]) subset[id] = metricsByAccount[id];
    });
    const totals = summarize(subset, range);
    rows.push({
      platform: group.platform,
      accounts: group.accounts,
      followers: totals.available.followers ? totals.followers : null,
      growth: totals.available.followers ? totals.growth : null,
      reach: totals.available.reach ? totals.reach : null,
      impressions: totals.available.impressions ? totals.impressions : null,
      engagement: totals.available.engagement ? totals.engagement : null,
      engagementRate: totals.engagementRate,
      growthPercent: growthPercent(subset, range),
    });
  }

  return rows.sort((a, b) => (b.followers ?? -1) - (a.followers ?? -1));
}

/**
 * Total semua akun per tanggal dalam rentang.
 * Hanya tanggal yang punya data yang dikembalikan.
 */
export function dailyTotals(metricsByAccount, range) {
  const map = new Map();
  for (const rows of Object.values(metricsByAccount)) {
    for (const row of rows) {
      if (row.date < range.start || row.date > range.end) continue;
      const entry = map.get(row.date) || { date: row.date, followers: 0, reach: 0, engagement: 0, accounts: 0 };
      entry.followers += toNumber(row.followers) ?? 0;
      entry.reach += toNumber(row.reach) ?? 0;
      entry.engagement += (toNumber(row.likes) ?? 0) + (toNumber(row.comments) ?? 0) + (toNumber(row.shares) ?? 0) + (toNumber(row.saves) ?? 0);
      entry.accounts += 1;
      map.set(row.date, entry);
    }
  }
  return [...map.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

/**
 * Deteksi hari dengan penurunan engagement lebih dari 30% dibanding hari sebelumnya.
 * Perubahan kecil tidak dilaporkan agar tidak berisik.
 */
export function detectAnomalies(series, thresholdPercent = 30) {
  const anomalies = [];
  for (let i = 1; i < series.length; i++) {
    const previous = series[i - 1].engagement;
    const current = series[i].engagement;
    if (previous <= 0) continue;
    const change = ((current - previous) / previous) * 100;
    if (change <= -thresholdPercent) {
      anomalies.push({ date: series[i].date, change, previous, current });
    }
  }
  return anomalies;
}

/** Format angka untuk tampilan. Null menjadi "—". */
export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('id-ID').format(Math.round(value));
}

/** Format persen satu desimal. Null menjadi "—". */
export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${value.toFixed(1)}%`;
}

/** Format selisih dengan tanda + atau −. */
export function formatDelta(value) {
  if (value === null || value === undefined) return '—';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(value)))}`;
}
