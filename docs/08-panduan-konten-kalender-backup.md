# 08 — Panduan Konten, Kalender, dan Backup

## 1. Konten

Menu **Konten** menyimpan semua ide, draf, jadwal, dan konten terbit.

Field konten: judul (wajib), jenis, status, jadwal, caption, hashtag, tag internal, akun tujuan, catatan.

Jenis: foto, video, reels, shorts, stories, carousel, infografis, artikel, text post, live.
Status: ide, perencanaan, draf, ditinjau, disetujui, terjadwal, terbit, gagal, arsip.

Aksi per konten:

| Tombol | Fungsi |
|---|---|
| Lihat | Pratinjau semua field |
| Ubah | Edit konten |
| Duplikat | Salin menjadi draf baru “(salinan)” |
| Hapus | Hapus permanen dengan konfirmasi |

Pencarian memeriksa judul, caption, tag, dan hashtag. Filter: status, jenis, urutan.

## 2. Kalender

Menu **Kalender** menampilkan konten yang punya `scheduledAt` dalam satu bulan.

- Tombol ‹ / › pindah bulan, “Bulan ini” kembali ke bulan sekarang.
- Klik tanggal kosong: form konten baru dengan tanggal terisi, jam 09.00.
- Klik chip konten: form ubah konten.
- Seret chip ke tanggal lain: jadwal berubah, jam tetap. Status “Ide” otomatis menjadi “Terjadwal”.

Publikasi otomatis belum ada. Jadwal adalah pengingat, bukan perintah kirim.

## 3. Backup

Menu **Backup** membuat satu berkas JSON berisi semua store, kecuali riwayat backup.

Isi berkas: `{ meta, data }`.
`meta` berisi aplikasi, versi aplikasi, versi skema, waktu, jumlah record per store, checksum.

### Tanpa password

Berkas JSON biasa. Siapa pun yang memegang berkas dapat membacanya.

### Dengan password

Berkas terenkripsi:

- Kunci: PBKDF2-SHA256, 310.000 iterasi, salt acak 16 byte.
- Enkripsi: AES-GCM 256 bit, IV acak 12 byte.
- Integritas: checksum SHA-256 atas data.
- Password salah atau berkas diubah: dekripsi gagal dengan pesan jelas.

Password tidak disimpan di mana pun. Bila lupa, berkas tidak dapat dibuka.

### Pemulihan

1. Pilih berkas. Bila terenkripsi, masukkan password.
2. Aplikasi memeriksa: aplikasi asal, versi skema, bentuk data, checksum.
3. Pratinjau menampilkan jumlah record per store.
4. Pilih mode:
   - **Gabung**: record dengan id yang sudah ada dilewati.
   - **Ganti semua**: setiap store dikosongkan lalu diisi dari backup.
5. Konfirmasi. Hasil ditampilkan: berapa ditambahkan, dilewati, dihapus.

Backup sebaiknya dibuat sebelum mode **Ganti semua**.

### Batasan

- Backup hanya berjalan saat aplikasi terbuka.
- Riwayat backup menyimpan metadata, bukan isi berkas.
- Berkas media (foto/video) belum ikut karena modul media belum ada.
