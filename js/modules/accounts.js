/**
 * js/modules/accounts.js
 * Manajemen akun media sosial: tambah, ubah, hapus, grup, label, status.
 * Juga tempat input metrik harian yang mengisi KPI dashboard.
 *
 * Data disimpan di IndexedDB lewat js/db/repositories.js.
 * Tidak ada data contoh otomatis. Akun yang ditambahkan adalah akun nyata
 * milik pengguna, atau akun uji yang diberi status DEMO secara eksplisit.
 */

import { accountsRepo, groupsRepo, metricsDailyRepo, auditRepo } from '../db/repositories.js';
import { PLATFORMS, getPlatform } from '../../config/platforms.js';
import { toast, confirmDialog, openFormModal } from '../ui/components.js';
import { field, numberField, readForm, validateRequired } from '../ui/forms.js';
import { todayIso, formatNumber } from '../services/analytics.js';

const STATUS_OPTIONS = [
  { value: 'local', label: 'Lokal (input manual)' },
  { value: 'demo', label: 'DEMO (data uji)' },
  { value: 'connected', label: 'Terhubung API' },
  { value: 'error', label: 'Bermasalah' },
];

const STATUS_BADGE = {
  local: { text: 'Lokal', className: 'badge-neutral' },
  demo: { text: 'DEMO', className: 'badge-warn' },
  connected: { text: 'Terhubung', className: 'badge-ok' },
  error: { text: 'Bermasalah', className: 'badge-danger' },
};

const state = {
  accounts: [],
  groups: [],
  latestMetrics: new Map(),
  filters: { q: '', platform: '', groupId: '', status: '' },
};

const els = {};

/* ---------------------------------------------------------------- util */

function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function platformLabel(platformId) {
  return getPlatform(platformId)?.name || platformId || '—';
}

function platformColor(platformId) {
  return getPlatform(platformId)?.color || 'var(--accent)';
}

function notifyDataChanged() {
  document.dispatchEvent(new CustomEvent('data:accounts-changed'));
}

function processLabels(value) {
  return String(value || '')
    .split(',')
    .map((label) => label.trim())
    .filter(Boolean);
}

/* --------------------------------------------------------------- baca */

async function loadData() {
  const [accounts, groups] = await Promise.all([accountsRepo.list(), groupsRepo.list()]);
  const metricsRows = await metricsDailyRepo.list();
  const latest = new Map();
  for (const row of metricsRows) {
    const current = latest.get(row.accountId);
    if (!current || String(row.date) > String(current.date)) latest.set(row.accountId, row);
  }
  state.accounts = accounts.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
  state.groups = groups.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  state.latestMetrics = latest;
}

/* ------------------------------------------------------------- render */

function buildFilterOptions() {
  const platformSelect = els.filterPlatform;
  const groupSelect = els.filterGroup;
  if (platformSelect) {
    const used = new Set(state.accounts.map((account) => account.platform));
    const options = [{ value: '', label: 'Semua platform' }];
    PLATFORMS.filter((platform) => used.has(platform.id)).forEach((platform) => {
      options.push({ value: platform.id, label: platform.name });
    });
    platformSelect.replaceChildren(...options.map((option) => new Option(option.label, option.value)));
    platformSelect.value = state.filters.platform;
  }

  if (groupSelect) {
    const options = [{ label: 'Semua grup', value: '' }, { label: 'Tanpa grup', value: '__none' }];
    state.groups.forEach((group) => options.push({ label: group.name, value: group.id }));
    groupSelect.replaceChildren(...options.map((option) => new Option(option.label, option.value)));
    groupSelect.value = state.filters.groupId;
  }

  const statusSelect = els.filterStatus;
  if (statusSelect && !statusSelect.options.length) {
    statusSelect.replaceChildren(
      new Option('Semua status', ''),
      ...STATUS_OPTIONS.map((option) => new Option(option.text || option.label, option.value))
    );
  }
}

function filteredAccounts() {
  const { q, platform, groupId, status } = state.filters;
  const needle = q.toLowerCase();
  return state.accounts.filter((account) => {
    if (platform && account.platform !== platform) return false;
    if (groupId === '__none' && account.groupId) return false;
    if (groupId && groupId !== '__none' && account.groupId !== groupId) return false;
    if (status && account.status !== status) return false;
    if (!needle) return true;
    return `${account.displayName || ''} ${account.handle || ''}`.toLowerCase().includes(needle);
  });
}

