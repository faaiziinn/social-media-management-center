/**
 * js/modules/competitors.js
 * Analisis kompetitor memakai data publik yang Anda masukkan sendiri.
 *
 * PENTING: tidak ada API yang memberi statistik privat kompetitor.
 * Semua angka di halaman ini berasal dari input manual (angka yang terlihat
 * di profil publik) atau dari backup yang Anda pulihkan.
 */

import {
  competitorsRepo,
  competitorSnapshotsRepo,
  accountsRepo,
  auditRepo,
} from '../db/repositories.js';
import { PLATFORMS, getPlatform } from '../../config/platforms.js';
import { toast, confirmDialog, openFormModal, openModal } from '../ui/components.js';
import { field, numberField, readForm, validateRequired } from '../ui/forms.js';
import { todayIso, formatNumber, formatDelta } from '../services/analytics.js';

const state = {
  competitors: [],
  snapshots: [],
  accounts: [],
  filters: { q: '', platform: '' },
};

const els = {};

function platformName(id) {
  return getPlatform(id)?.name || id || '—';
}

function snapshotsFor(id) {
  return state.snapshots
    .filter((row) => row.competitorId === id)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function latestFor(id) {
  return snapshotsFor(id).at(-1) || null;
}

function notifyChanged() {
  document.dispatchEvent(new CustomEvent('data:competitors-changed'));
}

/* ---------------------------------------------------------------- muat */

async function load() {
  const [competitors, snapshots, accounts] = await Promise.all([
    competitorsRepo.list(),
    competitorSnapshotsRepo.list(),
    accountsRepo.list(),
  ]);
  state.competitors = competitors;
  state.snapshots = snapshots;
  state.accounts = accounts;
}

/* -------------------------------------------------------------- render */

function filtered() {
  const needle = state.filters.q.toLowerCase();
  return state.competitors.filter((item) => {
    if (state.filters.platform && item.platform !== state.filters.platform) return false;
    if (!needle) return true;
    return `${item.displayName || ''} ${item.handle || ''}`.toLowerCase().includes(needle);
  });
}

function competitorCard(item) {
  const card = document.createElement('article');
  card.className = 'content-card';
  card.dataset.id = item.id;

  const head = document.createElement('div');
  head.className = 'content-head';

  const title = document.createElement('strong');
  title.className = 'content-title';
  title.textContent = item.displayName || item.handle || '(tanpa nama)';

  const platform = document.createElement('span');
  platform.className = 'badge badge-neutral';
  platform.textContent = platformName(item.platform);

  head.append(title, platform);

  const latest = latestFor(item.id);
  const all = snapshotsFor(item.id);
  const previous = all.length >= 2 ? all[all.length - 2] : null;

  const meta = document.createElement('p');
  meta.className = 'content-meta';
  meta.textContent = latest
    ? `${latest.date} · ${formatNumber(latest.followers)} follower · ${formatNumber(latest.posts)} postingan`
    : 'Belum ada snapshot. Tambahkan angka publik yang Anda lihat.';

  const growth = latest && previous && latest.followers !== null && previous.followers !== null
    ? latest.followers - previous.followers
    : null;

  const chips = document.createElement('div');
  chips.className = 'chip-row';
  if (item.handle) {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain';
    chip.textContent = `@${item.handle}`;
    chips.appendChild(chip);
  }
  if (growth !== null) {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain';
    chip.textContent = `${formatDelta(growth)} sejak snapshot sebelumnya`;
    chips.appendChild(chip);
  }
  if (item.note) {
    const chip = document.createElement('span');
    chip.className = 'chip chip-plain muted';
    chip.textContent = item.note;
    chips.appendChild(chip);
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
    makeButton('Snapshot baru', 'snapshot', 'btn btn-sm btn-primary'),
    makeButton('Riwayat', 'history'),
    makeButton('Ubah', 'edit'),
    makeButton('Hapus', 'delete', 'btn btn-sm btn-ghost text-danger')
  );

  card.append(head, meta, chips, actions);
  return card;
}

function renderComparison() {
  if (!els.comparison) return;
  const rows = [];

  const myLatest = state.accounts.map((account) => ({
    name: account.displayName || account.handle || '(tanpa nama)',
    platform: platformName(account.platform),
    followers: null,
    kind: 'Akun saya',
  }));

  const competitorRows = state.competitors.map((item) => {
    const latest = latestFor(item.id);
    return {
      name: item.displayName || item.handle || '(tanpa nama)',
      platform: platformName(item.platform),
      followers: latest?.followers ?? null,
      kind: 'Kompetitor',
    };
  });

  rows.push(...myLatest, ...competitorRows);

  const values = rows.map((row) => row.followers).filter((value) => value !== null);
  const max = values.length ? Math.max(...values) : 1;

  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'muted small';
    p.textContent = 'Belum ada data untuk dibandingkan.';
    els.comparison.replaceChildren(p);
    return;
  }

  els.comparison.replaceChildren(
    ...rows.map((row) => {
      const wrap = document.createElement('div');
      wrap.className = 'hbar-row';

      const label = document.createElement('span');
      label.className = 'hbar-label';
      label.textContent = `${row.name} · ${row.kind}`;

      const track = document.createElement('span');
      track.className = 'hbar-track';
      const fill = document.createElement('span');
      fill.className = 'hbar-fill';
      if (row.followers !== null) fill.style.width = `${Math.max(2, Math.round((row.followers / max) * 100))}%`;
      else fill.style.width = '0%';
      track.appendChild(fill);

      const value = document.createElement('span');
      value.className = 'hbar-value';
      value.textContent = row.followers === null ? '—' : formatNumber(row.followers);

      wrap.append(label, track, value);
      return wrap;
    })
  );
}

