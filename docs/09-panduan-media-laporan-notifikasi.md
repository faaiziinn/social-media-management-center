# 09 — Panduan Media, Laporan, dan Notifikasi

## 1. Media

Menu **Media** menyimpan berkas di perangkat, di dalam IndexedDB (store `media`).

- Unggah: pilih satu atau beberapa berkas. Maksimum 25 MB per berkas.
- Pratinjau: gambar tampil sebagai thumbnail, video dan audio dapat diputar di modal.
- Hapus: berkas hilang dari database. Tidak ada salinan di server.
- Pencarian: nama berkas dan tag.
- Filter: gambar, video, audio, dokumen.
- Kuota: angka kuota berasal dari `navigator.storage.estimate()`, jadi berbeda tiap perangkat.

Batas nyata: kuota browser. Bila penuh, unggahan gagal dan muncul pesan.

## 2. Laporan

Menu **Laporan** membuat laporan dari data saat ini.

| Jenis | Isi |
|---|---|
| Ringkasan per akun | followers, pertumbuhan, reach, engagement, engagement rate, jumlah hari ada data |
| Total harian | baris per tanggal: akun, followers, reach, impressions, likes, komentar, shares, saves |
| Sebaran konten | jumlah konten per status dan per jenis pada periode |

Langkah:

1. Pilih jenis laporan.
2. Pilih periode: 7, 30, atau 90 hari.
3. Tekan **Buat laporan**. Laporan dibuat ulang otomatis saat jenis atau periode diganti.
4. **Ekspor CSV** mengunduh berkas dengan pemisah koma dan BOM UTF-8 (aman untuk Excel).
5. **Cetak** membuka dialog cetak. Pilih “Simpan sebagai PDF” untuk berkas PDF.

Angka kosong tampil “—” dan tidak dihitung sebagai 0.

## 3. Notifikasi

Menu **Notifikasi** menampilkan pesan yang diturunkan dari data Anda.

| Jenis | Muncul bila |
|---|---|
| Konten terjadwal hari ini | ada konten berstatus terjadwal/disetujui dengan tanggal hari ini |
| Jadwal terlewat | tanggal jadwal sudah lewat dan status belum terbit |
| Akun bermasalah | ada akun berstatus “Bermasalah” |
| Metrik harian belum diisi | akun punya metrik kemarin tetapi belum hari ini |
| Penurunan engagement | engagement 7 hari turun ≥ 20% dibanding 7 hari sebelumnya |
| Pengingat backup | belum ada backup dalam 14 hari |

- Setiap notifikasi memakai kunci tetap, jadi tidak berganda.
- Buka notifikasi dengan tombol **Buka** untuk menuju halaman terkait.
- **Tandai semua dibaca** mengosongkan penanda jumlah di sidebar.
- **Pengaturan jenis** mematikan jenis tertentu. Notifikasi lama tidak dihapus.
- **Periksa sekarang** membuat notifikasi baru tanpa menunggu aplikasi dibuka ulang.
- Tidak ada push notification dari server. Notifikasi hanya dibuat saat aplikasi berjalan.

## 4. Cara menguji

1. Media → unggah satu gambar → kartu muncul dengan thumbnail dan ukuran.
2. Klik Lihat → gambar tampil. Klik Hapus → konfirmasi → kartu hilang.
3. Isi metrik dua akun. Laporan → Ringkasan per akun → dua baris. Ekspor CSV → berkas terunduh.
4. Cetak → dialog cetak menampilkan laporan tanpa sidebar dan tombol.
5. Buat konten dengan jadwal hari ini. Notifikasi → Periksa sekarang → muncul “Konten terjadwal hari ini”.
6. Ubah status satu akun menjadi “Bermasalah” → notifikasi “Akun bermasalah” muncul.
7. Tandai semua dibaca → penanda di sidebar hilang.