function accountCard(account) {
  const card = document.createElement('article');
  card.className = 'account-card';
  card.dataset.id = account.id;

  const head = document.createElement('div');
  head.className = 'account-head';

  const avatar = document.createElement('span');
  avatar.className = 'account-avatar';
  avatar.style.setProperty('--avatar-color', platformColor(account.platform));
  avatar.textContent = initials(account.displayName || account.handle);

  const titles = document.createElement('div');
  titles.className = 'account-titles';
  const name = document.createElement('strong');
  name.textContent = account.displayName || '(tanpa nama)';
  const sub = document.createElement('small');
  sub.className = 'muted';
  sub.textContent = `${account.handle ? `@${account.handle}` : 'tanpa username'} · ${platformLabel(account.platform)}`;
  titles.append(name, sub);

  const badge = document.createElement('span');
  const status = STATUS_BADGE[account.status] || STATUS_BADGE.local;
  badge.className = `badge ${status.className}`;
  badge.textContent = status.text;

  head.append(avatar, titles, badge);

  const metric = state.latestMetrics.get(account.id);
  const meta = document.createElement('ul');
  meta.className = 'account-meta';
  const rows = [
    ['Followers', metric ? formatNumber(metric.followers) : '—'],
    ['Postingan', metric ? formatNumber(metric.postCount) : '—'],
    ['Metrik terakhir', metric ? metric.date : 'belum ada'],
  ];
  rows.forEach(([label, value]) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = value;
    li.append(span, strong);
    meta.appendChild(li);
  });

  const chips = document.createElement('div');
  chips.className = 'chip-row';
  const group = state.groups.find((item) => item.id === account.groupId);
  if (group) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.setProperty('--chip-color', group.color || 'var(--accent)');
    chip.textContent = group.name;
    chips.appendChild(chip);
  }
  (account.labels || []).forEach((label) => {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain';
    chip.textContent = label;
    chips.appendChild(chip);
  });
  if (!chips.children.length) {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain muted';
    chip.textContent = 'tanpa grup & label';
    chips.appendChild(chip);
  }

  const actions = document.createElement('div');
  actions.className = 'account-actions';
  const makeButton = (label, action, variant = 'btn btn-sm') => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = variant;
    button.dataset.action = action;
    button.textContent = label;
    return button;
  };
  actions.append(
    makeButton('Input metrik', 'metrics', 'btn btn-sm btn-primary'),
    makeButton('Ubah', 'edit'),
    makeButton('Hapus', 'delete', 'btn btn-sm btn-ghost text-danger')
  );

  card.append(head, meta, chips, actions);
  return card;
}

function renderList() {
  if (!els.list) return;
  buildFilterOptions();
  const rows = filteredAccounts();

  if (!state.accounts.length) {
    els.list.replaceChildren();
    els.summary.textContent = 'Belum ada akun. Tambahkan akun pertama Anda.';
    return;
  }

  if (!rows.length) {
    els.list.replaceChildren();
    els.summary.textContent = `0 dari ${state.accounts.length} akun cocok dengan filter.`;
    return;
  }

  els.list.replaceChildren(...rows.map(accountCard));
  els.summary.textContent = `${rows.length} dari ${state.accounts.length} akun ditampilkan.`;
}

export async function refreshAccounts() {
  await loadData();
  renderList();
}

/* --------------------------------------------------------- form akun */

function groupOptions(selectedId) {
  const options = [{ value: '', label: 'Tanpa grup' }];
  state.groups.forEach((group) => options.push({ value: group.id, label: group.name }));
  const select = options.map((option) => ({
    ...option,
    selected: option.value === (selectedId || ''),
  }));
  return select;
}

