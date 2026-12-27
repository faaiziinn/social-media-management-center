/**
 * js/modules/backup-center.js
 * Halaman Backup & Pemulihan.
 *
 * Alur:
 * 1. Buat backup → berkas JSON terunduh (opsional terenkripsi password).
 * 2. Pilih berkas → validasi → pratinjau isi → pilih mode → pulihkan.
 *
 * Tidak ada backup otomatis saat browser tertutup. Berkas disimpan di perangkat.
 */

import { toast, confirmDialog, openFormModal } from '../ui/components.js';
import { field, readForm } from '../ui/forms.js';
import { VERSION } from '../../config/app-config.js';
import { getDatabaseStats } from '../db/db.js';
import {
  downloadBackup,
  readBackupFile,
  validateBackup,
  decryptBackupFile,
  restoreBackup,
  listBackups,
} from '../services/backup.js';
import { isCryptoSupported } from '../services/crypto.js';

const state = {
  parsed: null,
  validation: null,
  mode: 'merge',
};

const els = {};

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('id-ID');
}

/* --------------------------------------------------------- statistik */

async function renderStats() {
  if (!els.count) return;
  try {
    const stats = await getDatabaseStats();
    els.count.textContent = `${stats.totalRecords} record · ${stats.storeCount} store`;
    els.count.className = 'badge badge-ok';
  } catch (error) {
    els.count.textContent = 'database tidak terbaca';
    els.count.className = 'badge badge-danger';
  }
}

/* ------------------------------------------------------------ backup */

async function runBackup() {
  const password = els.password?.value?.trim() || '';
  if (password && password.length < 8) {
    toast('Password minimal 8 karakter.', { type: 'warn' });
    return;
  }
  if (password && !isCryptoSupported()) {
    toast('Browser ini tidak mendukung enkripsi.', { type: 'error' });
    return;
  }

  els.download.disabled = true;
  try {
    const result = await downloadBackup({ appVersion: VERSION, password: password || null });
    await renderStats();
    await renderHistory();
    toast(
      `Backup ${result.encrypted ? 'terenkripsi ' : ''}tersimpan: ${result.filename} (${formatBytes(result.size)}).`,
      { type: 'ok', title: 'Backup dibuat' }
    );
    if (els.password) els.password.value = '';
  } catch (error) {
    console.error('[backup] Gagal membuat backup:', error);
    toast(error.message || 'Backup gagal dibuat.', { type: 'error' });
  } finally {
    els.download.disabled = false;
  }
}

/* ---------------------------------------------------------- pemulihan */

function renderPreview() {
  if (!els.preview) return;
  const { validation, parsed } = state;

  if (!validation) {
    els.preview.hidden = true;
    els.preview.replaceChildren();
    els.run.disabled = true;
    return;
  }

  els.preview.hidden = false;
  const wrap = document.createElement('div');
  wrap.className = 'form-grid';

  const summary = document.createElement('dl');
  summary.className = 'def-list';
  const rows = [
    ['Dibuat', formatDateTime(validation.meta?.createdAt)],
    ['Versi aplikasi', validation.meta?.appVersion || '—'],
    ['Versi skema', String(validation.meta?.schemaVersion ?? '—')],
    ['Total record', String(validation.totalRecords ?? 0)],
    ['Terenkripsi', parsed?.meta?.encrypted ? 'ya' : 'tidak'],
  ];
  rows.forEach(([key, value]) => {
    const dt = document.createElement('dt');
    dt.textContent = key;
    const dd = document.createElement('dd');
    dd.textContent = value;
    summary.append(dt, dd);
  });
  wrap.appendChild(summary);

  if (validation.errors.length) {
    const list = document.createElement('ul');
    list.className = 'notice-list notice-danger';
    validation.errors.forEach((message) => {
      const li = document.createElement('li');
      li.textContent = message;
      list.appendChild(li);
    });
    wrap.appendChild(list);
  }

  if (validation.warnings.length) {
    const list = document.createElement('ul');
    list.className = 'notice-list notice-warn';
    validation.warnings.forEach((message) => {
      const li = document.createElement('li');
      li.textContent = message;
      list.appendChild(li);
    });
    wrap.appendChild(list);
  }

  if (validation.counts) {
    const table = document.createElement('div');
    table.className = 'table-wrap';
    const el = document.createElement('table');
    el.className = 'table';
    const head = document.createElement('thead');
    head.innerHTML = '<tr><th>Store</th><th class="num">Record</th></tr>';
    const body = document.createElement('tbody');
    Object.entries(validation.counts).forEach(([store, count]) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.textContent = store;
      const td2 = document.createElement('td');
      td2.className = 'num';
      td2.textContent = String(count);
      tr.append(td1, td2);
      body.appendChild(tr);
    });
    el.append(head, body);
    table.appendChild(el);
    wrap.appendChild(table);
  }

  els.preview.replaceChildren(wrap);
  els.run.disabled = !validation.ok;
}

