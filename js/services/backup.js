/**
 * js/services/backup.js
 * Backup dan pemulihan data aplikasi.
 *
 * Isi backup: semua store IndexedDB kecuali riwayat backup itu sendiri.
 * Format: { meta, data } — meta berisi versi aplikasi, versi skema, waktu,
 * jumlah record, dan checksum.
 *
 * Pemulihan punya dua mode:
 * - merge  : record dengan id yang sudah ada dilewati, sisanya ditambahkan.
 * - replace: store tujuan dikosongkan lebih dulu, lalu diisi dari backup.
 *
 * Selalu buat backup baru sebelum mode replace dijalankan.
 */

import { getAll, putMany, clear, count } from '../db/db.js';
import { DB_NAME, DB_VERSION, STORE_NAMES } from '../db/schema.js';
import { backupsRepo, auditRepo } from '../db/repositories.js';
import { encryptJson, decryptJson, sha256Hex, isCryptoSupported } from './crypto.js';
import { saveFile } from './exporter.js';

/** Store yang tidak ikut backup: riwayat backup hanya metadata, bukan isi. */
const EXCLUDED_STORES = new Set(['backups']);

export function backupableStores() {
  return STORE_NAMES.filter((name) => !EXCLUDED_STORES.has(name));
}

/** Kumpulkan seluruh data aplikasi menjadi objek backup. */
export async function createBackup({ appVersion = '0.0.0', label = 'all' } = {}) {
  const data = {};
  const counts = {};

  for (const store of backupableStores()) {
    const rows = await getAll(store);
    data[store] = rows;
    counts[store] = rows.length;
  }

  const plain = JSON.stringify(data);
  const meta = {
    app: 'smic',
    appName: 'Social Media Management & Intelligence Center',
    appVersion,
    schemaVersion: DB_VERSION,
    database: DB_NAME,
    createdAt: new Date().toISOString(),
    scope: label,
    counts,
    totalRecords: Object.values(counts).reduce((sum, value) => sum + value, 0),
    checksum: await sha256Hex(plain),
    encrypted: false,
  };

  return { meta, data };
}

/** Nama berkas backup yang mudah dikenali. */
export function backupFileName(encrypted = false) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `smic-backup-${stamp}.${encrypted ? 'enc.json' : 'json'}`;
}

/**
 * Buat backup lalu unduh.
 * @param {{appVersion: string, password?: string}} options
 * @returns {Promise<{filename: string, size: number, encrypted: boolean, meta: object}>}
 */
export async function downloadBackup({ appVersion, password = null } = {}) {
  const backup = await createBackup({ appVersion });
  const encrypted = Boolean(password);

  let output;
  if (encrypted) {
    if (!isCryptoSupported()) throw new Error('Browser tidak mendukung enkripsi backup.');
    output = await encryptJson(backup, password);
    output.meta = { ...output.meta, appVersion, schemaVersion: DB_VERSION, totalRecords: backup.meta.totalRecords };
  } else {
    output = backup;
  }

  const filename = backupFileName(encrypted);
  const size = saveFile(JSON.stringify(output, null, encrypted ? 0 : 2), filename);

  // Catat metadata saja; isi backup tidak disimpan di dalam database.
  await backupsRepo.create({
    createdAt: backup.meta.createdAt,
    scope: backup.meta.scope,
    size,
    encrypted,
    checksum: backup.meta.checksum,
    format: 'json',
    auto: false,
    counts: backup.meta.counts,
  });
  await auditRepo.append('backup.create', 'backups', null, { filename, encrypted, size });

  return { filename, size, encrypted, meta: backup.meta };
}

/** Periksa bentuk berkas backup sebelum pemulihan. */
export async function validateBackup(parsed) {
  const errors = [];
  const warnings = [];

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, errors: ['File bukan JSON objek.'], warnings, meta: null, counts: null };
  }

  const meta = parsed.meta || {};
  const data = parsed.data || {};

  if (meta.app !== 'smic') errors.push('File ini bukan backup aplikasi ini.');
  if (!meta.schemaVersion) errors.push('Versi skema tidak ditemukan.');
  if (Number(meta.schemaVersion) > DB_VERSION) {
    errors.push(`Backup dari skema versi ${meta.schemaVersion}, aplikasi ini versi ${DB_VERSION}. Perbarui aplikasi dulu.`);
  }
  if (!data || typeof data !== 'object' || !Object.keys(data).length) {
    errors.push('Bagian data kosong.');
  }

  const counts = {};
  let unknownStores = 0;
  for (const [store, rows] of Object.entries(data)) {
    if (!STORE_NAMES.includes(store)) {
      unknownStores += 1;
      continue;
    }
    if (!Array.isArray(rows)) {
      errors.push(`Store "${store}" bukan array.`);
      continue;
    }
    counts[store] = rows.length;
  }
  if (unknownStores) warnings.push(`${unknownStores} store tidak dikenal pada versi ini dan akan dilewati.`);

  if (meta.checksum && data && Object.keys(data).length) {
    const checksum = await sha256Hex(JSON.stringify(data));
    if (checksum !== meta.checksum) warnings.push('Checksum tidak cocok. Data mungkin diubah setelah backup dibuat.');
  }

  if (Number(meta.schemaVersion) < DB_VERSION) {
    warnings.push(`Backup dari skema versi ${meta.schemaVersion}. Data akan dipulihkan lalu disesuaikan aplikasi.`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    meta,
    counts,
    totalRecords: Object.values(counts).reduce((sum, value) => sum + value, 0),
  };
}

/** Baca berkas yang dipilih pengguna. */
export async function readBackupFile(file) {
  if (!file) throw new Error('Tidak ada berkas yang dipilih.');
  if (file.size > 60 * 1024 * 1024) throw new Error('Berkas terlalu besar (maksimum 60 MB).');
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error('Berkas bukan JSON yang valid.');
  }
  return parsed;
}

/** Dekripsi berkas backup terenkripsi. */
export async function decryptBackupFile(parsed, password) {
  return decryptJson(parsed, password);
}

/**
 * Pulihkan data dari objek backup.
 * @param {{data: object}} backup
 * @param {{mode: 'merge'|'replace'}} options
 */
export async function restoreBackup(backup, { mode = 'merge' } = {}) {
  const data = backup?.data || {};
  const result = { mode, inserted: 0, skipped: 0, cleared: 0, stores: {} };

  for (const [store, rows] of Object.entries(data)) {
    if (!STORE_NAMES.includes(store)) continue;
    if (!Array.isArray(rows) || !rows.length) continue;

    if (mode === 'replace') {
      const before = await count(store);
      await clear(store);
      result.cleared += before;
      await putMany(store, rows);
      result.inserted += rows.length;
      result.stores[store] = { inserted: rows.length, skipped: 0 };
      continue;
    }

    const existing = await getAll(store);
    const existingIds = new Set(existing.map((row) => row.id));
    const missing = rows.filter((row) => row?.id && !existingIds.has(row.id));
    if (missing.length) await putMany(store, missing);
    result.inserted += missing.length;
    result.skipped += rows.length - missing.length;
    result.stores[store] = { inserted: missing.length, skipped: rows.length - missing.length };
  }

  await auditRepo.append('backup.restore', 'backups', null, {
    mode,
    inserted: result.inserted,
    skipped: result.skipped,
    cleared: result.cleared,
  });

  return result;
}

/** Riwayat backup (metadata saja), terbaru lebih dulu. */
export async function listBackups() {
  const rows = await backupsRepo.list();
  return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
