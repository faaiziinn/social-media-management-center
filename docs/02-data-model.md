# 02 — Data Model

Kontrak data versi 1. Nama store dan field tidak berubah setelah Fase 4.
Perubahan dilakukan lewat migrasi bernomor.

Database: IndexedDB `smic_db`. Key: `id` (string UUID v4).
Penulisan hanya lewat `js/db/repositories.js`.

Implementasi memakai IndexedDB asli (tanpa Dexie) karena proyek berjalan tanpa
bundler dan tanpa dependensi. Semua akses data melewati `repositories.js`,
jadi penggantian ke Dexie atau ke backend cloud tidak mengubah modul aplikasi.

## Store

| Store | Field inti | Index |
|---|---|---|
| `accounts` | platform, handle, displayName, groupId, labels[], avatarRef, status, lastSyncAt, followers, following, postCount, mode | platform, groupId, status |
| `accountGroups` | name, color, description | name |
| `content` | title, caption, description, hashtags[], type, status, accountIds[], categoryId, tags[], mediaIds[], scheduledAt, publishedAt, notes, stats | status, scheduledAt, type, tags (multiEntry) |
| `contentRevisions` | contentId, snapshot, createdAt, note | contentId |
| `schedules` | contentId, accountId, runAt, repeatRule, status, publishMode, failReason | runAt, contentId |
| `media` | name, mime, size, folderId, tags[], blob, width, height, duration, usedByContentIds[] | folderId, mime |
| `mediaFolders` | name, parentId | parentId |
| `categories` | name, color, kind | kind |
| `metricsDaily` | accountId, date, followers, following, views, reach, impressions, likes, comments, shares, saves, source, fetchedAt | accountId+date |
| `metricsContent` | contentId, accountId, date, views, reach, avgViewDuration, completionRate, ctr | contentId |
| `campaigns` | name, goal, status, budget, startAt, endAt, platformIds[], audience, contentIds[] | status |
| `competitors` | platform, handle, groupId, note | platform |
| `competitorSnapshots` | competitorId, date, followers, posts, topContents[] | competitorId+date |
| `trendSnapshots` | platform, region, language, topic, score, source, fetchedAt | platform, fetchedAt |
| `aiPrompts` | title, role, body, tags[], builtIn | tags (multiEntry) |
| `aiRequests` | provider, model, purpose, promptTokens, completionTokens, costUsd, status, createdAt | createdAt, purpose |
| `notifications` | type, title, body, level, read, createdAt, link | createdAt, read |
| `backups` | createdAt, scope, size, encrypted, checksum, format, auto | createdAt |
| `settings` | key, value | — |
| `syncLog` | accountId, startedAt, finishedAt, result, errorCode, items | accountId |
| `auditLog` | action, entity, entityId, at, meta | at |

## LocalStorage (hanya preferensi)

`theme`, `accent`, `locale`, `sidebar`, `lastRoute`, `dbVersion`, `updateDismissed`.
Awalan kunci: `smic.` (lihat `STORAGE_KEYS` di `config/app-config.js`).
Tidak ada data bisnis di sini.

## Enum

- `content.type`: photo, video, reels, shorts, stories, carousel, infographic, article, text, live
- `content.status`: idea, planning, draft, in_review, approved, scheduled, published, failed, archived
- `schedules.publishMode`: auto, manual_reminder
- `accounts.mode`: demo, local, connected
- `metricsDaily.source`: manual, api, demo

## Definisi metrik

Agar angka tidak berbeda antar halaman:

- **Engagement** = likes + comments + shares + saves
- **Engagement rate** = engagement / penyebut × 100, dengan penyebut = reach; jika reach kosong
  pakai impressions; jika keduanya kosong tampilkan `—`.
- **Pertumbuhan follower** = followers(akhir) − followers(awal) pada rentang.
- **Persentase pertumbuhan** = selisih / followers(awal) × 100; jika awal 0 atau kosong, tampilkan `—`.
- **Completion rate** = rata-rata durasi tonton / durasi video × 100.
- Semua pembulatan: bilangan bulat untuk hitungan, satu desimal untuk persen.

## Migrasi

`js/db/schema.js` menyimpan `DB_VERSION` dan peta `migrations[versi]`.
Saat versi naik: buat backup otomatis → jalankan migrasi berurutan → tulis `auditLog`.
Migrasi tidak boleh menghapus data lama tanpa menyalinnya lebih dulu.
