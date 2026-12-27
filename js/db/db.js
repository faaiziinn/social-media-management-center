/**
 * js/db/db.js
 * Lapisan akses IndexedDB. Semua modul memakai file ini, tidak memanggil
 * IndexedDB langsung.
 *
 * Semua fungsi mengembalikan Promise dan tidak pernah melempar error mentah
 * dari IndexedDB tanpa keterangan.
 */

import { DB_NAME, DB_VERSION, MIGRATIONS, STORE_NAMES } from './schema.js';

/** @type {Promise<IDBDatabase>|null} */
let dbPromise = null;

/** Apakah browser mendukung IndexedDB. */
export function isIndexedDBSupported() {
  return typeof indexedDB !== 'undefined';
}

/** Ubah IDBRequest menjadi Promise. */
function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Buka database. Hasil disimpan agar hanya satu koneksi dipakai.
 * Migrasi dijalankan berurutan dari versi lama ke versi sekarang.
 */
export function openDatabase() {
  if (dbPromise) return dbPromise;

  if (!isIndexedDBSupported()) {
    return Promise.reject(new Error('IndexedDB tidak didukung browser ini.'));
  }

  dbPromise = new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const from = event.oldVersion;
      for (let version = from + 1; version <= DB_VERSION; version++) {
        const migrate = MIGRATIONS[version];
        if (typeof migrate === 'function') migrate(db, request.transaction, from);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      // Jika tab lain membuka versi lebih baru, tutup koneksi ini agar tidak macet.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
        console.warn('[db] Versi database berubah di tab lain. Muat ulang halaman.');
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka database.'));
    };

    request.onblocked = () => {
      console.warn('[db] Pembukaan database tertahan. Tutup tab lain yang memakai aplikasi ini.');
    };
  });

  return dbPromise;
}

/** Koneksi database yang sudah siap. */
export async function getDb() {
  return openDatabase();
}

/** Tutup koneksi. Dipakai saat uji atau sebelum impor besar. */
export async function closeDatabase() {
  if (!dbPromise) return;
  try {
    const db = await dbPromise;
    db.close();
  } catch (error) {
    /* koneksi tidak pernah terbuka */
  }
  dbPromise = null;
}

/**
 * Jalankan fungsi di dalam satu transaksi.
 * @param {string|string[]} storeNames
 * @param {'readonly'|'readwrite'} mode
 * @param {(tx: IDBTransaction, stores: Record<string, IDBObjectStore>) => any} fn
 */
export async function runTransaction(storeNames, mode, fn) {
  const db = await getDb();
  const names = Array.isArray(storeNames) ? storeNames : [storeNames];
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = db.transaction(names, mode);
    } catch (error) {
      reject(new Error(`Transaksi gagal untuk store: ${names.join(', ')} — ${error.message}`));
      return;
    }

    const stores = {};
    names.forEach((name) => {
      stores[name] = transaction.objectStore(name);
    });

    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error('Transaksi gagal.'));
    transaction.onabort = () => reject(transaction.error || new Error('Transaksi dibatalkan.'));

    Promise.resolve(fn(transaction, stores))
      .then((value) => {
        result = value;
      })
      .catch((error) => {
        try {
          transaction.abort();
        } catch (abortError) {
          /* transaksi mungkin sudah selesai */
        }
        reject(error);
      });
  });
}

/* ------------------------------------------------------- operasi dasar */

export async function put(storeName, value) {
  return runTransaction(storeName, 'readwrite', async (tx, stores) => {
    stores[storeName].put(value);
  });
}

export async function putMany(storeName, values) {
  return runTransaction(storeName, 'readwrite', async (tx, stores) => {
    for (const value of values) stores[storeName].put(value);
  });
}

export async function get(storeName, key) {
  const db = await getDb();
  const tx = db.transaction(storeName, 'readonly');
  return requestToPromise(tx.objectStore(storeName).get(key));
}

export async function getAll(storeName) {
  const db = await getDb();
  const tx = db.transaction(storeName, 'readonly');
  return requestToPromise(tx.objectStore(storeName).getAll());
}

export async function getAllByIndex(storeName, indexName, query = null) {
  const db = await getDb();
  const tx = db.transaction(storeName, 'readonly');
  return requestToPromise(tx.objectStore(storeName).index(indexName).getAll(query));
}

export async function remove(storeName, key) {
  return runTransaction(storeName, 'readwrite', async (tx, stores) => {
    stores[storeName].delete(key);
  });
}

/** Hapus semua record yang cocok dengan index. Mengembalikan jumlah yang dihapus. */
export async function deleteByIndex(storeName, indexName, query) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    let removed = 0;
    const request = tx.objectStore(storeName).index(indexName).openCursor(query);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      removed += 1;
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => resolve(removed);
    tx.onerror = () => reject(tx.error);
  });
}

export async function clear(storeName) {
  return runTransaction(storeName, 'readwrite', async (tx, stores) => {
    stores[storeName].clear();
  });
}

export async function count(storeName) {
  const db = await getDb();
  const tx = db.transaction(storeName, 'readonly');
  return requestToPromise(tx.objectStore(storeName).count());
}

/* --------------------------------------------------------- diagnostik */

/** Informasi database untuk halaman Pengaturan. */
export async function getDatabaseStats() {
  const db = await getDb();
  const existing = Array.from(db.objectStoreNames);
  const rows = [];
  let total = 0;

  for (const name of existing) {
    try {
      const value = await count(name);
      rows.push({ name, count: value });
      total += value;
    } catch (error) {
      rows.push({ name, count: null });
    }
  }

  let quota = null;
  let usage = null;
  if (navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      quota = estimate.quota ?? null;
      usage = estimate.usage ?? null;
    } catch (error) {
      /* perkiraan tidak tersedia */
    }
  }

  return {
    version: db.version,
    stores: rows,
    storeCount: existing.length,
    missingStores: STORE_NAMES.filter((name) => !existing.includes(name)),
    totalRecords: total,
    usage,
    quota,
  };
}

/** Uji tulis, baca, dan hapus pada store settings. Melempar error bila gagal. */
export async function selfTest() {
  const id = `diagnostic-${Date.now()}`;
  const payload = { id, key: '__diagnostic', value: new Date().toISOString(), kind: 'test' };
  await put('settings', payload);
  const readBack = await get('settings', id);
  await remove('settings', id);
  if (!readBack || readBack.id !== id) throw new Error('Data yang ditulis tidak dapat dibaca kembali.');
  return readBack.value;
}
