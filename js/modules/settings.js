/**
 * js/modules/settings.js
 * Halaman Pengaturan: mode tema, warna aksen, sidebar ringkas, status fitur.
 * Semua kontrol di sini langsung mengubah tampilan dan tersimpan di perangkat.
 */

import { ACCENTS, THEMES, STORAGE_KEYS, BACKEND_URL, FEATURES } from '../../config/app-config.js';
import { PLATFORMS } from '../../config/platforms.js';
import {
  getThemeMode,
  getAccent,
  setThemeMode,
  setAccent,
  onThemeChange,
  refreshTheme,
} from '../ui/theme.js';
import { setCollapsed, isSidebarCollapsed } from '../ui/nav.js';
import { toast, confirmDialog } from '../ui/components.js';
import { renderFeatureList } from './dashboard.js';
import { openDatabase, getDatabaseStats, selfTest, isIndexedDBSupported } from '../db/db.js';
import { appStore } from '../core/store.js';

const ACCENT_LABELS = {
  cyan: 'Cyan',
  emerald: 'Emerald',
  violet: 'Violet',
  amber: 'Amber',
};

const MODE_LABELS = { dark: 'Gelap', light: 'Terang', system: 'Sistem' };

/* ----------------------------------------------------------- mode tema */

function renderThemeModes() {
  const group = document.getElementById('theme-modes');
  if (!group) return;
  const current = getThemeMode();
  group.querySelectorAll('[data-theme-value]').forEach((button) => {
    button.setAttribute('aria-checked', String(button.dataset.themeValue === current));
  });
}

function initThemeModes() {
  const group = document.getElementById('theme-modes');
  if (!group) return;

  group.addEventListener('click', (event) => {
    const button = event.target.closest('[data-theme-value]');
    if (!button) return;
    const value = button.dataset.themeValue;
    if (!THEMES.includes(value)) return;
    setThemeMode(value);
    renderThemeModes();
    toast(`Mode tema: ${MODE_LABELS[value]}.`, { type: 'ok' });
  });
}

/* ---------------------------------------------------------- warna aksen */

function renderAccents() {
  const wrap = document.getElementById('accent-options');
  if (!wrap) return;

  const current = getAccent();
  wrap.replaceChildren(
    ...ACCENTS.map((accent) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(accent === current));
      button.dataset.accentValue = accent;
      button.setAttribute('aria-label', `Warna aksen ${ACCENT_LABELS[accent]}`);

      const dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.background = `var(--${accent})`;

      const text = document.createElement('span');
      text.textContent = ACCENT_LABELS[accent];

      button.append(dot, text);
      return button;
    })
  );
}

function initAccents() {
  const wrap = document.getElementById('accent-options');
  if (!wrap) return;

  wrap.addEventListener('click', (event) => {
    const button = event.target.closest('[data-accent-value]');
    if (!button) return;
    setAccent(button.dataset.accentValue);
    renderAccents();
  });
}

/* ------------------------------------------------------------- sidebar */

function initSidebarCollapse() {
  const checkbox = document.getElementById('sidebar-collapse');
  if (!checkbox) return;
  checkbox.checked = isSidebarCollapsed();
  checkbox.addEventListener('change', () => {
    setCollapsed(checkbox.checked);
    toast(checkbox.checked ? 'Sidebar diringkas.' : 'Sidebar ditampilkan penuh.', { type: 'ok' });
  });
}

/* --------------------------------------------------------------- reset */

function initReset() {
  const button = document.getElementById('clear-prefs');
  if (!button) return;

  button.addEventListener('click', async () => {
    const ok = await confirmDialog(
      'Tema dan warna aksen kembali ke pengaturan awal. Data lain tidak dihapus.',
      { title: 'Atur ulang preferensi tampilan?', confirmText: 'Atur ulang' }
    );
    if (!ok) return;

    try {
      localStorage.removeItem(STORAGE_KEYS.theme);
      localStorage.removeItem(STORAGE_KEYS.accent);
      localStorage.removeItem(STORAGE_KEYS.sidebar);
    } catch (error) {
      console.warn('[settings] Gagal menghapus preferensi:', error);
    }

    refreshTheme();
    setCollapsed(false);
    renderThemeModes();
    renderAccents();
    toast('Preferensi tampilan diatur ulang.', { type: 'ok' });
  });
}

