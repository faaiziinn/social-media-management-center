/**
 * js/services/notifications.js
 * Notifikasi yang diturunkan dari data nyata di IndexedDB.
 *
 * Setiap notifikasi memakai id tetap (kunci) agar tidak berganda:
 * contoh "schedule:<contentId>:<tanggal>".
 *
 * Jenis notifikasi:
 * - schedule        : konten dijadwalkan hari ini
 * - overdue         : jadwal sudah lewat tetapi status belum terbit
 * - account-error   : akun berstatus bermasalah
 * - metric-missing  : metrik hari ini belum diisi padahal kemarin ada
 * - engagement-drop : engagement 7 hari turun lebih dari 20%
 * - backup-reminder : belum ada backup baru dalam 14 hari
 *
 * Tidak ada notifikasi palsu. Bila data tidak ada, tidak ada notifikasi.
 */

import { notificationsRepo, settingsRepo, contentRepo, accountsRepo, metricsDailyRepo, backupsRepo } from '../db/repositories.js';
import { groupByAccount, summarize, rangeForDays, todayIso } from './analytics.js';

export const NOTIFICATION_RULES = [
  { key: 'schedule', label: 'Konten terjadwal hari ini' },
  { key: 'overdue', label: 'Jadwal terlewat' },
  { key: 'account-error', label: 'Akun bermasalah' },
  { key: 'metric-missing', label: 'Metrik harian belum diisi' },
  { key: 'engagement-drop', label: 'Penurunan engagement' },
  { key: 'backup-reminder', label: 'Pengingat backup' },
];

const PREFS_KEY = 'notificationPrefs';

/** Preferensi notifikasi. Bawaan: semua aktif. */
export async function getPrefs() {
  const stored = await settingsRepo.get(PREFS_KEY, {});
  const prefs = {};
  NOTIFICATION_RULES.forEach((rule) => {
    prefs[rule.key] = stored?.[rule.key] !== false;
  });
  return prefs;
}

export async function setPref(ruleKey, enabled) {
  const prefs = await getPrefs();
  prefs[ruleKey] = Boolean(enabled);
  await settingsRepo.set(PREFS_KEY, prefs);
  return prefs;
}

function datePart(value) {
  return String(value || '').slice(0, 10);
}