async function openAccountForm(account = null) {
  const latest = account ? state.latestMetrics.get(account.id) : null;

  const form = document.createElement('div');
  form.className = 'form-grid';

  const platformSelect = field({
    label: 'Platform',
    name: 'platform',
    value: account?.platform || PLATFORMS[0].id,
    options: PLATFORMS.map((platform) => ({ value: platform.id, label: platform.name })),
    hint: 'Daftar platform mengikuti dukungan resmi di config/platforms.js.',
  });
  form.appendChild(platformSelect);

  form.appendChild(field({
    label: 'Nama tampilan',
    name: 'displayName',
    value: account?.displayName || '',
    placeholder: 'Contoh: Instagram Brand A',
    required: true,
  }));

  form.appendChild(field({
    label: 'Username',
    name: 'handle',
    value: account?.handle || '',
    placeholder: 'tanpa tanda @',
  }));

  const groupField = field({
    label: 'Grup',
    name: 'groupId',
    value: account?.groupId || '',
    options: groupOptions(account?.groupId),
    hint: 'Buat grup lewat tombol Kelola grup.',
  });
  form.appendChild(groupField);

  form.appendChild(field({
    label: 'Label',
    name: 'labels',
    value: (account?.labels || []).join(', '),
    placeholder: 'brand, klien, prioritas',
    hint: 'Pisahkan dengan koma.',
  }));

  form.appendChild(field({
    label: 'Status koneksi',
    name: 'status',
    value: account?.status || 'local',
    options: STATUS_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
    hint: 'Belum ada koneksi API pada fase ini. Gunakan Lokal atau DEMO.',
  }));

  form.appendChild(field({
    label: 'Catatan',
    name: 'notes',
    type: 'textarea',
    value: account?.notes || '',
    placeholder: 'Catatan internal (opsional)',
    rows: 2,
  }));

  if (!account) {
    const info = document.createElement('p');
    info.className = 'muted small';
    info.textContent = 'Setelah akun dibuat, isi metrik harian lewat tombol Input metrik.';
    form.appendChild(info);
  }

  const saved = await openFormModal({
    title: account ? 'Ubah akun' : 'Tambah akun',
    body: form,
    confirmText: account ? 'Simpan perubahan' : 'Tambah akun',
    onSubmit: async () => {
      const missing = validateRequired(form, ['displayName']);
      if (missing) throw new Error(missing);

      const values = readForm(form);
      const payload = {
        platform: values.platform,
        displayName: values.displayName,
        handle: values.handle.replace(/^@/, ''),
        groupId: values.groupId || null,
        labels: processLabels(values.labels),
        status: values.status,
        notes: values.notes,
        mode: values.status === 'demo' ? 'demo' : values.status === 'connected' ? 'connected' : 'local',
        lastSyncAt: values.status === 'connected' ? new Date().toISOString() : null,
      };

      if (account) {
        await accountsRepo.update(account.id, payload);
        await auditRepo.append('account.update', 'accounts', account.id, { displayName: payload.displayName });
      } else {
        const created = await accountsRepo.create(payload);
        await auditRepo.append('account.create', 'accounts', created.id, { displayName: payload.displayName });
      }
    },
  });

  if (saved) {
    await refreshAccounts();
    notifyDataChanged();
    toast(account ? 'Akun diperbarui.' : 'Akun ditambahkan.', { type: 'ok' });
  }
}

/* -------------------------------------------------------- form metrik */

