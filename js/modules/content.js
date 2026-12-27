/**
 * js/modules/content.js
 * Perpustakaan konten: tambah, ubah, duplikat, hapus, lihat, cari, filter.
 *
 * Bentuk record (store `content`):
 * { id, title, type, status, caption, hashtags[], tags[], accountIds[],
 *   scheduledAt, publishedAt, notes, createdAt, updatedAt }
 *
 * `scheduledAt` disimpan sebagai string waktu lokal "YYYY-MM-DDTHH:mm".
 */

import { contentRepo, accountsRepo, auditRepo } from '../db/repositories.js';
import { toast, confirmDialog, openFormModal, openModal } from '../ui/components.js';
import { field, readForm, validateRequired } from '../ui/forms.js';

export const CONTENT_TYPES = [
  { value: 'photo', label: 'Foto' },
  { value: 'video', label: 'Video' },
  { value: 'reels', label: 'Reels' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'stories', label: 'Stories' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'infographic', label: 'Infografis' },
  { value: 'article', label: 'Artikel' },
  { value: 'text', label: 'Text Post' },
  { value: 'live', label: 'Live' },
];

export const CONTENT_STATUS = [
  { value: 'idea', label: 'Ide', badge: 'badge-neutral' },
  { value: 'planning', label: 'Perencanaan', badge: 'badge-neutral' },
  { value: 'draft', label: 'Draf', badge: 'badge-info' },
  { value: 'in_review', label: 'Ditinjau', badge: 'badge-warn' },
  { value: 'approved', label: 'Disetujui', badge: 'badge-ok' },
  { value: 'scheduled', label: 'Terjadwal', badge: 'badge-accent' },
  { value: 'published', label: 'Terbit', badge: 'badge-ok' },
  { value: 'failed', label: 'Gagal', badge: 'badge-danger' },
  { value: 'archived', label: 'Arsip', badge: 'badge-neutral' },
];

const TYPE_LABEL = Object.fromEntries(CONTENT_TYPES.map((item) => [item.value, item.label]));
const STATUS_META = Object.fromEntries(CONTENT_STATUS.map((item) => [item.value, item]));

const state = {
  items: [],
  accounts: [],
  filters: { q: '', status: '', type: '', sort: 'updated' },
};

const els = {};

function notifyContentChanged() {
  document.dispatchEvent(new CustomEvent('data:content-changed'));
}

