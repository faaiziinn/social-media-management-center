/**
 * js/ui/nav.js
 * Perilaku sidebar: buka/tutup di mobile, ringkas di desktop, dan penanda
 * alasan pada tombol yang belum aktif.
 *
 * Perpindahan halaman TIDAK lagi ada di sini. Router (js/core/router.js)
 * yang membaca hash, menampilkan halaman, dan menandai menu aktif.
 */

import { STORAGE_KEYS } from '../../config/app-config.js';

const els = {
  shell: document.getElementById('app-shell'),
  sidebar: document.getElementById('sidebar'),
  backdrop: document.getElementById('sidebar-backdrop'),
  toggle: document.getElementById('sidebar-toggle'),
  close: document.getElementById('sidebar-close'),
};

const desktopQuery = window.matchMedia('(min-width: 1024px)');

export function isMobile() {
  return !desktopQuery.matches;
}

export function openSidebar() {
  if (!els.sidebar) return;
  els.sidebar.classList.add('is-open');
  if (els.backdrop) els.backdrop.hidden = false;
  els.toggle?.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
  els.sidebar.querySelector('.nav-link:not(:disabled)')?.focus({ preventScroll: true });
}

export function closeSidebar() {
  if (!els.sidebar) return;
  els.sidebar.classList.remove('is-open');
  if (els.backdrop) els.backdrop.hidden = true;
  els.toggle?.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
}

function toggleSidebar() {
  if (els.sidebar?.classList.contains('is-open')) closeSidebar();
  else openSidebar();
}

/** Ringkas sidebar menjadi ikon saja (desktop) dan simpan pilihannya. */
export function setCollapsed(collapsed) {
  els.shell?.classList.toggle('is-collapsed', collapsed);
  const checkbox = document.getElementById('sidebar-collapse');
  if (checkbox) checkbox.checked = collapsed;
  try {
    localStorage.setItem(STORAGE_KEYS.sidebar, collapsed ? 'collapsed' : 'full');
  } catch (error) {
    /* LocalStorage dapat diblokir; abaikan. */
  }
}

export function isSidebarCollapsed() {
  return els.shell?.classList.contains('is-collapsed') ?? false;
}

/**
 * Tombol disabled tidak memicu event klik, jadi alasan tidak dapat ditampilkan
 * lewat toast. Alasan dipasang sebagai `title` agar terbaca saat kursor
 * berhenti di atas tombol.
 */
function initDisabledReasons() {
  document.querySelectorAll('[data-disabled-reason]').forEach((el) => {
    el.setAttribute('title', el.dataset.disabledReason);
  });
}

export function initSidebar() {
  els.toggle?.addEventListener('click', toggleSidebar);
  els.close?.addEventListener('click', closeSidebar);
  els.backdrop?.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && els.sidebar?.classList.contains('is-open')) closeSidebar();
  });

  desktopQuery.addEventListener('change', (event) => {
    if (event.matches) closeSidebar();
  });

  try {
    if (localStorage.getItem(STORAGE_KEYS.sidebar) === 'collapsed') setCollapsed(true);
  } catch (error) {
    /* abaikan */
  }

  initDisabledReasons();
}
