/**
 * js/core/router.js
 * Router berbasis hash untuk aplikasi statis di GitHub Pages.
 *
 * Format URL: #/nama-halaman?kunci=nilai
 * Hash dipakai (bukan History API) karena GitHub Pages tidak dapat menangani
 * rute dalam pada server statis. Dengan hash, muat ulang selalu berhasil.
 *
 * Tugas router:
 * 1. Membaca hash, mencari rute terdaftar.
 * 2. Menampilkan satu elemen .page[data-page=...].
 * 3. Memperbarui judul dokumen, breadcrumb, dan menu aktif.
 * 4. Memberi tahu modul lewat event 'route:change' saat halaman berganti.
 */

import { appStore } from './store.js';
import { toast } from '../ui/components.js';

const routes = new Map();
let fallbackName = 'overview';
let onNavigate = null;
let notFoundShown = false;

/** Daftarkan rute. `config`: {title, group, requires?} */
export function register(name, config = {}) {
  routes.set(name, { title: config.title || name, group: config.group || '', requires: config.requires || null });
}

/** Daftar nama rute terdaftar. */
export function list() {
  return Array.from(routes.keys());
}

/** Baca hash saat ini menjadi {name, query}. */
export function parse(hash = location.hash) {
  const raw = String(hash).replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const name = (pathPart || '').trim() || fallbackName;
  const query = {};
  if (queryPart) {
    new URLSearchParams(queryPart).forEach((value, key) => {
      query[key] = value;
    });
  }
  return { name, query };
}

/** Bangun hash dari nama dan query. */
export function build(name, query = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const suffix = params.toString();
  return `#/${name}${suffix ? `?${suffix}` : ''}`;
}

/** Pindah halaman. `replace` = true menimpa riwayat, bukan menambah. */
export function navigate(name, { query = {}, replace = false } = {}) {
  const hash = build(name, query);
  if (location.hash === hash) {
    render();
    return;
  }
  if (replace) {
    const url = `${location.pathname}${location.search}${hash}`;
    history.replaceState(null, '', url);
    render();
  } else {
    location.hash = hash;
  }
}

/** Rute yang sedang aktif. */
export function current() {
  return parse().name;
}

/** Tampilkan halaman sesuai hash saat ini. */
function render() {
  const { name, query } = parse();
  const route = routes.get(name);
  const resolvedName = route ? name : fallbackName;
  const resolvedRoute = route || routes.get(fallbackName);

  if (!route) {
    if (!notFoundShown) {
      notFoundShown = true;
      toast(`Halaman "${name}" tidak ada. Kembali ke ${resolvedRoute?.title || 'dashboard'}.`, {
        type: 'warn',
        title: 'Rute tidak ditemukan',
      });
    }
    // Ganti hash tanpa menambah riwayat agar tombol kembali tidak berputar.
    const url = `${location.pathname}${location.search}${build(fallbackName)}`;
    history.replaceState(null, '', url);
  }

  // Tampilkan hanya satu halaman.
  document.querySelectorAll('.page[data-page]').forEach((section) => {
    section.hidden = section.dataset.page !== resolvedName;
  });

  // Menu aktif.
  document.querySelectorAll('.nav-link[data-target]').forEach((link) => {
    if (link.dataset.target === resolvedName) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const meta = resolvedRoute || { title: resolvedName, group: '' };
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = meta.title;
  const crumbEl = document.getElementById('breadcrumb');
  if (crumbEl) crumbEl.textContent = meta.group;
  document.title = `${meta.title} — SMIC`;

  appStore.setState({ route: resolvedName, routeQuery: query }, 'route');
  window.scrollTo({ top: 0, behavior: 'auto' });

  document.dispatchEvent(
    new CustomEvent('route:change', { detail: { name: resolvedName, query, meta } })
  );

  onNavigate?.(resolvedName);
}

/**
 * Mulai router.
 * @param {{fallback?: string, onNavigate?: (name: string) => void}} [options]
 */
export function start({ fallback, onNavigate: navigateCallback } = {}) {
  if (fallback && routes.has(fallback)) fallbackName = fallback;
  onNavigate = navigateCallback || null;

  // Klik pada tombol menu sidebar atau elemen apa pun dengan data-route.
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-target], [data-route]');
    if (!trigger) return;
    if (trigger.disabled) return;
    const name = trigger.dataset.target || trigger.dataset.route;
    if (!name) return;
    event.preventDefault();
    navigate(name);
  });

  window.addEventListener('hashchange', () => {
    notFoundShown = false;
    render();
  });

  // Jika tidak ada hash, tulis hash awal agar URL dapat dibagikan.
  if (!location.hash) {
    history.replaceState(null, '', `${location.pathname}${location.search}${build(fallbackName)}`);
  }

  render();
}
