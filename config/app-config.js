/**
 * config/app-config.js
 * Satu-satunya sumber kebenaran untuk konfigurasi global aplikasi.
 *
 * ATURAN: file ini TIDAK boleh berisi API key, token, atau rahasia apa pun.
 * Semua rahasia disimpan di backend (Cloudflare Worker) sebagai secret.
 * File ini aman ikut proses build dan enkripsi HTML.
 *
 * Hubungan dengan file lain:
 * - js/app.js            : membaca APP_CONFIG saat bootstrap.
 * - service-worker.js    : memakai APP_CONFIG.version sebagai nama cache.
 * - config/platforms.js  : daftar platform (dimuat terpisah oleh modul).
 * - manifest.json        : nama dan warna harus sama dengan nilai di sini.
 */

/** Versi aplikasi. Naikkan setiap rilis. Service worker memakai nilai ini. */
export const VERSION = '0.9.0';

/** Nama resmi aplikasi. Harus sama dengan `name` di manifest.json. */
export const APP_NAME = 'Social Media Management & Intelligence Center';

/** Nama pendek untuk header, judul tab, dan ikon. */
export const SHORT_NAME = 'SMIC';

/**
 * Base path. Kosong ('') berarti aplikasi berada di root domain.
 * Untuk GitHub Pages di https://user.github.io/nama-repo/, isi dengan '/nama-repo/'.
 * Default dihitung otomatis dari lokasi index.html, jadi biasanya tidak perlu diubah.
 */
export const BASE_PATH = (() => {
  const path = window.location.pathname;
  // Jika index.html dibuka langsung dari file://, base path adalah folder file itu.
  if (window.location.protocol === 'file:') {
    return path.slice(0, path.lastIndexOf('/') + 1);
  }
  // Jika path berakhir dengan index.html, buang nama filenya.
  if (path.endsWith('/index.html')) return path.slice(0, -'index.html'.length);
  // Selain itu, pakai folder terakhir sebagai base (mendukung /repo/).
  if (path.endsWith('/')) return path;
  return path.slice(0, path.lastIndexOf('/') + 1);
})();

/** Alamat backend AI/OAuth. Kosong = fitur Lapis B nonaktif. */
export const BACKEND_URL = 'https://smic-ai-worker.faizienuchiha522.workers.dev';

/** Batas waktu permintaan jaringan (ms). */
export const REQUEST_TIMEOUT_MS = 20000;

/**
 * Feature flag. Matikan fitur yang belum siap agar UI tidak menjanjikan
 * kemampuan yang belum ada.
 */
export const FEATURES = {
  router: true,           // aktif di Fase 4
  database: true,         // aktif di Fase 4
  analytics: true,        // aktif di Fase 5 (dari metrik tersimpan)
  ai: true,              // aktif di Fase 6 (butuh BACKEND_URL)
  apiConnectors: false,   // aktif di Fase 7 (butuh izin platform)
  backup: true,           // aktif di Fase 8 (manual, ekspor/impor)
  reports: true,          // aktif di Fase 5c
};

/** Kunci LocalStorage. Hanya preferensi kecil, bukan data bisnis. */
export const STORAGE_KEYS = {
  theme: 'smic.theme',
  accent: 'smic.accent',
  locale: 'smic.locale',
  sidebar: 'smic.sidebar',
  lastRoute: 'smic.lastRoute',
  dbVersion: 'smic.dbVersion',
  updateDismissed: 'smic.updateDismissed',
};

/** Tema yang tersedia. Nilai dipakai sebagai atribut data-theme di <html>. */
export const THEMES = ['dark', 'light', 'system'];

/** Warna aksen yang tersedia. Dipakai sebagai data-accent di <html>. */
export const ACCENTS = ['cyan', 'emerald', 'violet', 'amber'];

/** Informasi build. Diisi oleh scripts/build-info.mjs saat rilis produksi. */
export const BUILD = {
  createdAt: null,
  channel: 'dev',
};
