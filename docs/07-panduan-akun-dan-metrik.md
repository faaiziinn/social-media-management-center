# 07 — Panduan Modul Akun dan Metrik Harian

Dokumen ini menjelaskan cara memakai halaman Akun dan bagaimana angka sampai ke Dashboard.

## 1. Alur data

```
Form akun        → store accounts
Form metrik      → store metricsDaily (satu baris per akun per tanggal)
services/analytics.js → ringkasan untuk rentang tanggal
Dashboard        → 14 kartu KPI + grafik followers
```

Tidak ada data contoh otomatis. Semua angka berasal dari input pengguna.
Akun uji harus diberi status **DEMO** agar terlihat jelas.

## 2. Menambah akun

1. Buka menu **Akun** → **Tambah akun**.
2. Pilih platform. Daftar platform dan dukungannya ada di `config/platforms.js`.
3. Isi nama tampilan (wajib) dan username (opsional, tanpa `@`).
4. Pilih grup dan isi label bila perlu. Label dipisah koma.
5. Pilih status koneksi:
   - **Lokal (input manual)** — dipakai sekarang.
   - **DEMO** — untuk data uji, ditandai kuning.
   - **Terhubung API** — belum berpengaruh sampai Fase 7.
   - **Bermasalah** — untuk menandai akun yang perlu perhatian.
6. Simpan. Kartu akun muncul di daftar.

## 3. Mengelola grup

Tombol **Kelola grup** membuka dialog berisi:

- Form tambah grup: nama + warna.
- Daftar grup: ubah nama, simpan, hapus.

Menghapus grup tidak menghapus akun. Akun yang memakainya menjadi tanpa grup.

## 4. Input metrik harian

1. Klik **Input metrik** pada kartu akun.
2. Tanggal bawaan = hari ini. Tanggal yang sama akan **memperbarui** baris yang ada.
3. Isi minimal satu angka. Kosongkan angka yang tidak diketahui — jangan isi 0 bila tidak yakin.
4. Pilih sumber data: manual, API, atau DEMO.
5. Simpan.

Contoh isian yang wajar untuk satu hari:

| Field | Contoh |
|---|---|
| followers | 12450 |
| following | 320 |
| postCount | 180 |
| views | 8200 |
| reach | 6100 |
| impressions | 9400 |
| likes | 480 |
| comments | 36 |
| shares | 22 |
| saves | 64 |

## 5. Cara Dashboard menghitung

- **Followers, following, postingan**: nilai terakhir dalam rentang periode.
- **Views, reach, impressions, likes, komentar, shares, saves**: jumlah seluruh baris dalam rentang.
- **Engagement** = likes + komentar + shares + saves.
- **Engagement rate** = engagement / reach × 100. Bila reach kosong, penyebut memakai impressions. Bila keduanya kosong, tampil “—”.
- **Pertumbuhan followers** = followers terakhir − followers pertama dalam rentang.
- Periode: hari ini, 7, 30, atau 90 hari.

## 6. Menghapus akun

Tombol **Hapus** menampilkan konfirmasi. Setelah disetujui:

1. Semua baris `metricsDaily` akun dihapus.
2. Record akun dihapus.
3. Catatan masuk ke `auditLog`.

Tindakan ini tidak dapat dibatalkan. Backup tersedia pada Fase 8.

## 7. Batasan saat ini

- Belum ada impor CSV. Input masih manual per akun per tanggal.
- Belum ada koneksi API. Angka tidak bertambah sendiri.
- Grafik memakai batang CSS, bukan library grafik.
- Metrik konten per postingan (`metricsContent`) belum dipakai.

## 8. Cara menguji

1. Tambah dua akun dengan platform berbeda.
2. Isi metrik hari ini untuk akun pertama: followers 1000, reach 500, likes 50.
3. Buka Dashboard, pilih periode **Hari ini**: followers 1.000, reach 500, likes 50, engagement 50, engagement rate 10%.
4. Isi metrik kemarin untuk akun yang sama dengan followers 900: pilih **7 hari**, pertumbuhan followers menjadi +100.
5. Tambah akun kedua tanpa metrik: nilai akun kedua tidak menambah angka, dan dashboard tetap benar.
6. Hapus akun pertama: KPI turun dan grafik hilang bila tidak ada data lain.
