# 01 — Arsitektur Aplikasi

Dokumen ini adalah kontrak. Perubahan di sini harus disengaja, bukan efek samping.

## 1. Bentuk aplikasi

Aplikasi statis (SaaS dashboard) yang disajikan dari GitHub Pages. Tidak ada server aplikasi.
Karena itu ada dua lapis:

| Lapis | Butuh backend | Contoh fitur |
|---|---|---|
| A — Lokal | Tidak | akun manual, konten, kalender, analitik dari data tersimpan, backup, laporan, PWA, offline |
| B — Terhubung | Ya | AI generatif, OAuth, sinkronisasi metrik, publikasi otomatis, cloud storage |

Lapis A adalah target v1.0. Lapis B menyusul per fitur.

## 2. Lapisan kode

```
[ UI / modules ]   merender DOM, membaca store, memanggil service
       │
[ core ]           router, store, events, theme, ui (toast/modal/state)
       │
[ services ]       db, analytics, scheduler, notifications, backup, restore,
       │           crypto, media, search, reports, exporter
[ platform ]       IndexedDB, LocalStorage, CacheStorage, fetch, WebCrypto
```

Aturan dependensi:
- `modules/` boleh mengimpor `core/` dan `services/`.
- `services/` tidak boleh mengimpor `modules/` atau menyentuh DOM.
- `core/` tidak boleh mengimpor `modules/`.
- `integrations/` hanya berbicara lewat `services/http.js` atau `core/http.js`.
- Tidak ada modul yang memanggil IndexedDB langsung selain `db/`.

## 3. Siklus data

1. Sumber data masuk: input manual, impor CSV, atau connector API.
2. Data mentah ditulis ke store (`metricsDaily`, `metricsContent`, `content`).
3. `services/analytics.js` menghitung agregat untuk rentang tanggal dan filter.
4. Modul membaca agregat, bukan menghitung ulang dari nol.
5. Setiap angka yang tampil membawa `source` (`manual`, `api`, `demo`) dan `fetchedAt`.

## 4. Alur AI

```
modul → ai/ai-core.js → POST ${BACKEND_URL}/ai → Worker (secret key)
      ← {text, usage, model} ←
ai-core.js menulis baris ke store aiRequests (model, token, status, biaya)
```

Tanpa `BACKEND_URL`, `ai-core.js` menolak dengan pesan "AI belum aktif" dan UI menampilkan
tombol salin prompt. Tidak ada fallback diam-diam ke data karangan.

## 5. Alur connector

Antarmuka wajib setiap connector (`integrations/connector-base.js`):

```js
{
  id, name,
  capabilities(),      // dari config/platforms.js, tidak boleh lebih
  status(),            // 'disconnected' | 'connected' | 'expired' | 'requires_approval'
  authUrl(),           // ke backend OAuth
  refresh(),           // memperbarui token lewat backend
  syncMetrics(range),  // mengembalikan data mentah, tanpa mengarang
  publish(content),    // hanya jika platform mendukung
}
```

Token tidak pernah disimpan di frontend. Frontend hanya memegang `accountId` dan
meminta backend melakukan panggilan atas namanya.

## 6. Prinsip yang tidak boleh dilanggar

1. Angka kosong ditampilkan `—`, bukan `0`.
2. Setiap widget punya empat keadaan: loading, kosong, error, terisi.
3. Tidak ada rahasia di HTML/JS.
4. Semua path relatif (`./`) agar jalan di subfolder.
5. Setiap fitur punya saklar di `FEATURES`; UI mengikuti saklar itu.
