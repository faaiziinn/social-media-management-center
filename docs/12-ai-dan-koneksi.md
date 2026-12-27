# 12 — AI dan Koneksi Platform

## 1. Asisten konten (UI selesai)

- Halaman `#/ai-assistant` menyimpan perpustakaan prompt di store `aiPrompts`.
- Template memakai placeholder: `{topik}`, `{audiens}`, `{nada}`, `{panjang}`, `{platform}`, `{tujuan}`.
- Tombol "Salin prompt" menyalin prompt final ke papan klip.
- Tombol "Kirim ke AI" nonaktif bila `BACKEND_URL` kosong. Permintaan dan respons dicatat di store `aiRequests`.

## 2. Mengaktifkan AI nyata

1. Buat Cloudflare Worker (atau backend lain) dengan endpoint `POST /ai/generate`.
   Body masuk: `{ prompt, purpose }`. Body keluar: `{ text }`.
2. Simpan API key sebagai secret Worker, jangan di frontend.
3. Isi `BACKEND_URL` di `config/app-config.js` dengan alamat Worker.
4. Ubah `FEATURES.ai` menjadi `true`.
5. Deploy ulang.

Tanpa langkah ini, aplikasi tetap bisa dipakai untuk menyusun dan menyalin prompt.

## 3. Koneksi platform (OAuth/API)

- Halaman Pengaturan menampilkan daftar platform dengan status "Belum terhubung".
- Menghubungkan akun platform memerlukan persetujuan developer platform (Meta App Review, TikTok audit, YouTube audit, LinkedIn Community Management, Pinterest Standard).
- Setelah disetujui, implementasi OAuth dilakukan di backend Worker. Frontend hanya menyimpan status dan memanggil endpoint backend.
- `FEATURES.apiConnectors` tetap `false` sampai OAuth berjalan.

## 4. Yang tidak boleh dilakukan

- Jangan taruh API key, token, atau client secret di `config/app-config.js` atau berkas frontend.
- Jangan menampilkan angka yang tidak berasal dari data nyata. Kartu yang tidak tersedia harus bertanda "Butuh API" dan bernilai "—".