function formatDateTime(value) {
  if (!value) return 'tanpa jadwal';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseList(value) {
  return String(value || '')
    .split(/[,\n]/)
    .map((item) => item.trim().replace(/^#/, ''))
    .filter(Boolean);
}

/* ------------------------------------------------------------- muat */

async function load() {
  const [items, accounts] = await Promise.all([contentRepo.list(), accountsRepo.list()]);
  state.items = items;
  state.accounts = accounts;
}

export async function refreshContent() {
  try {
    await load();
    buildFilters();
    render();
  } catch (error) {
    console.error('[content] Gagal memuat konten:', error);
    if (els.summary) els.summary.textContent = 'Gagal memuat konten.';
  }
}

/* ------------------------------------------------------------ render */

function buildFilters() {
  if (els.status && !els.status.dataset.ready) {
    els.status.replaceChildren(
      new Option('Semua status', ''),
      ...CONTENT_STATUS.map((item) => new Option(item.label, item.value))
    );
    els.status.dataset.ready = 'true';
    els.status.value = state.filters.status;
  }
  if (els.type && !els.type.dataset.ready) {
    els.type.replaceChildren(
      new Option('Semua jenis', ''),
      ...CONTENT_TYPES.map((item) => new Option(item.label, item.value))
    );
    els.type.dataset.ready = 'true';
    els.type.value = state.filters.type;
  }
}

function accountNames(ids = []) {
  return ids
    .map((id) => state.accounts.find((account) => account.id === id))
    .filter(Boolean)
    .map((account) => account.displayName || account.handle)
    .join(', ');
}

function filtered() {
  const needle = state.filters.q.toLowerCase();
  const rows = state.items.filter((item) => {
    if (state.filters.status && item.status !== state.filters.status) return false;
    if (state.filters.type && item.type !== state.filters.type) return false;
    if (!needle) return true;
    const haystack = `${item.title || ''} ${item.caption || ''} ${(item.tags || []).join(' ')} ${(item.hashtags || []).join(' ')}`.toLowerCase();
    return haystack.includes(needle);
  });

  if (state.filters.sort === 'schedule') {
    rows.sort((a, b) => String(a.scheduledAt || '9999').localeCompare(String(b.scheduledAt || '9999')));
  } else if (state.filters.sort === 'title') {
    rows.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  } else {
    rows.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }
  return rows;
}

function contentCard(item) {
  const card = document.createElement('article');
  card.className = 'content-card';
  card.dataset.id = item.id;

  const head = document.createElement('div');
  head.className = 'content-head';

  const title = document.createElement('strong');
  title.className = 'content-title';
  title.textContent = item.title || '(tanpa judul)';

  const typeBadge = document.createElement('span');
  typeBadge.className = 'badge badge-neutral';
  typeBadge.textContent = TYPE_LABEL[item.type] || item.type || '—';

  const status = STATUS_META[item.status] || STATUS_META.idea;
  const statusBadge = document.createElement('span');
  statusBadge.className = `badge ${status.badge}`;
  statusBadge.textContent = status.label;

  head.append(title, typeBadge, statusBadge);

  const meta = document.createElement('p');
  meta.className = 'content-meta';
  meta.textContent = `${formatDateTime(item.scheduledAt)} · ${accountNames(item.accountIds) || 'tanpa akun'}`;

  const caption = document.createElement('p');
  caption.className = 'content-caption muted small';
  caption.textContent = item.caption ? `${item.caption.slice(0, 140)}${item.caption.length > 140 ? '…' : ''}` : 'Belum ada caption.';

  const chips = document.createElement('div');
  chips.className = 'chip-row';
  (item.hashtags || []).slice(0, 4).forEach((tag) => {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain';
    chip.textContent = `#${tag}`;
    chips.appendChild(chip);
  });
  if ((item.hashtags || []).length > 4) {
    const more = document.createElement('span');
    more.className = 'chip chip-plain muted';
    more.textContent = `+${item.hashtags.length - 4}`;
    chips.appendChild(more);
  }

  const actions = document.createElement('div');
  actions.className = 'content-actions';
  const makeButton = (label, action, className = 'btn btn-sm') => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.dataset.action = action;
    button.textContent = label;
    return button;
  };
  actions.append(
    makeButton('Lihat', 'view'),
    makeButton('Ubah', 'edit'),
    makeButton('Duplikat', 'duplicate'),
    makeButton('Hapus', 'delete', 'btn btn-sm btn-ghost text-danger')
  );

  card.append(head, meta, caption, chips, actions);
  return card;
}

function render() {
  if (!els.list) return;
  const rows = filtered();

  if (!state.items.length) {
    els.list.replaceChildren();
    els.summary.textContent = 'Belum ada konten. Tambahkan konten pertama Anda.';
    return;
  }
  if (!rows.length) {
    els.list.replaceChildren();
    els.summary.textContent = `0 dari ${state.items.length} konten cocok dengan filter.`;
    return;
  }
  els.list.replaceChildren(...rows.map(contentCard));
  els.summary.textContent = `${rows.length} dari ${state.items.length} konten ditampilkan.`;
}

/* -------------------------------------------------------------- form */

function accountsPicker(selected = []) {
  const wrap = document.createElement('div');
  wrap.className = 'field';

  const label = document.createElement('span');
  label.className = 'field-label';
  label.textContent = 'Akun tujuan';
  wrap.appendChild(label);

  if (!state.accounts.length) {
    const note = document.createElement('small');
    note.className = 'field-hint';
    note.textContent = 'Belum ada akun. Tambahkan akun di menu Akun agar konten dapat ditautkan.';
    wrap.appendChild(note);
    return wrap;
  }

  const select = document.createElement('select');
  select.className = 'input';
  select.name = 'accountIds';
  select.multiple = true;
  select.size = Math.min(5, Math.max(2, state.accounts.length));
  state.accounts.forEach((account) => {
    const option = new Option(`${account.displayName || account.handle} (${account.platform})`, account.id);
    option.selected = selected.includes(account.id);
    select.appendChild(option);
  });
  wrap.appendChild(select);

  const hint = document.createElement('small');
  hint.className = 'field-hint';
  hint.textContent = 'Tahan Ctrl (Windows) atau Cmd (Mac) untuk memilih lebih dari satu.';
  wrap.appendChild(hint);
  return wrap;
}

/** Buka form konten. `preset` dapat mengisi tanggal awal. */
export async function openContentForm(item = null, preset = {}) {
  await load();
  const form = document.createElement('div');
  form.className = 'form-grid';

  form.appendChild(field({
    label: 'Judul',
    name: 'title',
    value: item?.title || '',
    placeholder: 'Contoh: Tips membuat carousel',
    required: true,
  }));

  const row = document.createElement('div');
  row.className = 'form-grid two-col';
  row.appendChild(field({
    label: 'Jenis konten',
    name: 'type',
    value: item?.type || 'photo',
    options: CONTENT_TYPES,
  }));
  row.appendChild(field({
    label: 'Status',
    name: 'status',
    value: item?.status || 'idea',
    options: CONTENT_STATUS.map(({ value, label }) => ({ value, label })),
  }));
  form.appendChild(row);

  form.appendChild(field({
    label: 'Jadwal publikasi',
    name: 'scheduledAt',
    type: 'datetime-local',
    value: item?.scheduledAt || preset.scheduledAt || '',
    hint: 'Kosongkan bila belum dijadwalkan. Publikasi otomatis belum tersedia.',
  }));

  form.appendChild(field({
    label: 'Caption',
    name: 'caption',
    type: 'textarea',
    value: item?.caption || '',
    rows: 4,
    placeholder: 'Teks yang akan dipakai di postingan',
  }));

  const row2 = document.createElement('div');
  row2.className = 'form-grid two-col';
  row2.appendChild(field({
    label: 'Hashtag',
    name: 'hashtags',
    value: (item?.hashtags || []).join(', '),
    placeholder: 'tips, sosialmedia',
    hint: 'Tanpa tanda #. Pisahkan dengan koma.',
  }));
  row2.appendChild(field({
    label: 'Tag internal',
    name: 'tags',
    value: (item?.tags || []).join(', '),
    placeholder: 'kampanye-a, edukasi',
  }));
  form.appendChild(row2);

  form.appendChild(accountsPicker(item?.accountIds || []));

  form.appendChild(field({
    label: 'Catatan',
    name: 'notes',
    type: 'textarea',
    value: item?.notes || '',
    rows: 2,
    placeholder: 'Catatan internal (opsional)',
  }));

  const saved = await openFormModal({
    title: item ? 'Ubah konten' : 'Tambah konten',
    body: form,
    confirmText: item ? 'Simpan perubahan' : 'Tambah konten',
    onSubmit: async () => {
      const missing = validateRequired(form, ['title']);
      if (missing) throw new Error(missing);

      const values = readForm(form);
      const select = form.querySelector('[name="accountIds"]');
      const accountIds = select ? Array.from(select.selectedOptions).map((option) => option.value) : [];

      const payload = {
        title: values.title,
        type: values.type,
        status: values.status,
        caption: values.caption,
        scheduledAt: values.scheduledAt || null,
        hashtags: parseList(values.hashtags),
        tags: parseList(values.tags),
        accountIds,
        notes: values.notes,
        publishedAt: values.status === 'published' ? item?.publishedAt || new Date().toISOString() : null,
      };

      if (item) {
        await contentRepo.update(item.id, payload);
        await auditRepo.append('content.update', 'content', item.id, { title: payload.title });
      } else {
        const created = await contentRepo.create(payload);
        await auditRepo.append('content.create', 'content', created.id, { title: payload.title });
      }
    },
  });

  if (saved) {
    await refreshContent();
    notifyContentChanged();
    toast(item ? 'Konten diperbarui.' : 'Konten ditambahkan.', { type: 'ok' });
  }
}

/* ------------------------------------------------------------ aksi */

async function viewContent(item) {
  const body = document.createElement('div');
  const rows = [
    ['Jenis', TYPE_LABEL[item.type] || item.type || '—'],
    ['Status', STATUS_META[item.status]?.label || item.status],
    ['Jadwal', formatDateTime(item.scheduledAt)],
    ['Akun', accountNames(item.accountIds) || 'tanpa akun'],
    ['Hashtag', (item.hashtags || []).map((tag) => `#${tag}`).join(' ') || '—'],
    ['Tag', (item.tags || []).join(', ') || '—'],
  ];
  const list = document.createElement('dl');
  list.className = 'def-list';
  rows.forEach(([key, value]) => {
    const dt = document.createElement('dt');
    dt.textContent = key;
    const dd = document.createElement('dd');
    dd.textContent = value;
    list.append(dt, dd);
  });
  body.appendChild(list);

  const captionTitle = document.createElement('p');
  captionTitle.className = 'field-label';
  captionTitle.textContent = 'Caption';
  const caption = document.createElement('p');
  caption.className = 'small';
  caption.textContent = item.caption || 'Belum ada caption.';
  body.append(captionTitle, caption);

  if (item.notes) {
    const notesTitle = document.createElement('p');
    notesTitle.className = 'field-label';
    notesTitle.textContent = 'Catatan';
    const notes = document.createElement('p');
    notes.className = 'small muted';
    notes.textContent = item.notes;
    body.append(notesTitle, notes);
  }

  await openModal({ title: item.title || '(tanpa judul)', body, confirmText: 'Tutup', cancelText: '' });
}

async function duplicateContent(item) {
  const copy = { ...item };
  delete copy.id;
  delete copy.createdAt;
  delete copy.updatedAt;
  copy.title = `${item.title || 'Konten'} (salinan)`;
  copy.status = 'draft';
  const created = await contentRepo.create(copy);
  await auditRepo.append('content.duplicate', 'content', created.id, { from: item.id });
  await refreshContent();
  notifyContentChanged();
  toast('Konten diduplikasi sebagai draf.', { type: 'ok' });
}

async function deleteContent(item) {
  const ok = await confirmDialog(`Konten "${item.title || '(tanpa judul)'}" akan dihapus permanen.`, {
    title: 'Hapus konten?',
    confirmText: 'Hapus',
    danger: true,
  });
  if (!ok) return;
  await contentRepo.remove(item.id);
  await auditRepo.append('content.delete', 'content', item.id, { title: item.title });
  await refreshContent();
  notifyContentChanged();
  toast('Konten dihapus.', { type: 'ok' });
}

/* ------------------------------------------------------------- init */

export function initContent() {
  els.list = document.getElementById('content-list');
  els.summary = document.getElementById('content-summary');
  els.status = document.getElementById('content-filter-status');
  els.type = document.getElementById('content-filter-type');
  const search = document.getElementById('content-search');
  const sort = document.getElementById('content-sort');

  search?.addEventListener('input', () => {
    state.filters.q = search.value;
    render();
  });
  els.status?.addEventListener('change', () => {
    state.filters.status = els.status.value;
    render();
  });
  els.type?.addEventListener('change', () => {
    state.filters.type = els.type.value;
    render();
  });
  sort?.addEventListener('change', () => {
    state.filters.sort = sort.value;
    render();
  });

  document.getElementById('content-new')?.addEventListener('click', () => openContentForm(null));

  els.list?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.content-card');
    if (!button || !card) return;
    const item = state.items.find((row) => row.id === card.dataset.id);
    if (!item) return;

    if (button.dataset.action === 'view') viewContent(item);
    if (button.dataset.action === 'edit') openContentForm(item);
    if (button.dataset.action === 'duplicate') duplicateContent(item);
    if (button.dataset.action === 'delete') deleteContent(item);
  });

  document.addEventListener('data:accounts-changed', () => refreshContent());
  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'content') refreshContent();
  });

  refreshContent();
}
