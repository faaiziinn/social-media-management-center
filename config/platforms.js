/**
 * config/platforms.js
 * Matriks kemampuan setiap platform media sosial.
 *
 * ATURAN: isi file ini adalah satu-satunya kebenaran tentang "platform ini bisa apa".
 * Connector di js/integrations/ TIDAK boleh menjanjikan kemampuan di luar file ini.
 * Sumber: dokumentasi resmi, diperiksa Desember 2026 (lihat docs/03-api-matrix.md).
 *
 * Status yang dipakai di UI:
 * - 'supported'              : didukung dan bisa dipakai setelah login pengguna
 * - 'partial'                : hanya sebagian format / metrik yang tersedia
 * - 'not_supported'          : tidak ada dukungan resmi
 * - 'requires_approval'      : butuh persetujuan developer platform (App Review / audit)
 * - 'requires_business'      : butuh akun bisnis / profesional
 */

export const CAPABILITY_STATUS = {
  SUPPORTED: 'supported',
  PARTIAL: 'partial',
  NOT_SUPPORTED: 'not_supported',
  REQUIRES_APPROVAL: 'requires_approval',
  REQUIRES_BUSINESS: 'requires_business',
};

export const CAPABILITY_LABEL = {
  supported: 'Didukung',
  partial: 'Sebagian',
  not_supported: 'Tidak didukung',
  requires_approval: 'Butuh persetujuan API',
  requires_business: 'Butuh akun bisnis',
};

/**
 * Setiap platform punya bentuk data yang sama agar connector dapat ditukar.
 * publish   : kemampuan menerbitkan konten lewat API resmi
 * analytics : metrik yang benar-benar dikembalikan API (bukan perkiraan)
 * formats   : format konten yang didukung
 */
