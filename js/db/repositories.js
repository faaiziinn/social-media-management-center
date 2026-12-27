/**
 * js/db/repositories.js
 * Operasi tingkat domain di atas js/db/db.js.
 *
 * Setiap record punya: id (UUID), createdAt, updatedAt.
 * Modul aplikasi memakai repo ini, bukan db.js langsung.
 */

import { getAll, get, put, remove, clear, count, getAllByIndex, putMany, deleteByIndex } from './db.js';

/** Buat UUID yang aman. */
export function newId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  // Cadangan untuk browser lama.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

const nowIso = () => new Date().toISOString();

/** Repo generik dengan CRUD dasar untuk satu store. */
function createRepository(storeName) {
  return {
    storeName,

    async list() {
      return getAll(storeName);
    },

    async get(id) {
      return get(storeName, id);
    },

    async create(data) {
      const timestamp = nowIso();
      const record = { id: data.id || newId(), createdAt: timestamp, updatedAt: timestamp, ...data };
      await put(storeName, record);
      return record;
    },

    async update(id, patch) {
      const existing = await get(storeName, id);
      if (!existing) throw new Error(`Data tidak ditemukan di ${storeName}: ${id}`);
      const record = { ...existing, ...patch, id, updatedAt: nowIso() };
      await put(storeName, record);
      return record;
    },

    async remove(id) {
      await remove(storeName, id);
    },

    async clear() {
      await clear(storeName);
    },

    async count() {
      return count(storeName);
    },

    async byIndex(indexName, query = null) {
      return getAllByIndex(storeName, indexName, query);
    },

    async replaceAll(records) {
      await putMany(storeName, records);
    },
  };
}

/* --------------------------------------------------------------- repo */

export const accountsRepo = {
  ...createRepository('accounts'),
  async byPlatform(platform) {
    return getAllByIndex('accounts', 'platform', platform);
  },
};

export const groupsRepo = createRepository('accountGroups');
export const contentRepo = {
  ...createRepository('content'),
  async byStatus(status) {
    return getAllByIndex('content', 'status', status);
  },
};
export const schedulesRepo = createRepository('schedules');
export const mediaRepo = createRepository('media');
export const categoriesRepo = createRepository('categories');
export const metricsDailyRepo = {
  ...createRepository('metricsDaily'),

  /** Ambil metrik satu akun dalam rentang tanggal (YYYY-MM-DD). */
  async range(accountId, startDate, endDate) {
    return getAllByIndex(
      'metricsDaily',
      'accountId_date',
      IDBKeyRange.bound([accountId, startDate], [accountId, endDate])
    );
  },

  /** Semua metrik satu akun, urut tanggal. */
  async listByAccount(accountId) {
    return getAllByIndex('metricsDaily', 'accountId', IDBKeyRange.only(accountId));
  },

  /** Cari satu baris metrik untuk akun dan tanggal tertentu. */
  async findOne(accountId, date) {
    const rows = await getAllByIndex('metricsDaily', 'accountId_date', IDBKeyRange.only([accountId, date]));
    return rows[0] || null;
  },

  /** Tulis atau perbarui metrik untuk satu akun dan tanggal. */
  async upsert(data) {
    const existing = await this.findOne(data.accountId, data.date);
    if (existing) return this.update(existing.id, data);
    return this.create(data);
  },

  /** Hapus semua metrik satu akun (dipakai saat akun dihapus). */
  async removeByAccount(accountId) {
    return deleteByIndex('metricsDaily', 'accountId', IDBKeyRange.only(accountId));
  },
};
export const metricsContentRepo = createRepository('metricsContent');
export const campaignsRepo = createRepository('campaigns');
export const competitorsRepo = createRepository('competitors');
export const competitorSnapshotsRepo = createRepository('competitorSnapshots');
export const trendsRepo = createRepository('trendSnapshots');
export const promptsRepo = createRepository('aiPrompts');
export const aiRequestsRepo = createRepository('aiRequests');
export const notificationsRepo = createRepository('notifications');
export const backupsRepo = createRepository('backups');
export const syncLogRepo = createRepository('syncLog');
export const auditRepo = {
  ...createRepository('auditLog'),
  /** Catat tindakan penting. Tidak melempar error agar alur utama tidak gagal. */
  async append(action, entity = null, entityId = null, meta = {}) {
    try {
      return await this.create({ action, entity, entityId, at: nowIso(), meta });
    } catch (error) {
      console.warn('[audit] Gagal mencatat audit:', error);
      return null;
    }
  },
};

/**
 * Repo pengaturan berbentuk kunci-nilai.
 * Bentuk record: { id, key, value, updatedAt }.
 * Memakai store 'settings' dengan id = key agar mudah ditimpa.
 */
export const settingsRepo = {
  async get(key, fallback = null) {
    const record = await get('settings', key);
    return record ? record.value : fallback;
  },

  async set(key, value) {
    const record = { id: key, key, value, updatedAt: nowIso() };
    await put('settings', record);
    return record;
  },

  async remove(key) {
    await remove('settings', key);
  },

  async all() {
    const rows = await getAll('settings');
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  },
};
