/**
 * js/modules/media.js
 * Perpustakaan media: unggah, pratinjau, cari, folder, hapus.
 *
 * Berkas disimpan sebagai Blob di IndexedDB (store `media`).
 * Tidak ada unggahan ke server. Batas ukuran berasal dari kuota browser.
 */

import { mediaRepo, auditRepo } from '../db/repositories.js';
import { toast, confirmDialog, openModal } from '../ui/components.js';

const state = {
  items: [],
  filters: { q: '', kind: '' },
};

const els = {};
const objectUrls = [];

function clearObjectUrls() {
  objectUrls.forEach((url) => URL.revokeObjectURL(url));
  objectUrls.length = 0;
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function kindOf(mime = '') {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'document';
}

const KIND_LABEL = { image: 'Gambar', video: 'Video', audio: 'Audio', document: 'Dokumen' };

/* ---------------------------------------------------------------- muat */

async function load() {
  state.items = await mediaRepo.list();
}

export async function refreshMedia() {
  try {
    await load();
    renderGrid();
    renderStorage();
  } catch (error) {
    console.error('[media] Gagal memuat media:', error);
    if (els.grid) els.grid.textContent = 'Gagal memuat media.';
  }
}

/* -------------------------------------------------------------- render */

function filtered() {
  const needle = state.filters.q.toLowerCase();
  return state.items.filter((item) => {
    if (state.filters.kind && kindOf(item.mime) !== state.filters.kind) return false;
    if (!needle) return true;
    return `${item.name || ''} ${(item.tags || []).join(' ')}`.toLowerCase().includes(needle);
  });
}

function mediaCard(item) {
  const card = document.createElement('article');
  card.className = 'media-card';
  card.dataset.id = item.id;

  const thumb = document.createElement('div');
  thumb.className = 'media-thumb';
  const kind = kindOf(item.mime);

  if (kind === 'image' && item.blob instanceof Blob) {
    const url = URL.createObjectURL(item.blob);
    objectUrls.push(url);
    const img = document.createElement('img');
    img.src = url;
    img.alt = item.name || 'media';
    img.loading = 'lazy';
    thumb.appendChild(img);
  } else {
    const mark = document.createElement('span');
    mark.className = 'media-kind';
    mark.textContent = KIND_LABEL[kind];
    thumb.appendChild(mark);
  }

  const body = document.createElement('div');
  body.className = 'media-body';

  const name = document.createElement('strong');
  name.className = 'media-name';
  name.textContent = item.name || '(tanpa nama)';
  name.title = item.name || '';

  const meta = document.createElement('span');
  meta.className = 'media-meta';
  meta.textContent = `${formatBytes(item.size)} · ${item.mime || 'jenis tidak dikenal'}`;

  const date = document.createElement('span');
  date.className = 'media-meta';
  date.textContent = item.createdAt ? new Date(item.createdAt).toLocaleDateString('id-ID') : '—';

  body.append(name, meta, date);

  const actions = document.createElement('div');
  actions.className = 'content-actions';
  const preview = document.createElement('button');
  preview.type = 'button';
  preview.className = 'btn btn-sm';
  preview.dataset.action = 'preview';
  preview.textContent = 'Lihat';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-sm btn-ghost text-danger';
  remove.dataset.action = 'delete';
  remove.textContent = 'Hapus';
  actions.append(preview, remove);

  card.append(thumb, body, actions);
  return card;
}

function renderGrid() {
  if (!els.grid) return;
  clearObjectUrls();
  const rows = filtered();

  if (!state.items.length) {
    els.grid.replaceChildren();
    els.summary.textContent = 'Belum ada berkas. Unggah gambar, video, atau dokumen.';
    return;
  }
  if (!rows.length) {
    els.grid.replaceChildren();
    els.summary.textContent = `0 dari ${state.items.length} berkas cocok dengan filter.`;
    return;
  }
  els.grid.replaceChildren(...rows.map(mediaCard));
  els.summary.textContent = `${rows.length} dari ${state.items.length} berkas ditampilkan.`;
}

async function renderStorage() {
  if (!els.storage) return;
  const usedByMedia = state.items.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
  let quota = null;
  if (navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      quota = estimate.quota ?? null;
    } catch (error) {
      quota = null;
    }
  }
  els.storage.textContent = quota
    ? `${state.items.length} berkas · ${formatBytes(usedByMedia)} dipakai · kuota ${formatBytes(quota)}`
    : `${state.items.length} berkas · ${formatBytes(usedByMedia)} dipakai`;
}