export const PLATFORMS = [
  {
    id: 'instagram',
    name: 'Instagram',
    color: '#E1306C',
    api: 'Instagram Graph API',
    docs: 'https://developers.facebook.com/docs/instagram-platform/overview',
    publish: CAPABILITY_STATUS.REQUIRES_BUSINESS,
    analytics: CAPABILITY_STATUS.SUPPORTED,
    formats: ['photo', 'video', 'reels', 'stories', 'carousel'],
    notes: 'Hanya akun profesional. Tidak ada posting teks-saja. Batas 50 post per 24 jam.',
    requirements: ['Meta App Review', 'Akun profesional', 'Business Verification untuk pengguna di luar tester'],
    limits: { postsPer24h: 50, demographicsMinFollowers: 100 },
  },
  {
    id: 'facebook',
    name: 'Facebook Page',
    color: '#1877F2',
    api: 'Graph API (Pages)',
    docs: 'https://developers.facebook.com/docs/pages/overview',
    publish: CAPABILITY_STATUS.REQUIRES_APPROVAL,
    analytics: CAPABILITY_STATUS.SUPPORTED,
    formats: ['text', 'photo', 'video', 'reels', 'stories'],
    notes: 'Perlu hak akses Page dan izin pages_manage_posts. Demografi butuh minimal 100 orang.',
    requirements: ['Meta App Review', 'Peran pada Page'],
    limits: { demographicsMinPeople: 100 },
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    color: '#000000',
    api: 'Content Posting API',
    docs: 'https://developers.tiktok.com/doc/content-posting-api-get-started',
    publish: CAPABILITY_STATUS.REQUIRES_APPROVAL,
    analytics: CAPABILITY_STATUS.NOT_SUPPORTED,
    formats: ['video', 'photo'],
    notes: 'Tanpa audit, post hanya bersifat privat. API ini tidak memberi data analitik.',
    requirements: ['Persetujuan scope video.publish', 'Audit aplikasi'],
    limits: { unauditedUsersPer24h: 5 },
  },
  {
    id: 'youtube',
    name: 'YouTube',
    color: '#FF0000',
    api: 'Data API v3 + YouTube Analytics API',
    docs: 'https://developers.google.com/youtube/v3/docs/videos/insert',
    publish: CAPABILITY_STATUS.REQUIRES_APPROVAL,
    analytics: CAPABILITY_STATUS.SUPPORTED,
    formats: ['video', 'shorts'],
    notes: 'Upload dari proyek yang belum lolos audit akan berstatus privat.',
    requirements: ['OAuth', 'Audit kepatuhan YouTube'],
    limits: { quotaPerDay: 10000, uploadCost: 1600 },
  },
  {
    id: 'x',
    name: 'X',
    color: '#0F1419',
    api: 'X API v2',
    docs: 'https://docs.x.com/x-api/getting-started/pricing',
    publish: CAPABILITY_STATUS.SUPPORTED,
    analytics: CAPABILITY_STATUS.PARTIAL,
    formats: ['text', 'photo', 'video', 'gif', 'poll'],
    notes: 'Bayar per pemakaian: $0.015 per post, $0.20 jika post berisi URL. Default publikasi = pengingat manual.',
    requirements: ['Akun developer X', 'Kredit berbayar'],
    limits: { costPerPostUsd: 0.015, costPerPostWithUrlUsd: 0.2, userPostsPer15Min: 100 },
  },
  {
    id: 'threads',
    name: 'Threads',
    color: '#101010',
    api: 'Threads API',
    docs: 'https://developers.facebook.com/docs/threads/get-started',
    publish: CAPABILITY_STATUS.REQUIRES_APPROVAL,
    analytics: CAPABILITY_STATUS.SUPPORTED,
    formats: ['text', 'photo', 'video', 'carousel'],
    notes: 'Perlu izin threads_content_publish. Batas 250 post per 24 jam.',
    requirements: ['Meta App Review', 'Aplikasi sudah dipublikasikan'],
    limits: { postsPer24h: 250 },
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    color: '#BD081C',
    api: 'Pinterest API v5',
    docs: 'https://developers.pinterest.com/docs/getting-started/getting-access',
    publish: CAPABILITY_STATUS.REQUIRES_BUSINESS,
    analytics: CAPABILITY_STATUS.SUPPORTED,
    formats: ['photo', 'video'],
    notes: 'Akses trial: pin hanya terlihat oleh pembuat. Produksi butuh Standard access.',
    requirements: ['Akun bisnis', 'Standard access'],
    limits: { trialRequestsPerDay: 1000 },
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    color: '#0A66C2',
    api: 'LinkedIn Marketing API',
    docs: 'https://learn.microsoft.com/linkedin/marketing/increasing-access',
    publish: CAPABILITY_STATUS.REQUIRES_APPROVAL,
    analytics: CAPABILITY_STATUS.SUPPORTED,
    formats: ['text', 'photo', 'video', 'document', 'article', 'multi_image', 'poll'],
    notes: 'Butuh akses Community Management API. Mode development: 500 panggilan per hari.',
    requirements: ['Persetujuan Community Management API', 'Peran pada Page'],
    limits: { devCallsPerAppPerDay: 500, devCallsPerMemberPerDay: 100 },
  },
  {
    id: 'telegram',
    name: 'Telegram Channel',
    color: '#26A5E4',
    api: 'Telegram Bot API',
    docs: 'https://core.telegram.org/bots/api',
    publish: CAPABILITY_STATUS.SUPPORTED,
    analytics: CAPABILITY_STATUS.NOT_SUPPORTED,
    formats: ['text', 'photo', 'video', 'album'],
    notes: 'Bot harus menjadi admin channel. Tidak ada API metrik; metrik diisi manual atau diimpor.',
    requirements: ['Bot token', 'Bot sebagai admin channel'],
    limits: {},
  },
];

/** Cari platform berdasarkan id. Mengembalikan undefined jika tidak ada. */
export function getPlatform(id) {
  return PLATFORMS.find((p) => p.id === id);
}
