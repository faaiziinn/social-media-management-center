# 11 — Build, Enkripsi HTML, dan Deploy

## 1. Build lokal

```bash
npm run build
```

Hasil ada di `dist/`. Skrip menyalin semua berkas kecuali `.git`, `node_modules`, `dist`, `shots`, `scripts`, dan berkas tersembunyi kecuali `.github`. Waktu build ditulis ke `config/app-config.js` (`BUILD.createdAt`).

## 2. Enkripsi index.html (opsional)

Hanya `index.html` yang dienkripsi. Berkas JS/CSS tetap terbaca.

```bash
SMIC_HTML_PASSWORD='kata-sandi-kuat' npm run encrypt
```

Kata sandi diambil dari env `SMIC_HTML_PASSWORD` (min 8 karakter). Jangan tulis kata sandi ke berkas. Skrip memakai PBKDF2-SHA-256 (310.000 iterasi) + AES-256-GCM. Hasilnya `dist/index.html` berubah menjadi loader yang meminta kata sandi.

Untuk membuka kembali, pengguna memasukkan kata sandi yang sama. Salah sandi = gagal dekripsi.

## 3. Deploy ke GitHub Pages

1. Buat repo GitHub dan push branch `main`.
2. Di Settings → Pages, pilih "GitHub Actions" sebagai sumber.
3. Workflow `.github/workflows/pages.yml` akan jalan otomatis saat push.
4. Bila memakai subpath (`https://user.github.io/nama-repo/`), `BASE_PATH` dihitung otomatis dari URL, jadi tidak perlu diubah.
5. Untuk enkripsi di CI, tambahkan secret repo `SMIC_HTML_PASSWORD` dan ubah step build menjadi `npm run build && SMIC_HTML_PASSWORD=${{ secrets.SMIC_HTML_PASSWORD }} npm run encrypt`.

## 4. Catatan

- Jangan commit `dist/`. Tambahkan ke `.gitignore` bila perlu.
- Enkripsi HTML bukan pengganti autentikasi server. Siapa pun dengan sandi bisa membuka.
- Rahasia API tetap di backend Worker, bukan di frontend.
