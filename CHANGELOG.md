# Changelog

## [0.9.0] — Siap pakai lokal + build & enkripsi

### Ditambahkan
- Halaman **Kompetitor**: tambah kompetitor, simpan snapshot angka publik, riwayat per kompetitor, perbandingan follower.
- Halaman **Kampanye**: nama, tujuan, status, periode, anggaran/biaya/pendapatan, ROI, tautan konten, filter status.
- Halaman **Asisten konten**: perpustakaan prompt dengan placeholder, salin prompt, kirim ke backend AI bila `BACKEND_URL` diisi. Tanpa backend, tombol kirim nonaktif dan alasannya ditampilkan.
- Panel **Koneksi platform** di Pengaturan: daftar platform dengan status "Belum terhubung" (jujur, tanpa koneksi palsu).
- `scripts/build.mjs`: membuat `dist/` untuk deploy statis.
- `scripts/encrypt-html.mjs`: mengenkripsi `dist/index.html` dengan PBKDF2-SHA-256 + AES-256-GCM. Kata sandi dari env `SMIC_HTML_PASSWORD`.
- `.github/workflows/pages.yml`: deploy GitHub Pages lewat Actions.
- `package.json` dengan skrip `build`, `encrypt`, `check`.

### Diubah
- Versi aplikasi 0.9.0; `CACHE_VERSION` service worker naik.
- Menu Kompetitor, Kampanye, dan Asisten konten aktif.

### Catatan penting
- **AI** butuh backend. Isi `BACKEND_URL` di `config/app-config.js` setelah Worker jalan.
- **Koneksi platform (OAuth/API)** butuh persetujuan developer platform. Belum aktif.
- Jangan taruh API key di frontend. Simpan rahasia sebagai secret Worker / secret repo.

## [0.7.0] — Fase 5d: Analitik dan Audiens

### Ditambahkan
- Halaman **Analitik**: 8 kartu ringkasan, grafik followers, tabel per akun, tabel per platform, deteksi penurunan engagement > 30%, sebaran status konten.
- Halaman **Audiens**: ringkasan, followers per platform dan per grup, tiga kartu "Butuh API" (demografi, waktu aktif, retensi).
- `js/services/analytics.js`: `growthPercent()`, `byPlatform()`, `dailyTotals()`, `detectAnomalies()`.
- `js/modules/analytics.js`, `js/modules/audience.js`.

### Dibersihkan
- `js/modules/media.js`: hapus impor dan state yang tidak dipakai.
- `js/services/notifications.js`: hapus ekspor ulang `latestSnapshot`.
- `js/modules/notifications.js`: ekspor ulang hanya `updateNavBadge`.

## [0.6.0] — Fase 5c: Media, Laporan, Notifikasi

### Ditambahkan
- Halaman **Media**: unggah banyak berkas, thumbnail, pratinjau, unduh, hapus, cari, filter.
- Halaman **Laporan**: per akun, harian, sebaran konten; periode 7/30/90; ekspor CSV; cetak.
- Halaman **Notifikasi**: aturan dari data nyata, filter, tandai dibaca, hapus, 6 pengaturan jenis, badge sidebar.

## [0.5.2] — Fase 5b: Kalender, Backup, UX

### Ditambahkan
- Kalender bulanan interaktif, drag-drop jadwal, agenda hari terpilih.
- Backup & Restore: ekspor JSON, enkripsi AES-GCM opsional, impor gabung/ganti, validasi, riwayat.

## [0.5.0] — Fase 5: data nyata

### Ditambahkan
- CRUD akun, grup, label, status, metrik harian.
- Dashboard KPI dari metrik tersimpan.
- IndexedDB sebagai penyimpanan utama.
