# 06 — Enkripsi HTML

> Status: kerangka. Diisi dan diuji pada Fase 12.

Rencana isi:
1. Yang dienkripsi: **hanya** `index.html`. Hasilnya halaman loader + ciphertext.
2. Yang tidak dienkripsi: `manifest.json`, `service-worker.js`, `offline.html`, `404.html`,
   seluruh `css/`, `js/`, `config/`, dan aset. Browser dan service worker harus membacanya.
3. Alur: password → PBKDF2 (310.000 iterasi, SHA-256) → AES-GCM 256.
   Kunci tidak disimpan. Verifikasi lewat percobaan dekripsi (GCM mengembalikan error jika salah).
4. Peringatan jujur: enkripsi HTML menyembunyikan markup, bukan mengamankan aplikasi.
   JavaScript tetap terbaca. Tidak ada rahasia yang boleh ada di frontend.
5. Syarat kompatibilitas: tanpa handler inline (`onclick`), id/class tidak diacak,
   CSP mengizinkan sumber daya yang dipakai, service worker meng-cache loader.
6. Skrip: `npm run build` lalu `npm run encrypt`. Dua langkah terpisah.
7. Verifikasi: `npm run verify` memeriksa manifest valid, service worker valid,
   path relatif, dan tidak ada string mirip rahasia di output.
8. Uji setelah enkripsi: aplikasi terbuka, login password benar/salah, routing jalan,
   IndexedDB terbaca, backup berjalan, PWA dapat dipasang, offline berfungsi.
