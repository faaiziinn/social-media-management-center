/**
 * service-worker.js
 * Service worker untuk PWA: cache app shell, fallback offline, deteksi update.
 *
 * PENTING:
 * - File ini berada di root dan TIDAK boleh dienkripsi. Browser harus bisa membacanya.
 * - Jangan cache respons berisi data sensitif (misalnya hasil panggilan AI).
 * - Naikkan CACHE_VERSION setiap rilis agar cache lama dibersihkan.
 * - Daftar PRECACHE harus diperbarui setiap kali ada file inti baru.
 */

const CACHE_VERSION = '0.9.0';
const CACHE_NAME = `smic-static-v${CACHE_VERSION}`;

/** File inti yang disimpan saat install. Path relatif terhadap scope worker. */
const PRECACHE_URLS = [
  './',
  './index.html',
  './offline.html',
  './404.html',
  './manifest.json',
  './css/main.css',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/print.css',
  './js/app.js',
  './js/ui/theme.js',
  './js/ui/components.js',
  './js/ui/nav.js',
  './js/ui/forms.js',
  './js/services/analytics.js',
  './js/modules/accounts.js',
  './js/modules/content.js',
  './js/modules/calendar.js',
  './js/modules/backup-center.js',
  './js/services/crypto.js',
  './js/services/backup.js',
  './js/services/exporter.js',
  './js/services/reports.js',
  './js/services/notifications.js',
  './js/modules/media.js',
  './js/modules/reports.js',
  './js/modules/notifications.js',
  './js/modules/analytics.js',
  './js/modules/audience.js',
  './js/modules/competitors.js',
  './js/modules/campaigns.js',
  './js/modules/assistant.js',
  './js/core/router.js',
  './js/core/store.js',
  './js/db/schema.js',
  './js/db/db.js',
  './js/db/repositories.js',
  './js/modules/dashboard.js',
  './js/modules/settings.js',
  './js/modules/uikit.js',
  './config/app-config.js',
  './config/platforms.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // addAll gagal total jika satu file hilang. Simpan satu per satu agar tahan error.
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response.ok) await cache.put(url, response);
          } catch (error) {
            console.warn('[SW] Gagal menyimpan ke cache:', url, error);
          }
        })
      );
      // Jangan paksa aktivasi; beri tahu UI agar pengguna memilih waktu muat ulang.
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith('smic-static-') && key !== CACHE_NAME).map((key) => caches.delete(key))
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.disable();
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Hanya tangani GET dari origin yang sama.
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigasi halaman: coba jaringan dulu, lalu cache, lalu halaman offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(CACHE_NAME);
          cache.put('./index.html', fresh.clone());
          return fresh;
        } catch (error) {
          const cache = await caches.open(CACHE_NAME);
          const cached = (await cache.match('./index.html')) || (await cache.match('./'));
          return cached || (await cache.match('./offline.html')) || Response.error();
        }
      })()
    );
    return;
  }

  // Aset statis: sajikan dari cache, perbarui di latar belakang.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => null);
      return cached || (await network) || new Response('', { status: 504, statusText: 'Offline' });
    })()
  );
});
