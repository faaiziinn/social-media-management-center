/**
 * js/db/schema.js
 * Definisi skema IndexedDB dan daftar migrasi.
 *
 * ATURAN MIGRASI
 * - `DB_VERSION` hanya naik, tidak pernah turun.
 * - Fungsi di `MIGRATIONS` hanya menambah store, index, atau mengubah data.
 * - Migrasi versi baru TIDAK boleh membuat ulang store lama; IndexedDB sudah
 *   menyimpan store dari versi sebelumnya.
 * - Jangan pernah menghapus store tanpa menyalin datanya lebih dulu.
 *
 * Dokumen: docs/02-data-model.md
 */

export const DB_NAME = 'smic_db';
export const DB_VERSION = 1;

/**
 * Daftar store versi 1.
 * keyPath selalu 'id' (string UUID). Index dipakai untuk query yang sering.
 */
export const STORES = [
  {
    name: 'accounts',
    indexes: [
      { name: 'platform', keyPath: 'platform' },
      { name: 'groupId', keyPath: 'groupId' },
      { name: 'status', keyPath: 'status' },
    ],
  },
  { name: 'accountGroups', indexes: [{ name: 'name', keyPath: 'name', unique: true }] },
  {
    name: 'content',
    indexes: [
      { name: 'status', keyPath: 'status' },
      { name: 'type', keyPath: 'type' },
      { name: 'scheduledAt', keyPath: 'scheduledAt' },
      { name: 'tags', keyPath: 'tags', multiEntry: true },
    ],
  },
  { name: 'contentRevisions', indexes: [{ name: 'contentId', keyPath: 'contentId' }] },
  {
    name: 'schedules',
    indexes: [
      { name: 'runAt', keyPath: 'runAt' },
      { name: 'contentId', keyPath: 'contentId' },
      { name: 'status', keyPath: 'status' },
    ],
  },
  { name: 'media', indexes: [{ name: 'folderId', keyPath: 'folderId' }, { name: 'mime', keyPath: 'mime' }] },
  { name: 'mediaFolders', indexes: [{ name: 'parentId', keyPath: 'parentId' }] },
  { name: 'categories', indexes: [{ name: 'kind', keyPath: 'kind' }] },
  {
    name: 'metricsDaily',
    indexes: [
      { name: 'accountId', keyPath: 'accountId' },
      { name: 'accountId_date', keyPath: ['accountId', 'date'] },
      { name: 'date', keyPath: 'date' },
    ],
  },
  {
    name: 'metricsContent',
    indexes: [
      { name: 'contentId', keyPath: 'contentId' },
      { name: 'accountId', keyPath: 'accountId' },
    ],
  },
  { name: 'campaigns', indexes: [{ name: 'status', keyPath: 'status' }] },
  { name: 'competitors', indexes: [{ name: 'platform', keyPath: 'platform' }] },
  {
    name: 'competitorSnapshots',
    indexes: [
      { name: 'competitorId', keyPath: 'competitorId' },
      { name: 'competitorId_date', keyPath: ['competitorId', 'date'] },
    ],
  },
  {
    name: 'trendSnapshots',
    indexes: [
      { name: 'platform', keyPath: 'platform' },
      { name: 'fetchedAt', keyPath: 'fetchedAt' },
    ],
  },
  { name: 'aiPrompts', indexes: [{ name: 'tags', keyPath: 'tags', multiEntry: true }] },
  {
    name: 'aiRequests',
    indexes: [
      { name: 'createdAt', keyPath: 'createdAt' },
      { name: 'purpose', keyPath: 'purpose' },
    ],
  },
  {
    name: 'notifications',
    indexes: [
      { name: 'createdAt', keyPath: 'createdAt' },
      { name: 'read', keyPath: 'read' },
    ],
  },
  { name: 'backups', indexes: [{ name: 'createdAt', keyPath: 'createdAt' }] },
  { name: 'settings', indexes: [] },
  { name: 'syncLog', indexes: [{ name: 'accountId', keyPath: 'accountId' }] },
  { name: 'auditLog', indexes: [{ name: 'at', keyPath: 'at' }] },
];

/** Daftar nama store, dipakai untuk validasi dan diagnostik. */
export const STORE_NAMES = STORES.map((store) => store.name);

/**
 * Migrasi per versi. Kunci = versi tujuan.
 * Dipanggil di dalam onupgradeneeded, jadi setiap operasi memakai db asli.
 */
export const MIGRATIONS = {
  1: (db) => {
    for (const definition of STORES) {
      if (db.objectStoreNames.contains(definition.name)) continue;
      const store = db.createObjectStore(definition.name, { keyPath: 'id' });
      for (const index of definition.indexes) {
        store.createIndex(index.name, index.keyPath, {
          unique: Boolean(index.unique),
          multiEntry: Boolean(index.multiEntry),
        });
      }
    }
  },
};