/** Buat daftar calon notifikasi dari data saat ini. */
async function collectCandidates() {
  const [content, accounts, metricsRows, backups, prefs] = await Promise.all([
    contentRepo.list(),
    accountsRepo.list(),
    metricsDailyRepo.list(),
    backupsRepo.list(),
    getPrefs(),
  ]);

  const today = todayIso();
  const now = new Date();
  const candidates = [];

  if (prefs.schedule) {
    content
      .filter((item) => datePart(item.scheduledAt) === today && ['scheduled', 'approved', 'in_review'].includes(item.status))
      .forEach((item) => {
        const time = String(item.scheduledAt || '').slice(11, 16);
        candidates.push({
          id: `schedule:${item.id}:${today}`,
          type: 'schedule',
          title: 'Konten terjadwal hari ini',
          body: `${item.title || '(tanpa judul)'}${time ? ` pukul ${time}` : ''}. Publikasi masih manual.`,
          level: 'info',
          link: '#/calendar',
        });
      });
  }

  if (prefs.overdue) {
    content
      .filter((item) => {
        if (item.status !== 'scheduled' || !item.scheduledAt) return false;
        const when = new Date(item.scheduledAt);
        return !Number.isNaN(when.getTime()) && when.getTime() < now.getTime() && datePart(item.scheduledAt) !== today;
      })
      .forEach((item) => {
        candidates.push({
          id: `overdue:${item.id}`,
          type: 'overdue',
          title: 'Jadwal terlewat',
          body: `${item.title || '(tanpa judul)'} dijadwalkan ${datePart(item.scheduledAt)} dan belum ditandai terbit.`,
          level: 'warn',
          link: '#/content',
        });
      });
  }

  if (prefs['account-error']) {
    accounts
      .filter((account) => account.status === 'error')
      .forEach((account) => {
        candidates.push({
          id: `account-error:${account.id}`,
          type: 'account-error',
          title: 'Akun bermasalah',
          body: `${account.displayName || account.handle || 'Akun'} berstatus bermasalah. Periksa koneksi atau ubah statusnya.`,
          level: 'error',
          link: '#/accounts',
        });
      });
  }

  // Metrik: akun yang punya metrik kemarin tetapi belum ada metrik hari ini.
  if (prefs['metric-missing']) {
    const grouped = groupByAccount(metricsRows);
    const yesterday = rangeForDays(2).start;
    Object.entries(grouped).forEach(([accountId, rows]) => {
      const hasToday = rows.some((row) => row.date === today);
      const hasYesterday = rows.some((row) => row.date === yesterday);
      if (hasToday || !hasYesterday) return;
      const account = accounts.find((item) => item.id === accountId);
      candidates.push({
        id: `metric-missing:${accountId}:${today}`,
        type: 'metric-missing',
        title: 'Metrik harian belum diisi',
        body: `${account?.displayName || accountId}: kemarin ada data, hari ini belum.`,
        level: 'info',
        link: '#/accounts',
      });
    });
  }

  // Engagement: 7 hari terakhir dibanding 7 hari sebelumnya.
  if (prefs['engagement-drop'] && metricsRows.length) {
    const grouped = groupByAccount(metricsRows);
    const last = summarize(grouped, rangeForDays(7));
    const previousEnd = rangeForDays(14).start;
    const previous = summarize(grouped, { start: rangeForDays(14).start, end: previousEnd });
    if (last.engagement > 0 && previous.engagement > 0) {
      const change = ((last.engagement - previous.engagement) / previous.engagement) * 100;
      if (change <= -20) {
        candidates.push({
          id: `engagement-drop:${today}`,
          type: 'engagement-drop',
          title: 'Engagement menurun',
          body: `Engagement 7 hari terakhir turun ${Math.abs(change).toFixed(0)}% dibanding 7 hari sebelumnya (${previous.engagement} → ${last.engagement}).`,
          level: 'warn',
          link: '#/overview',
        });
      }
    }
  }

  // Backup: belum ada backup dalam 14 hari.
  if (prefs['backup-reminder'] && metricsRows.length + accounts.length > 0) {
    const newest = backups.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    const daysSince = newest
      ? (Date.now() - new Date(newest.createdAt).getTime()) / 86400000
      : Infinity;
    if (daysSince > 14) {
      candidates.push({
        id: `backup-reminder:${today.slice(0, 7)}`,
        type: 'backup-reminder',
        title: 'Belum ada backup baru',
        body: newest
          ? `Backup terakhir ${Math.floor(daysSince)} hari lalu. Buat backup baru agar data aman.`
          : 'Belum pernah membuat backup. Buat berkas backup pertama Anda.',
        level: 'info',
        link: '#/backup',
      });
    }
  }

  return candidates;
}

/**
 * Buat notifikasi baru yang belum ada. Mengembalikan jumlah yang ditambahkan.
 */
export async function generateNotifications() {
  try {
    const candidates = await collectCandidates();
    let created = 0;

    for (const candidate of candidates.slice(0, 40)) {
      const existing = await notificationsRepo.get(candidate.id);
      if (existing) continue;
      await notificationsRepo.create({
        id: candidate.id,
        type: candidate.type,
        title: candidate.title,
        body: candidate.body,
        level: candidate.level,
        link: candidate.link,
        read: 0,
        createdAt: new Date().toISOString(),
      });
      created += 1;
    }
    return created;
  } catch (error) {
    console.warn('[notifications] Gagal membuat notifikasi:', error);
    return 0;
  }
}

/** Jumlah notifikasi yang belum dibaca. */
export async function unreadCount() {
  try {
    const rows = await notificationsRepo.list();
    return rows.filter((row) => !row.read).length;
  } catch (error) {
    return 0;
  }
}

export async function markRead(id, read = 1) {
  return notificationsRepo.update(id, { read });
}

export async function markAllRead() {
  const rows = await notificationsRepo.list();
  const unread = rows.filter((row) => !row.read);
  for (const row of unread) await notificationsRepo.update(row.id, { read: 1 });
  return unread.length;
}