function render() {
  if (!els.list) return;
  const rows = filtered();

  if (!state.competitors.length) {
    els.list.replaceChildren();
    els.summary.textContent = 'Belum ada kompetitor. Tambahkan akun publik yang ingin dipantau.';
  } else if (!rows.length) {
    els.list.replaceChildren();
    els.summary.textContent = `0 dari ${state.competitors.length} kompetitor cocok dengan filter.`;
  } else {
    els.list.replaceChildren(...rows.map(competitorCard));
    els.summary.textContent = `${rows.length} dari ${state.competitors.length} kompetitor ditampilkan.`;
  }

  renderComparison();
}

export async function refreshCompetitors() {
  try {
    await load();
    render();
  } catch (error) {
    console.error('[competitors] Gagal memuat data:', error);
    if (els.summary) els.summary.textContent = 'Gagal memuat kompetitor.';
  }
}

/* ---------------------------------------------------------------- form */

async function openCompetitorForm(item = null) {
  const form = document.createElement('div');
  form.className = 'form-grid';

  form.appendChild(field({
    label: 'Platform',
    name: 'platform',
    value: item?.platform || 'instagram',
    options: PLATFORMS.map((platform) => ({ value: platform.id, label: platform.name })),
  }));

  form.appendChild(field({
    label: 'Nama tampilan',
    name: 'displayName',
    value: item?.displayName || '',
    placeholder: 'Contoh: Kompetitor A',
    required: true,
  }));

  form.appendChild(field({
    label: 'Username',
    name: 'handle',
    value: item?.handle || '',
    placeholder: 'tanpa tanda @',
  }));

  form.appendChild(field({
    label: 'Tautan profil',
    name: 'url',
    type: 'url',
    value: item?.url || '',
    placeholder: 'https://…',
    hint: 'Opsional. Hanya untuk catatan Anda.',
  }));

  form.appendChild(field({
    label: 'Catatan',
    name: 'note',
    type: 'textarea',
    rows: 2,
    value: item?.note || '',
    placeholder: 'Apa yang ingin Anda pantau dari akun ini?',
  }));

  const saved = await openFormModal({
    title: item ? 'Ubah kompetitor' : 'Tambah kompetitor',
    body: form,
    confirmText: item ? 'Simpan' : 'Tambah',
    onSubmit: async () => {
      const missing = validateRequired(form, ['displayName']);
      if (missing) throw new Error(missing);
      const values = readForm(form);
      const payload = {
        platform: values.platform,
        displayName: values.displayName,
        handle: values.handle.replace(/^@/, ''),
        url: values.url,
        note: values.note,
      };
      if (item) {
        await competitorsRepo.update(item.id, payload);
        await auditRepo.append('competitor.update', 'competitors', item.id, { name: payload.displayName });
      } else {
        const created = await competitorsRepo.create(payload);
        await auditRepo.append('competitor.create', 'competitors', created.id, { name: payload.displayName });
      }
    },
  });

  if (saved) {
    await refreshCompetitors();
    notifyChanged();
    toast(item ? 'Kompetitor diperbarui.' : 'Kompetitor ditambahkan.', { type: 'ok' });
  }
}