async function handleFile(file) {
  state.parsed = null;
  state.validation = null;
  renderPreview();
  if (!file) return;

  try {
    let parsed = await readBackupFile(file);

    if (parsed?.meta?.encrypted) {
      const password = await promptPassword();
      if (!password) return;
      parsed = await decryptBackupFile(parsed, password);
    }

    const validation = await validateBackup(parsed);
    state.parsed = parsed;
    state.validation = validation;
    renderPreview();

    if (!validation.ok) toast('Berkas backup tidak valid. Lihat daftar masalah.', { type: 'error' });
  } catch (error) {
    toast(error.message || 'Gagal membaca berkas.', { type: 'error' });
  }
}

function promptPassword() {
  const form = document.createElement('div');
  form.className = 'form-grid';
  form.appendChild(field({
    label: 'Password backup',
    name: 'password',
    type: 'password',
    required: true,
    hint: 'Masukkan password yang dipakai saat membuat backup.',
  }));

  return openFormModal({
    title: 'Berkas terenkripsi',
    body: form,
    confirmText: 'Buka',
    onSubmit: async () => {
      const values = readForm(form);
      if (!values.password) throw new Error('Password wajib diisi.');
      form.dataset.password = values.password;
    },
  }).then((ok) => (ok ? form.dataset.password : null));
}

async function runRestore() {
  if (!state.validation?.ok || !state.parsed) return;

  const isReplace = state.mode === 'replace';
  const ok = await confirmDialog(
    isReplace
      ? 'Mode GANTI SEMUA akan mengosongkan setiap store lalu mengisi dari backup. Data saat ini hilang dan tidak dapat dikembalikan tanpa backup lain.'
      : `Mode GABUNG akan menambahkan ${state.validation.totalRecords} record yang belum ada. Record dengan id sama dilewati.`,
    { title: isReplace ? 'Ganti semua data?' : 'Gabungkan data?', confirmText: 'Pulihkan', danger: isReplace }
  );
  if (!ok) return;

  els.run.disabled = true;
  try {
    const result = await restoreBackup(state.parsed, { mode: state.mode });
    await renderStats();
    await renderHistory();
    toast(
      `Pemulihan selesai: ${result.inserted} ditambahkan, ${result.skipped} dilewati, ${result.cleared} dihapus lebih dulu.`,
      { type: 'ok', title: 'Data dipulihkan' }
    );
    document.dispatchEvent(new CustomEvent('data:accounts-changed'));
    document.dispatchEvent(new CustomEvent('data:content-changed'));

    state.parsed = null;
    state.validation = null;
    if (els.file) els.file.value = '';
    renderPreview();
  } catch (error) {
    console.error('[backup] Restore gagal:', error);
    toast(error.message || 'Pemulihan gagal.', { type: 'error' });
  } finally {
    els.run.disabled = false;
  }
}

/* ------------------------------------------------------------ riwayat */

async function renderHistory() {
  const wrap = els.history;
  if (!wrap) return;
  const rows = await listBackups();
  if (els.historyCount) els.historyCount.textContent = String(rows.length);

  if (!rows.length) {
    const empty = document.createElement('p');
    empty.className = 'muted small';
    empty.textContent = 'Belum ada backup dibuat dari perangkat ini.';
    wrap.replaceChildren(empty);
    return;
  }

  const items = rows.slice(0, 20).map((row) => {
    const card = document.createElement('div');
    card.className = 'agenda-row';

    const when = document.createElement('span');
    when.className = 'agenda-when';
    when.textContent = formatDateTime(row.createdAt);

    const detail = document.createElement('span');
    detail.className = 'agenda-title';
    detail.textContent = `${formatBytes(row.size)} · ${row.encrypted ? 'terenkripsi' : 'JSON biasa'} · ${Object.values(row.counts || {}).reduce((sum, value) => sum + value, 0)} record`;

    const badge = document.createElement('span');
    badge.className = `badge ${row.encrypted ? 'badge-ok' : 'badge-neutral'}`;
    badge.textContent = row.encrypted ? 'AES-GCM' : 'terbuka';

    card.append(when, detail, badge);
    return card;
  });

  wrap.replaceChildren(...items);
}

/* --------------------------------------------------------------- init */

export function initBackupCenter() {
  els.count = document.getElementById('backup-count');
  els.password = document.getElementById('backup-password');
  els.download = document.getElementById('backup-download');
  els.file = document.getElementById('restore-file');
  els.preview = document.getElementById('restore-preview');
  els.run = document.getElementById('restore-run');
  els.history = document.getElementById('backup-history');
  els.historyCount = document.getElementById('backup-history-count');

  els.download?.addEventListener('click', runBackup);
  els.file?.addEventListener('change', (event) => handleFile(event.target.files?.[0]));
  els.run?.addEventListener('click', runRestore);

  document.getElementById('restore-mode')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    state.mode = button.dataset.mode;
    document.querySelectorAll('#restore-mode [data-mode]').forEach((item) => {
      item.setAttribute('aria-checked', String(item.dataset.mode === state.mode));
    });
  });

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'backup') {
      renderStats();
      renderHistory();
    }
  });

  renderStats();
  renderHistory();
}
