# Social Media Management & Intelligence Center (SMIC)

Pusat kendali untuk memantau, mengelola, dan menganalisis akun media sosial dari satu dashboard.
Aplikasi web statis (PWA) yang berjalan di GitHub Pages, dengan backend opsional untuk AI dan OAuth.

**Versi sekarang:** 0.9.0 — siap pakai lokal, build & enkripsi HTML. Lihat `CHANGELOG.md`.

## Prinsip proyek

1. Tidak ada tombol dekorasi. Tombol hanya muncul jika fungsinya berjalan.
2. Tidak ada statistik palsu. Data contoh diberi label `DEMO`.
3. Tidak ada API key di frontend. Rahasia hanya ada di backend.
4. Kejujuran kapabilitas. Setiap platform menampilkan status dukungan nyata.
5. Semua fitur inti bekerja offline dengan data lokal.

## Struktur folder

| Folder | Isi |
|---|---|
| `index.html` | Satu-satunya halaman HTML (target enkripsi di Fase 12) |
| `manifest.json`, `service-worker.js` | PWA. **Tidak pernah dienkripsi** |
| `css/` | `tokens.css` (variabel), `base.css` (elemen dasar), komponen menyusul |
| `js/` | `app.js` (bootstrap), lalu `db/`, `core/`, `services/`, `modules/`, `ai/`, `integrations/` |
| `config/` | `app-config.js` (konfigurasi global), `platforms.js` (matriks kapabilitas) |
| `backend/` | Cloudflare Worker untuk AI dan OAuth (Fase 6–7) |
| `docs/` | Dokumen arsitektur, data model, matriks API, panduan |
| `scripts/` | Skrip bantu build, ikon, enkripsi |
| `tests/` | Uji unit modul murni (Fase 11) |
| `assets/icons/` | Ikon PWA 48–512 px + maskable |

## Menjalankan secara lokal

Service worker hanya berjalan di `localhost` atau HTTPS. Jalankan server statis, jangan buka `file://`.

```bash
# Opsi 1: Python (biasanya sudah terpasang)
python3 -m http.server 3000

# Opsi 2: Node
npx serve . -l 3000
```

Buka `http://localhost:3000`.

## Menguji

1. Desktop: sidebar terlihat, halaman Dashboard memuat 14 kartu KPI bernilai “—”.
2. Klik Pengaturan → pilih tema Terang/Gelap/Sistem dan warna aksen: tampilan berubah dan bertahan setelah muat ulang.
3. Mobile (lebar < 1024 px): tombol menu membuka sidebar, backdrop menutupnya, Escape menutupnya.
4. Halaman Komponen UI: tombol toast, modal, dialog konfirmasi, dan dropdown berfungsi.
5. Item menu bertanda fase tidak dapat diklik dan menampilkan alasan saat kursor berhenti di atasnya.
6. DevTools → Application → Service Workers: worker `activated`. Mode Offline: Dashboard tetap terbuka.
7. Pengaturan → kartu **Database lokal**: badge “Aktif”, versi skema 1, 21 store. Tombol **Uji tulis & baca** memberi toast berhasil.
8. Ubah URL menjadi `#/halaman-salah`: aplikasi kembali ke Dashboard dengan pesan peringatan.
9. DevTools → Application → IndexedDB → `smic_db`: 21 object store terlihat.
10. Akun → **Tambah akun** → isi nama dan platform → simpan: kartu akun muncul.
11. **Input metrik** → isi followers dan likes → simpan: kartu akun menampilkan followers, dan Dashboard menampilkan angka nyata.
12. Ubah periode Dashboard: nilai berubah sesuai rentang tanggal metrik.
13. Hapus akun: metriknya ikut terhapus, kartu kembali kosong.
14. Konten → tambah konten dengan jadwal → muncul di halaman Konten dan di Kalender.
15. Kalender → seret kartu ke tanggal lain → jadwal berubah.
16. Backup → buat & unduh → berkas JSON terunduh, riwayat bertambah.
17. Backup dengan password → berkas terenkripsi; pulihkan meminta password.
18. Media → unggah gambar → kartu muncul dengan thumbnail.
19. Laporan → pilih jenis dan periode → tabel terisi; Ekspor CSV mengunduh berkas.
20. Notifikasi → Periksa sekarang → notifikasi dari data muncul; penanda di sidebar ikut berubah.
21. Analitik → pilih periode → kartu, grafik, dan dua tabel terisi dari metrik.
22. Audiens → batang per platform dan per grup muncul; tiga kartu “Butuh API” tanpa angka.
23. Kompetitor → tambah, snapshot, riwayat, perbandingan.
24. Kampanye → buat, edit, filter, hapus; ROI dihitung.
25. Asisten konten → prompt tersimpan, salin, kirim nonaktif bila backend kosong.
26. Build: `npm run build` lalu `SMIC_HTML_PASSWORD=... npm run encrypt`.
## Roadmap

| Fase | Isi | Status |
|---|---|---|
| 1 | Perencanaan & dokumen keputusan | Selesai |
| 2 | Inisialisasi proyek, shell, PWA dasar | Selesai |
| 3 | UI/UX: sidebar, header, komponen, tema | Selesai |
| 4 | Core: router, store, database, migrasi | Selesai |
| 5 | Akun + metrik manual + KPI dashboard | Selesai |
| 5b | Konten dan kalender | Selesai |
| 5c | Media, laporan, notifikasi | Selesai |
| 5d | Analitik dan audiens | Selesai |
| 6 | Asisten konten (prompt + backend opsional) | Selesai (UI) |
| 7 | Kompetitor dan Kampanye (manual) | Selesai |
| 8 | Build, enkripsi HTML, deploy | Selesai (skrip + workflow) |
| 6+ | AI nyata dengan backend Worker | Belum (butuh backend) |
| 7+ | Koneksi platform (OAuth/API) | Belum (butuh izin platform) |
