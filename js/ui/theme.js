/**
 * js/ui/theme.js
 * Pengelola tema: mode (dark/light/system) dan warna aksen.
 * Disimpan di LocalStorage, diterapkan ke <html data-theme data-accent>.
 *
 * Hubungan:
 * - js/app.js        : memanggil initTheme() saat bootstrap.
 * - js/modules/settings.js : memanggil setThemeMode() dan setAccent().
 * - css/tokens.css   : membaca atribut pada <html>.
 */

import { STORAGE_KEYS, THEMES, ACCENTS } from '../../config/app-config.js';

const media = window.matchMedia('(prefers-color-scheme: light)');

/** Mode yang tersimpan: 'dark' | 'light' | 'system'. Default 'dark'. */
let mode = read(STORAGE_KEYS.theme, 'dark');
/** Aksen yang tersimpan: salah satu dari ACCENTS. Default 'cyan'. */
let accent = read(STORAGE_KEYS.accent, 'cyan');

const listeners = new Set();

function read(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value || fallback;
  } catch (error) {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn('[theme] Gagal menyimpan preferensi:', error);
  }
}

/** Tema yang benar-benar dipakai: 'dark' atau 'light'. */
export function resolvedTheme() {
  if (mode === 'system') return media.matches ? 'light' : 'dark';
  return mode;
}

/** Meta theme-color mengikuti latar agar bilah browser selaras. */
function updateMetaColor(theme) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  meta.setAttribute('content', theme === 'light' ? '#F5F7FB' : '#0B1220');
}

function apply() {
  const theme = resolvedTheme();
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.accent = accent;
  root.dataset.themeMode = mode;
  updateMetaColor(theme);
  listeners.forEach((fn) => fn({ mode, theme, accent }));
}

/** Daftarkan pendengar perubahan tema. Mengembalikan fungsi untuk melepas. */
export function onThemeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getThemeMode() {
  return mode;
}

export function getAccent() {
  return accent;
}

export function setThemeMode(nextMode) {
  if (!THEMES.includes(nextMode)) return;
  mode = nextMode;
  write(STORAGE_KEYS.theme, mode);
  apply();
}

export function setAccent(nextAccent) {
  if (!ACCENTS.includes(nextAccent)) return;
  accent = nextAccent;
  write(STORAGE_KEYS.accent, accent);
  apply();
}

/** Ganti cepat antara gelap dan terang. Mode 'system' menjadi gelap/terang tetap. */
export function toggleTheme() {
  setThemeMode(resolvedTheme() === 'dark' ? 'light' : 'dark');
}

/** Terapkan ulang tema. Dipakai setelah preferensi diatur ulang. */
export function refreshTheme() {
  mode = read(STORAGE_KEYS.theme, 'dark');
  accent = read(STORAGE_KEYS.accent, 'cyan');
  apply();
}

/** Inisialisasi. Panggil sekali saat aplikasi mulai. */
export function initTheme() {
  apply();
  // Ikuti perubahan tema sistem hanya saat mode = 'system'.
  media.addEventListener('change', () => {
    if (mode === 'system') apply();
  });
  // Sinkronkan antar-tab.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.theme || event.key === STORAGE_KEYS.accent) refreshTheme();
  });
}