async function openMetricsForm(account) {
  const date = todayIso();
  const existing = await metricsDailyRepo.findOne(account.id, date);
  const base = existing || state.latestMetrics.get(account.id) || {};

  const form = document.createElement('div');
  form.className = 'form-grid';

  form.appendChild(field({
    label: 'Tanggal',
    name: 'date',
    type: 'date',
    value: date,
    required: true,
    hint: 'Satu akun satu baris per tanggal. Tanggal yang sama akan diperbarui.',
  }));

  const numericFields = [
    ['followers', 'Followers', 'Jumlah follower saat ini'],
    ['following', 'Following', 'Jumlah akun yang diikuti'],
    ['postCount', 'Postingan', 'Total postingan'],
    ['views', 'Views', 'Total tayangan pada periode input'],
    ['reach', 'Reach', 'Jumlah akun yang dijangkau'],
    ['impressions', 'Impressions', 'Jumlah penayangan'],
    ['likes', 'Likes', ''],
    ['comments', 'Komentar', ''],
    ['shares', 'Shares', ''],
    ['saves', 'Saves', ''],
  ];

  const grid = document.createElement('div');
  grid.className = 'form-grid metric-grid';
  numericFields.forEach(([name, label, hint]) => {
    grid.appendChild(numberField({
      label,
      name,
      value: base[name] ?? '',
      placeholder: '0',
      hint,
    }));
  });
  form.appendChild(grid);

  form.appendChild(field({
    label: 'Sumber data',
    name: 'source',
    options: [
      { value: 'manual', label: 'Input manual' },
      { value: 'api', label: 'API (nanti)' },
      { value: 'demo', label: 'DEMO (data uji)' },
    ],
    hint: 'Angka dari platform resmi sebaiknya dicatat sebagai manual sampai Fase 7.',
  }));

  const saved = await openFormModal({
    title: `Input metrik — ${account.displayName || account.handle || 'akun'}`,
    body: form,
    confirmText: 'Simpan metrik',
    onSubmit: async () => {
      const values = readForm(form);
      if (!values.date) throw new Error('Tanggal wajib diisi.');
      if (values.date > todayIso()) throw new Error('Tanggal tidak boleh di masa depan.');

      const payload = {
        accountId: account.id,
        date: values.date,
        source: values.source || 'manual',
        fetchedAt: new Date().toISOString(),
      };
      for (const [key] of numericFields) payload[key] = values[key];

      if (numericFields.every(([key]) => payload[key] === null)) {
        throw new Error('Isi minimal satu angka metrik.');
      }

      await metricsDailyRepo.upsert(payload);
      await auditRepo.append('metrics.upsert', 'metricsDaily', null, { accountId: account.id, date: values.date });
    },
  });

  if (saved) {
    await refreshAccounts();
    notifyDataChanged();
    toast('Metrik tersimpan.', { type: 'ok', title: 'Tersimpan' });
  }
}

/* ----------------------------------------------------------- hapus akun */

