# 04 — Panduan Instalasi PWA

> Status: kerangka. Diisi dan diuji pada Fase 9.

Rencana isi:
1. Syarat: HTTPS (GitHub Pages sudah HTTPS).
2. Chrome Android: buka URL → menu ⋮ → "Tambahkan ke layar utama" → konfirmasi.
3. Edge Android: menu → "Aplikasi" → "Instal situs ini".
4. Samsung Internet: menu → "Tambahkan halaman ke" → "Layar utama".
5. Firefox Android: menu → "Pasang" atau "Tambahkan ke layar utama" (dukungan terbatas).
6. iOS Safari: tombol Bagikan → "Tambahkan ke Layar Utama".
7. Cara memeriksa: buka DevTools → Application → Manifest, dan Lighthouse → PWA.
8. Masalah umum: tombol pasang tidak muncul (sudah terpasang, atau manifest tidak valid),
   ikon tidak muncul (path ikon salah), layar putih (service worker cache basi → hapus cache).
