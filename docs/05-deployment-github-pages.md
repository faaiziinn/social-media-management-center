# 05 — Deployment GitHub Pages

> Status: kerangka. Diisi dan diuji pada Fase 13.

Rencana isi:
1. Buat repository `social-media-management-center` (public).
2. Upload project, branch `main`.
3. Settings → Pages → Source: "Deploy from a branch" → `main` / `root`.
4. Atau: Actions workflow untuk build Vite lalu publish `dist/`.
5. Base path: aplikasi memakai path relatif, jadi tidak perlu mengubah apa pun.
   Untuk build Vite, set `base: './'`.
6. File `.nojekyll` wajib agar folder berawalan garis bawah tidak diabaikan.
7. Uji: buka `https://<user>.github.io/social-media-management-center/`.
8. Uji PWA, uji offline, uji update (ubah versi → muat ulang dua kali).
9. Masalah umum: 404 pada aset (path absolut), service worker tidak terdaftar (scope salah),
   cache lama setelah deploy (naikkan `CACHE_VERSION`).