async function deleteAccount(account) {
  const label = account.displayName || account.handle || 'akun ini';
  const ok = await confirmDialog(
    `Akun "${label}" beserta seluruh metrik hariannya akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
    { title: 'Hapus akun?', confirmText: 'Hapus', danger: true }
  );
  if (!ok) return;

  const removed = await metricsDailyRepo.removeByAccount(account.id);
  await accountsRepo.remove(account.id);
  await auditRepo.append('account.delete', 'accounts', account.id, { displayName: label, metricsRemoved: removed });

  await refreshAccounts();
  notifyDataChanged();
  toast(`Akun dihapus beserta ${removed} baris metrik.`, { type: 'ok' });
}

/* ------------------------------------------------------------- grup */

function groupRow(group) {
  const row = document.createElement('div');
  row.className = 'group-row';

  const dot = document.createElement('span');
  dot.className = 'group-dot';
  dot.style.background = group.color || 'var(--accent)';

  const input = document.createElement('input');
  input.className = 'input';
  input.value = group.name;
  input.setAttribute('aria-label', `Nama grup ${group.name}`);

  const count = document.createElement('span');
  count.className = 'badge badge-neutral';
  const used = state.accounts.filter((account) => account.groupId === group.id).length;
  count.textContent = `${used} akun`;

  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'btn btn-sm';
  save.textContent = 'Simpan';
  save.addEventListener('click', async () => {
    const name = input.value.trim();
    if (!name) {
      toast('Nama grup tidak boleh kosong.', { type: 'warn' });
      return;
    }
    await groupsRepo.update(group.id, { name });
    await refreshAccounts();
    notifyDataChanged();
    toast('Nama grup diperbarui.', { type: 'ok' });
  });

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-sm btn-ghost text-danger';
  remove.textContent = 'Hapus';
  remove.addEventListener('click', async () => {
    const ok = await confirmDialog(
      used
        ? `Grup "${group.name}" dipakai ${used} akun. Akun tetap ada, tetapi menjadi tanpa grup.`
        : `Grup "${group.name}" akan dihapus.`,
      { title: 'Hapus grup?', confirmText: 'Hapus', danger: true }
    );
    if (!ok) return;
    for (const account of state.accounts.filter((item) => item.groupId === group.id)) {
      await accountsRepo.update(account.id, { groupId: null });
    }
    await groupsRepo.remove(group.id);
    await refreshAccounts();
    notifyDataChanged();
    toast('Grup dihapus.', { type: 'ok' });
    dialogBody.replaceChildren(buildGroupManagerBody());
  });

  row.append(dot, input, count, save, remove);
  return row;
}

let dialogBody = null;

function buildGroupManagerBody() {
  const wrap = document.createElement('div');
  wrap.className = 'form-grid';

  const addForm = document.createElement('div');
  addForm.className = 'form-grid';

  const nameField = field({ label: 'Nama grup baru', name: 'groupName', placeholder: 'Contoh: Klien, Brand, Pribadi' });
  const colorField = document.createElement('input');
  colorField.type = 'color';
  colorField.name = 'groupColor';
  colorField.value = '#22d3ee';
  colorField.className = 'input input-color';
  colorField.setAttribute('aria-label', 'Warna grup');
  const colorWrap = document.createElement('label');
  colorWrap.className = 'field';
  const colorLabel = document.createElement('span');
  colorLabel.className = 'field-label';
  colorLabel.textContent = 'Warna';
  colorWrap.append(colorLabel, colorField);

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'btn btn-primary btn-sm';
  addButton.textContent = 'Tambah grup';
  addButton.addEventListener('click', async () => {
    const name = nameField.querySelector('input').value.trim();
    if (!name) {
      toast('Isi nama grup.', { type: 'warn' });
      return;
    }
    if (state.groups.some((group) => group.name.toLowerCase() === name.toLowerCase())) {
      toast('Nama grup sudah ada.', { type: 'warn' });
      return;
    }
    await groupsRepo.create({ name, color: colorField.value, description: '' });
    await refreshAccounts();
    notifyDataChanged();
    toast('Grup ditambahkan.', { type: 'ok' });
    dialogBody.replaceChildren(buildGroupManagerBody());
  });

  addForm.append(nameField, colorWrap, addButton);

  const list = document.createElement('div');
  list.className = 'group-list';
  if (!state.groups.length) {
    const empty = document.createElement('p');
    empty.className = 'muted small';
    empty.textContent = 'Belum ada grup.';
    list.appendChild(empty);
  } else {
    state.groups.forEach((group) => list.appendChild(groupRow(group)));
  }

  wrap.append(addForm, list);
  return wrap;
}

async function openGroupManager() {
  dialogBody = buildGroupManagerBody();
  await openFormModal({
    title: 'Kelola grup akun',
    body: dialogBody,
    confirmText: 'Selesai',
    cancelText: '',
  });
  dialogBody = null;
}

/* ------------------------------------------------------------- init */

export function initAccounts() {
  els.list = document.getElementById('account-list');
  els.summary = document.getElementById('account-summary');
  els.filterPlatform = document.getElementById('filter-platform');
  els.filterGroup = document.getElementById('filter-group');
  els.filterStatus = document.getElementById('filter-status');
  const search = document.getElementById('account-search');

  search?.addEventListener('input', () => {
    state.filters.q = search.value;
    renderList();
  });

  els.filterPlatform?.addEventListener('change', () => {
    state.filters.platform = els.filterPlatform.value;
    renderList();
  });
  els.filterGroup?.addEventListener('change', () => {
    state.filters.groupId = els.filterGroup.value;
    renderList();
  });
  els.filterStatus?.addEventListener('change', () => {
    state.filters.status = els.filterStatus.value;
    renderList();
  });

  document.getElementById('account-new')?.addEventListener('click', () => openAccountForm(null));
  document.getElementById('groups-open')?.addEventListener('click', () => openGroupManager());

  els.list?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.account-card');
    if (!button || !card) return;
    const account = state.accounts.find((item) => item.id === card.dataset.id);
    if (!account) return;

    if (button.dataset.action === 'edit') openAccountForm(account);
    if (button.dataset.action === 'metrics') openMetricsForm(account);
    if (button.dataset.action === 'delete') deleteAccount(account);
  });

  refreshAccounts().catch((error) => {
    console.error('[accounts] Gagal memuat akun:', error);
    if (els.summary) els.summary.textContent = 'Gagal memuat data akun.';
    toast('Gagal memuat akun dari database.', { type: 'error' });
  });
}