/* ------------------------------------------------------------- database */

function setDbText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function formatBytes(value) {
  if (!value && value !== 0) return '—';
  const mb = value / 1024 / 1024;
  return `${mb.toFixed(1)} MB`;
}

/** Tampilkan status database nyata: versi, jumlah store, dan total record. */
async function renderDatabasePanel() {
  const badge = document.getElementById('db-badge');
  if (!badge) return;

  if (!isIndexedDBSupported()) {
    badge.textContent = 'Tidak didukung';
    badge.className = 'badge badge-danger';
    setDbText('db-status', 'Browser ini tidak mendukung IndexedDB.');
    return;
  }

  try {
    await openDatabase();
    const stats = await getDatabaseStats();
    badge.textContent = 'Aktif';
    badge.className = 'badge badge-ok';
    setDbText('db-status', 'Siap dipakai');
    setDbText('db-version', String(stats.version));
    setDbText('db-stores', `${stats.storeCount} store`);
    setDbText('db-records', `${stats.totalRecords} record`);
    setDbText('db-size', stats.usage === null ? '—' : `${formatBytes(stats.usage)} dari ${formatBytes(stats.quota)}`);
    appStore.setState({ dbReady: true, dbError: null }, 'db');
  } catch (error) {
    badge.textContent = 'Error';
    badge.className = 'badge badge-danger';
    setDbText('db-status', error.message || 'Gagal membuka database.');
    appStore.setState({ dbReady: false, dbError: error.message }, 'db');
  }
}

function renderConnectors() {
  const list = document.getElementById('connector-list');
  if (!list) return;
  list.replaceChildren(
    ...PLATFORMS.map((platform) => {
      const row = document.createElement('div');
      row.className = 'agenda-row';
      const name = document.createElement('span');
      name.className = 'agenda-title';
      name.textContent = platform.name;
      const status = document.createElement('span');
      status.className = 'badge badge-neutral';
      status.textContent = 'Belum terhubung';
      row.append(name, status);
      return row;
    })
  );
  const backend = document.createElement('p');
  backend.className = 'muted small';
  backend.textContent = BACKEND_URL
    ? `Backend: ${BACKEND_URL}`
    : 'Backend kosong: fitur AI nonaktif. Isi BACKEND_URL di config/app-config.js.';
  list.appendChild(backend);
}

function initDatabaseActions() {
  document.getElementById('db-refresh')?.addEventListener('click', async () => {
    await renderDatabasePanel();
    toast('Statistik database dimuat ulang.', { type: 'ok' });
  });

  document.getElementById('db-test')?.addEventListener('click', async () => {
    try {
      const stamp = await selfTest();
      await renderDatabasePanel();
      toast(`Tulis, baca, dan hapus berhasil (${new Date(stamp).toLocaleTimeString('id-ID')}).`, {
        type: 'ok',
        title: 'Database berfungsi',
      });
    } catch (error) {
      toast(error.message || 'Uji database gagal.', { type: 'error', title: 'Gagal' });
    }
  });
}

/* ---------------------------------------------------------------- init */

export function initSettings() {
  renderThemeModes();
  renderAccents();
  initThemeModes();
  initAccents();
  initSidebarCollapse();
  initReset();
  initDatabaseActions();
  renderDatabasePanel();
  renderFeatureList(document.getElementById('feature-list'));
  renderConnectors();

  // Jaga tampilan tetap sinkron bila tema berubah dari sumber lain (tab lain, header).
  onThemeChange(() => {
    renderThemeModes();
    renderAccents();
  });

  const modeEl = document.getElementById('settings-mode');
  if (modeEl) {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    modeEl.textContent = standalone ? 'aplikasi terpasang' : 'tab browser';
  }
}
