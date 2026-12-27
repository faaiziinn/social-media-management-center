# 10 — Panduan Analitik dan Audiens

## 1. Sumber data

Kedua halaman memakai store yang sama:

- `accounts` — daftar akun, platform, grup.
- `metricsDaily` — satu baris angka per akun per tanggal.
- `content` — status konten.

Tidak ada API platform. Angka berasal dari input manual atau impor berkas backup.

## 2. Halaman Analitik

Periode: 7, 30, atau 90 hari.

| Bagian | Isi |
|---|---|
| Kartu ringkasan | followers terakhir, pertumbuhan, pertumbuhan %, reach, impressions, engagement, engagement rate, jumlah akun dengan data |
| Grafik followers | batang total followers per titik waktu dalam periode |
| Tabel per akun | followers, pertumbuhan, reach, engagement, rate per akun |
| Tabel per platform | angka gabungan semua akun pada platform yang sama |
| Deteksi penurunan | hari dengan penurunan engagement ≥ 30% dibanding hari sebelumnya |
| Status konten | jumlah konten per status |

Rumus:

- Engagement = likes + komentar + shares + saves.
- Engagement rate = engagement / reach; bila reach 0, memakai impressions.
- Pertumbuhan % = (followers akhir − followers awal) / followers awal × 100.

Nilai kosong ditulis “—”, bukan 0.

## 3. Halaman Audiens

| Bagian | Isi |
|---|---|
| Kartu ringkasan | total followers, pertumbuhan, pertumbuhan %, engagement rate |
| Batang per platform | followers tiap platform, dibandingkan dengan platform terbesar |
| Batang per grup | followers tiap grup akun, termasuk “Tanpa grup” |
| Kartu “belum tersedia” | demografi, waktu aktif, retensi — diberi label **Butuh API** |

Demografi, waktu aktif audiens, dan retensi tidak dapat dihitung dari data lokal.
Data itu hanya tersedia lewat insight API platform resmi (Fase 7).

## 4. Cara menguji

1. Isi metrik dua akun dengan platform berbeda untuk hari ini dan 8 hari lalu.
2. Buka Analitik, pilih **7 hari**: followers, reach, dan engagement harus sama dengan jumlah manual.
3. Ganti ke **90 hari**: angka bertambah karena mencakup baris lama.
4. Turunkan likes satu akun drastis pada tanggal terbaru → Analitik menampilkan baris di “Deteksi penurunan” bila total turun ≥ 30%.
5. Buka Audiens: batang per platform dan per grup terisi. Tiga kartu “Butuh API” tidak menampilkan angka.
6. Perkecil jendela ke 360 px: halaman tidak bergulir mendatar; tabel digeser di dalam kotaknya sendiri.
