/**
 * js/app.js
 * Titik masuk aplikasi.
 *
 * Urutan start (penting):
 * 1. Tema diterapkan lebih dulu agar tidak ada kilatan warna salah.
 * 2. Rute didaftarkan, sidebar disiapkan, router mulai (halaman tampil).
 * 3. Modul halaman diinisialisasi.
 * 4. Database dibuka di latar belakang; kegagalan tidak menghentikan aplikasi.
 * 5. Service worker, status jaringan, tombol pasang PWA.
 */

import { VERSION, BASE_PATH, STORAGE_KEYS } from '../config/app-config.js';
import { initTheme, toggleTheme } from './ui/theme.js';
import { initSidebar, closeSidebar } from './ui/nav.js';
import { toast } from './ui/components.js';
import * as router from './core/router.js';
import { appStore } from './core/store.js';
import { openDatabase } from './db/db.js';
import { initDashboard } from './modules/dashboard.js';
import { initAccounts } from './modules/accounts.js';
import { initContent } from './modules/content.js';
import { initCalendar } from './modules/calendar.js';
import { initBackupCenter } from './modules/backup-center.js';
import { initMedia } from './modules/media.js';
import { initReports } from './modules/reports.js';
import { initNotifications, updateNavBadge } from './modules/notifications.js';
import { initAnalytics } from './modules/analytics.js';
import { initAudience } from './modules/audience.js';
import { initAssistant } from './modules/assistant.js';
import { initCompetitors } from './modules/competitors.js';
import { initCampaigns } from './modules/campaigns.js';
import { generateNotifications } from './services/notifications.js';
import { initSettings } from './modules/settings.js';
import { initUiKit } from './modules/uikit.js';

let deferredInstallPrompt = null;
let waitingWorker = null;

/* --------------------------------------------------------------- versi */

function renderVersion() {
  document.querySelectorAll('[data-app-version]').forEach((el) => {
    el.textContent = VERSION;
  });
}

/* -------------------------------------------------------------- rute */

function registerRoutes() {
  // Rute harus cocok dengan atribut data-page di index.html.
  router.register('overview', { title: 'Dashboard', group: 'Utama' });
  router.register('accounts', { title: 'Akun', group: 'Utama' });
  router.register('content', { title: 'Konten', group: 'Konten' });
  router.register('calendar', { title: 'Kalender', group: 'Konten' });
  router.register('backup', { title: 'Backup', group: 'Sistem' });
  router.register('media', { title: 'Media', group: 'Konten' });
  router.register('reports', { title: 'Laporan', group: 'Sistem' });
  router.register('notifications', { title: 'Notifikasi', group: 'Sistem' });
  router.register('analytics', { title: 'Analitik', group: 'Analisis' });
  router.register('audience', { title: 'Audiens', group: 'Analisis' });
  router.register('ai-assistant', { title: 'Asisten konten', group: 'AI' });
  router.register('competitors', { title: 'Kompetitor', group: 'Analisis' });
  router.register('campaigns', { title: 'Kampanye', group: 'Konten' });
  router.register('settings', { title: 'Pengaturan', group: 'Sistem' });
  router.register('uikit', { title: 'Komponen UI', group: 'Sistem' });
}

/* --------------------------------------------------------- koneksi */

async function probeConnection() {
  try {
    const response = await fetch(`${BASE_PATH}manifest.json?probe=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    return response.ok;
  } catch (error) {
    return false;
  }
}

async function renderNetworkStatus() {
  const pill = document.getElementById('net-status');
  let online = navigator.onLine;
  if (!online) online = await probeConnection();

  if (pill) {
    pill.textContent = online ? 'Online' : 'Offline';
    pill.className = `pill ${online ? 'pill-ok' : 'pill-warn'}`;
  }
  const banner = document.getElementById('offline-banner');
  if (banner) banner.hidden = online;
  appStore.setState({ online }, 'network');
}

window.addEventListener('online', renderNetworkStatus);
window.addEventListener('offline', renderNetworkStatus);

/* ---------------------------------------------------------- database */

async function initDatabase() {
  try {
    await openDatabase();
    appStore.setState({ dbReady: true, dbError: null }, 'db');
    // Notifikasi diturunkan dari data setiap aplikasi dibuka.
    await generateNotifications();
    await updateNavBadge();
  } catch (error) {
    appStore.setState({ dbReady: false, dbError: error.message }, 'db');
    console.warn('[db] Database tidak tersedia:', error);
  }
}

/* ----------------------------------------------------- service worker */

function showUpdateBanner() {
  const banner = document.getElementById('update-banner');
  if (!banner) return;
  try {
    if (localStorage.getItem(STORAGE_KEYS.updateDismissed) === VERSION) return;
  } catch (error) {
    /* abaikan */
  }
  banner.hidden = false;
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') {
    if (location.protocol !== 'file:') console.info('[PWA] Service worker butuh HTTPS atau localhost.');
    return;
  }

  try {
    const registration = await navigator.serviceWorker.register(`${BASE_PATH}service-worker.js`, {
      scope: BASE_PATH,
    });

    if (registration.waiting) {
      waitingWorker = registration.waiting;
      showUpdateBanner();
    }

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          waitingWorker = installing;
          showUpdateBanner();
        }
      });
    });
  } catch (error) {
    console.warn('[PWA] Registrasi service worker gagal:', error);
  }
}

/* ------------------------------------------------------------ pasang PWA */

function initInstall() {
  const buttons = [document.getElementById('install-btn'), document.getElementById('install-btn-sidebar')].filter(Boolean);

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    buttons.forEach((button) => { button.hidden = false; });
  });

  buttons.forEach((button) => {
    button.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (error) {
        console.warn('[PWA] Instalasi dibatalkan:', error);
      }
      deferredInstallPrompt = null;
      buttons.forEach((btn) => { btn.hidden = true; });
    });
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    buttons.forEach((btn) => { btn.hidden = true; });
    toast('Aplikasi berhasil dipasang.', { type: 'ok', title: 'Terpasang' });
  });
}

/* -------------------------------------------------------------- banner */

function initBanners() {
  document.getElementById('update-reload')?.addEventListener('click', () => {
    if (waitingWorker) waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  });

  document.getElementById('update-dismiss')?.addEventListener('click', () => {
    const banner = document.getElementById('update-banner');
    if (banner) banner.hidden = true;
    try {
      localStorage.setItem(STORAGE_KEYS.updateDismissed, VERSION);
    } catch (error) {
      /* abaikan */
    }
  });

  navigator.serviceWorker?.addEventListener('controllerchange', () => location.reload());
}

/* -------------------------------------------------------------- tombol */

function initHeaderActions() {
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    toggleTheme();
  });
}

/* ------------------------------------------------------------------ start */

function start() {
  initTheme();
  renderVersion();
  renderNetworkStatus();
  initHeaderActions();
  initBanners();
  initInstall();

  initDashboard();
  initAccounts();
  initContent();
  initCalendar();
  initBackupCenter();
  initMedia();
  initReports();
  initNotifications();
  initAnalytics();
  initAudience();
  initCompetitors();
  initCampaigns();
  initAssistant();
  initSettings();
  initUiKit();

  initSidebar();
  registerRoutes();
  router.start({
    fallback: 'overview',
    // Tutup sidebar mobile setiap kali halaman berganti.
    onNavigate: () => closeSidebar(),
  });

  initDatabase();
  registerServiceWorker();

  // Kait debug untuk pengujian manual di konsol. Tidak menyimpan rahasia.
  window.SMIC = { router, store: appStore, version: VERSION };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