async function openSnapshotForm(item) {
  const form = document.createElement('div');
  form.className = 'form-grid';

  form.appendChild(field({
    label: 'Tanggal',
    name: 'date',
    type: 'date',
    value: todayIso(),
    required: true,
    hint: 'Satu kompetitor satu baris per tanggal. Tanggal sama akan diperbarui.',
  }));

  const row = document.createElement('div');
  row.className = 'form-grid two-col';
  row.appendChild(numberField({ label: 'Followers', name: 'followers', placeholder: '0' }));
  row.appendChild(numberField({ label: 'Postingan', name: 'posts', placeholder: '0' }));
  form.appendChild(row);

  form.appendChild(numberField({
    label: 'Rata-rata engagement per postingan',
    name: 'avgEngagement',
    placeholder: '0',
    hint: 'Opsional, bila angka terlihat di profil publik.',
  }));

  const note = document.createElement('p');
  note.className = 'muted small';
  note.textContent = 'Masukkan hanya angka yang terlihat publik. Jangan menebak.';
  form.appendChild(note);

  const saved = await openFormModal({
    title: `Snapshot — ${item.displayName || item.handle || 'kompetitor'}`,
    body: form,
    confirmText: 'Simpan snapshot',
    onSubmit: async () => {
      const values = readForm(form);
      if (!values.date) throw new Error('Tanggal wajib diisi.');
      if (values.date > todayIso()) throw new Error('Tanggal tidak boleh di masa depan.');
      if (values.followers === null && values.posts === null) {
        throw new Error('Isi minimal satu angka.');
      }

      const payload = {
        competitorId: item.id,
        date: values.date,
        followers: values.followers,
        posts: values.posts,
        avgEngagement: values.avgEngagement,
      };

      const existing = state.snapshots.find(
        (snap) => snap.competitorId === item.id && snap.date === values.date
      );
      if (existing) await competitorSnapshotsRepo.update(existing.id, payload);
      else await competitorSnapshotsRepo.create(payload);

      await auditRepo.append('competitor.snapshot', 'competitorSnapshots', item.id, { date: values.date });
    },
  });

  if (saved) {
    await refreshCompetitors();
    notifyChanged();
    toast('Snapshot tersimpan.', { type: 'ok' });
  }
}

async function openHistory(item) {
  const rows = snapshotsFor(item.id);
  const body = document.createElement('div');

  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'muted small';
    p.textContent = 'Belum ada snapshot.';
    body.appendChild(p);
  } else {
    const table = document.createElement('div');
    table.className = 'table-wrap';
    const el = document.createElement('table');
    el.className = 'table';
    el.innerHTML = '<thead><tr><th>Tanggal</th><th class="num">Followers</th><th class="num">Perubahan</th><th class="num">Postingan</th></tr></thead>';
    const tbody = document.createElement('tbody');
    rows.forEach((row, index) => {
      const previous = index > 0 ? rows[index - 1].followers : null;
      const delta = previous !== null && row.followers !== null ? row.followers - previous : null;
      const tr = document.createElement('tr');
      const cells = [
        row.date,
        row.followers === null ? '—' : formatNumber(row.followers),
        delta === null ? '—' : formatDelta(delta),
        row.posts === null ? '—' : formatNumber(row.posts),
      ];
      cells.forEach((value, cellIndex) => {
        const td = document.createElement('td');
        td.textContent = value;
        if (cellIndex > 0) td.className = 'num';
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    el.appendChild(tbody);
    table.appendChild(el);
    body.appendChild(table);
  }

  await openModal({
    title: `Riwayat — ${item.displayName || item.handle || 'kompetitor'}`,
    body,
    confirmText: 'Tutup',
    cancelText: '',
  });
}

async function deleteCompetitor(item) {
  const ok = await confirmDialog(
    `Kompetitor "${item.displayName || item.handle || '(tanpa nama)'}" dan semua snapshot-nya akan dihapus.`,
    { title: 'Hapus kompetitor?', confirmText: 'Hapus', danger: true }
  );
  if (!ok) return;

  const snapshots = snapshotsFor(item.id);
  for (const snap of snapshots) await competitorSnapshotsRepo.remove(snap.id);
  await competitorsRepo.remove(item.id);
  await auditRepo.append('competitor.delete', 'competitors', item.id, { snapshots: snapshots.length });
  await refreshCompetitors();
  notifyChanged();
  toast('Kompetitor dihapus.', { type: 'ok' });
}

/* ---------------------------------------------------------------- init */

export function initCompetitors() {
  els.list = document.getElementById('competitor-list');
  els.summary = document.getElementById('competitor-summary');
  els.comparison = document.getElementById('competitor-comparison');
  const search = document.getElementById('competitor-search');
  const platform = document.getElementById('competitor-platform');

  if (platform) {
    platform.replaceChildren(
      new Option('Semua platform', ''),
      ...PLATFORMS.map((item) => new Option(item.name, item.id))
    );
  }

  search?.addEventListener('input', () => {
    state.filters.q = search.value;
    render();
  });
  platform?.addEventListener('change', () => {
    state.filters.platform = platform.value;
    render();
  });

  document.getElementById('competitor-new')?.addEventListener('click', () => openCompetitorForm(null));

  els.list?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.content-card');
    if (!button || !card) return;
    const item = state.competitors.find((row) => row.id === card.dataset.id);
    if (!item) return;

    if (button.dataset.action === 'snapshot') openSnapshotForm(item);
    if (button.dataset.action === 'history') openHistory(item);
    if (button.dataset.action === 'edit') openCompetitorForm(item);
    if (button.dataset.action === 'delete') deleteCompetitor(item);
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'competitors') refreshCompetitors();
  });
  document.addEventListener('data:accounts-changed', () => refreshCompetitors());

  refreshCompetitors();
}
