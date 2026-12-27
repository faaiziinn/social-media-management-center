# 03 — Matriks API Platform

Diperiksa: Desember 2026, dari dokumentasi resmi.
Isi file `config/platforms.js` harus selalu sama dengan tabel ini.
Periksa ulang sebelum mengajukan aplikasi developer: syarat platform berubah tanpa pemberitahuan.

| Platform | Publikasi | Format | Analitik | Syarat | Catatan |
|---|---|---|---|---|---|
| Instagram (Graph API) | Ya, akun profesional | foto, video, reels, stories, carousel. Tidak ada teks-saja | Ya, termasuk demografi (≥100 follower) | Meta App Review; jalur Facebook Login butuh Advanced Access + Business Verification | 50 post / 24 jam |
| Facebook Page | Ya | teks/tautan, foto, video, reels, stories | Ya (demografi ≥100 orang) | `pages_manage_posts`, App Review | Perlu peran pada Page |
| TikTok (Content Posting API) | Ya | video, foto | **Tidak** (hanya status posting) | Persetujuan `video.publish` + audit | Tanpa audit: post privat, maks 5 pengguna / 24 jam |
| YouTube (Data API v3 + Analytics API) | Ya (upload video) | video, shorts | Ya: views, likes, watch time, demografi, laporan reach/CTR | OAuth + audit kepatuhan | Kuota 10.000 unit/hari; upload 1.600 unit; proyek belum terverifikasi → privat |
| X (API v2) | Ya | teks, foto, video, GIF, polling | Sebagian (metrik post). Engagement API = Enterprise | Akun developer, kredit berbayar | $0.015/post; $0.20 jika berisi URL; endpoint follow/like/quote dihapus dari tier self-serve |
| Threads | Ya | teks, gambar, video, carousel | Ya (views, likes, replies, reposts, shares) | `threads_content_publish` + App Review | 250 post / 24 jam |
| Pinterest (API v5) | Ya | gambar, video | Ya (impresi, saves, klik keluar) | Akun bisnis + Standard access | Trial: pin hanya terlihat pembuat; 1.000 req/hari |
| LinkedIn (Marketing API) | Ya setelah akses disetujui | teks, gambar, video, dokumen, artikel, multi-gambar, polling | Ya dengan izin | Community Management API | Development: 500 panggilan/hari |
| Telegram (Bot API) | Ya | teks, media, album | **Tidak ada** | Bot token, bot sebagai admin channel | Metrik diisi manual |

## Sumber resmi

- Instagram: https://developers.facebook.com/docs/instagram-platform/overview
- Facebook Pages: https://developers.facebook.com/docs/pages/overview
- TikTok: https://developers.tiktok.com/doc/content-posting-api-get-started
- YouTube: https://developers.google.com/youtube/v3/docs/videos/insert
- X: https://docs.x.com/x-api/getting-started/pricing
- Threads: https://developers.facebook.com/docs/threads/get-started
- Pinterest: https://developers.pinterest.com/docs/getting-started/getting-access
- LinkedIn: https://learn.microsoft.com/linkedin/marketing/increasing-access
- Telegram: https://core.telegram.org/bots/api

## Konsekuensi untuk aplikasi

1. TikTok dapat publikasi (setelah audit) tetapi tidak dapat analitik. Metrik TikTok = input manual.
2. X dikenai biaya per post. UI menampilkan perkiraan biaya sebelum publikasi. Default X = pengingat manual.
3. Instagram, Facebook, Threads, YouTube, LinkedIn, Pinterest, TikTok memerlukan persetujuan.
   Connector ditulis dengan status `requires_approval` dan tidak mengklaim terhubung.
4. Statistik privat kompetitor tidak tersedia di API mana pun. Modul kompetitor hanya memakai
   angka yang terlihat publik atau input manual.
5. Semua respons API menyimpan `source` dan `fetchedAt`, dan UI menampilkan keduanya.