/* -------------------------------------------------------------- unggah */

async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  const limit = 25 * 1024 * 1024;
  let added = 0;
  let skipped = 0;

  for (const file of files) {
    if (file.size > limit) {
      skipped += 1;
      continue;
    }
    try {
      await mediaRepo.create({
        name: file.name,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        folderId: null,
        tags: [],
        blob: file,
        usedByContentIds: [],
      });
      added += 1;
    } catch (error) {
      console.error('[media] Gagal menyimpan berkas:', error);
      skipped += 1;
    }
  }

  await auditRepo.append('media.upload', 'media', null, { added, skipped });
  await refreshMedia();
  if (added) toast(`${added} berkas ditambahkan.`, { type: 'ok' });
  if (skipped) toast(`${skipped} berkas dilewati (maksimum 25 MB per berkas atau gagal disimpan).`, { type: 'warn' });
}

/* ------------------------------------------------------------- pratinjau */

async function preview(item) {
  const body = document.createElement('div');
  const kind = kindOf(item.mime);
  let url = null;

  if (item.blob instanceof Blob) {
    url = URL.createObjectURL(item.blob);
    objectUrls.push(url);
    if (kind === 'image') {
      const img = document.createElement('img');
      img.src = url;
      img.alt = item.name || '';
      img.className = 'preview-media';
      body.appendChild(img);
    } else if (kind === 'video') {
      const video = document.createElement('video');
      video.src = url;
      video.controls = true;
      video.className = 'preview-media';
      body.appendChild(video);
    } else if (kind === 'audio') {
      const audio = document.createElement('audio');
      audio.src = url;
      audio.controls = true;
      body.appendChild(audio);
    }
  }

  const list = document.createElement('dl');
  list.className = 'def-list';
  const rows = [
    ['Nama', item.name || '—'],
    ['Jenis', item.mime || '—'],
    ['Ukuran', formatBytes(item.size)],
    ['Diunggah', item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : '—'],
    ['Dipakai di konten', String((item.usedByContentIds || []).length)],
  ];
  rows.forEach(([key, value]) => {
    const dt = document.createElement('dt');
    dt.textContent = key;
    const dd = document.createElement('dd');
    dd.textContent = value;
    list.append(dt, dd);
  });
  body.appendChild(list);

  if (url) {
    const link = document.createElement('a');
    link.href = url;
    link.download = item.name || 'berkas';
    link.className = 'btn btn-sm';
    link.textContent = 'Unduh berkas';
    body.appendChild(link);
  }

  await openModal({ title: 'Pratinjau media', body, confirmText: 'Tutup', cancelText: '' });
}

async function removeMedia(item) {
  const ok = await confirmDialog(`Berkas "${item.name || '(tanpa nama)'}" akan dihapus dari perpustakaan.`, {
    title: 'Hapus berkas?',
    confirmText: 'Hapus',
    danger: true,
  });
  if (!ok) return;
  await mediaRepo.remove(item.id);
  await auditRepo.append('media.delete', 'media', item.id, { name: item.name });
  await refreshMedia();
  toast('Berkas dihapus.', { type: 'ok' });
}

/* ---------------------------------------------------------------- init */

export function initMedia() {
  els.grid = document.getElementById('media-grid');
  els.summary = document.getElementById('media-summary');
  els.storage = document.getElementById('media-storage');
  const input = document.getElementById('media-input');
  const search = document.getElementById('media-search');
  const kind = document.getElementById('media-filter-kind');

  input?.addEventListener('change', async (event) => {
    await handleFiles(event.target.files);
    input.value = '';
  });

  search?.addEventListener('input', () => {
    state.filters.q = search.value;
    renderGrid();
  });
  kind?.addEventListener('change', () => {
    state.filters.kind = kind.value;
    renderGrid();
  });

  els.grid?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.media-card');
    if (!button || !card) return;
    const item = state.items.find((row) => row.id === card.dataset.id);
    if (!item) return;
    if (button.dataset.action === 'preview') preview(item);
    if (button.dataset.action === 'delete') removeMedia(item);
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'media') refreshMedia();
  });

  refreshMedia();
}
