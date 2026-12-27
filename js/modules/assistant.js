/**
 * js/modules/assistant.js
 * Asisten konten berbasis prompt.
 *
 * Dua mode:
 * 1. Perpustakaan prompt: simpan template prompt dengan placeholder.
 * 2. Permintaan AI: hanya jalan bila BACKEND_URL diisi. Tanpa backend,
 *    tombol kirim dinonaktifkan dan ditampilkan alasannya. Tidak ada
 *    angka karangan dan tidak ada "AI palsu".
 *
 * Backend yang diharapkan (Cloudflare Worker) menerima POST /ai/generate
 * dengan body { prompt, purpose } dan mengembalikan { text }.
 */

import { promptsRepo, aiRequestsRepo, auditRepo } from '../db/repositories.js';
import { BACKEND_URL, REQUEST_TIMEOUT_MS } from '../../config/app-config.js';
import { getPlatform, PLATFORMS } from '../../config/platforms.js';
import { toast, confirmDialog, openFormModal } from '../ui/components.js';
import { field, readForm, validateRequired } from '../ui/forms.js';

const PLACEHOLDERS = ['{topik}', '{audiens}', '{nada}', '{panjang}', '{platform}', '{tujuan}'];

const PURPOSES = [
  { value: 'caption', label: 'Caption postingan' },
  { value: 'idea', label: 'Ide konten' },
  { value: 'script', label: 'Skrip video' },
  { value: 'reply', label: 'Balasan komentar' },
  { value: 'hashtag', label: 'Hashtag' },
  { value: 'other', label: 'Lainnya' },
];

const DEFAULT_PROMPTS = [
  {
    title: 'Caption Instagram',
    purpose: 'caption',
    platform: 'instagram',
    tags: ['caption', 'instagram'],
    template:
      'Buat caption Instagram untuk topik {topik}, gaya {nada}, panjang {panjang} kalimat, ' +
      'sasaran audiens {audiens}. Sertakan 5 hashtag relevan dan satu call-to-action.',
  },
  {
    title: 'Ide konten 7 hari',
    purpose: 'idea',
    platform: '',
    tags: ['ide', 'kalender'],
    template:
      'Buat 7 ide konten untuk {platform} tentang {topik}, tujuan {tujuan}, ' +
      'audiens {audiens}. Tiap ide: judul, format, dan hook pembuka 1 kalimat.',
  },
  {
    title: 'Skrip video pendek',
    purpose: 'script',
    platform: 'tiktok',
    tags: ['video', 'skrip'],
    template:
      'Buat skrip video 30 detik untuk TikTok tentang {topik}, nada {nada}. ' +
      'Format: hook 3 detik, isi 20 detik, call-to-action 7 detik. Tambahkan teks layar.',
  },
];

const state = { prompts: [], requests: [], selected: null, values: {} };
const els = {};

/* ---------------------------------------------------------------- muat */

async function load() {
  const [prompts, requests] = await Promise.all([promptsRepo.list(), aiRequestsRepo.list()]);
  state.prompts = prompts;
  state.requests = requests.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  if (!state.prompts.length) {
    for (const prompt of DEFAULT_PROMPTS) {
      await promptsRepo.create({ ...prompt, tags: prompt.tags || [] });
    }
    state.prompts = await promptsRepo.list();
  }
}

/* -------------------------------------------------------------- render */

function renderPromptList() {
  if (!els.promptList) return;
  if (!state.prompts.length) {
    els.promptList.replaceChildren();
    els.promptSummary.textContent = 'Belum ada prompt. Tambahkan template pertama Anda.';
    return;
  }

  els.promptList.replaceChildren(
    ...state.prompts.map((prompt) => {
      const card = document.createElement('article');
      card.className = 'content-card';
      card.dataset.id = prompt.id;
      if (state.selected?.id === prompt.id) card.classList.add('is-selected');

      const head = document.createElement('div');
      head.className = 'content-head';
      const title = document.createElement('strong');
      title.className = 'content-title';
      title.textContent = prompt.title;
      const badge = document.createElement('span');
      badge.className = 'badge badge-neutral';
      badge.textContent = PURPOSES.find((item) => item.value === prompt.purpose)?.label || prompt.purpose;
      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'content-meta';
      meta.textContent = prompt.platform ? `Platform: ${getPlatform(prompt.platform)?.name || prompt.platform}` : 'Semua platform';

      const preview = document.createElement('p');
      preview.className = 'muted small';
      preview.textContent = prompt.template.slice(0, 120) + (prompt.template.length > 120 ? '…' : '');

      const actions = document.createElement('div');
      actions.className = 'content-actions';
      const make = (label, action, className = 'btn btn-sm') => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.dataset.action = action;
        button.textContent = label;
        return button;
      };
      actions.append(
        make('Pakai', 'use', 'btn btn-sm btn-primary'),
        make('Ubah', 'edit'),
        make('Hapus', 'delete', 'btn btn-sm btn-ghost text-danger')
      );

      card.append(head, meta, preview, actions);
      return card;
    })
  );
  els.promptSummary.textContent = `${state.prompts.length} prompt tersimpan.`;
}

function renderBuilder() {
  if (!els.builder) return;
  const prompt = state.selected;
  if (!prompt) {
    els.builder.replaceChildren();
    const p = document.createElement('p');
    p.className = 'muted small';
    p.textContent = 'Pilih prompt dari daftar untuk mulai menyusun.';
    els.builder.appendChild(p);
    if (els.result) els.result.textContent = '';
    return;
  }

  const form = document.createElement('div');
  form.className = 'form-grid';

  const makeField = (name, label, value) => {
    const wrap = document.createElement('label');
    wrap.className = 'field';
    const span = document.createElement('span');
    span.className = 'field-label';
    span.textContent = label;
    const input = document.createElement('input');
    input.className = 'input';
    input.name = name;
    input.value = value || '';
    input.placeholder = `{${name}}`;
    wrap.append(span, input);
    return wrap;
  };

  form.appendChild(makeField('topik', 'Topik', state.values.topik));
  form.appendChild(makeField('audiens', 'Audiens', state.values.audiens));
  form.appendChild(makeField('nada', 'Nada', state.values.nada));
  form.appendChild(makeField('panjang', 'Panjang', state.values.panjang));
  form.appendChild(makeField('platform', 'Platform', state.values.platform));
  form.appendChild(makeField('tujuan', 'Tujuan', state.values.tujuan));

  const preview = document.createElement('div');
  preview.className = 'card';
  const previewTitle = document.createElement('strong');
  previewTitle.textContent = 'Prompt final';
  const previewText = document.createElement('pre');
  previewText.className = 'prompt-preview';
  previewText.textContent = buildPrompt(prompt);
  preview.append(previewTitle, previewText);

  els.builder.replaceChildren(form, preview);

  form.addEventListener('input', () => {
    state.values = {
      topik: form.querySelector('[name=topik]').value,
      audiens: form.querySelector('[name=audiens]').value,
      nada: form.querySelector('[name=nada]').value,
      panjang: form.querySelector('[name=panjang]').value,
      platform: form.querySelector('[name=platform]').value,
      tujuan: form.querySelector('[name=tujuan]').value,
    };
    previewText.textContent = buildPrompt(prompt);
  });
}

function buildPrompt(prompt) {
  const values = state.values;
  const fallback = {
    topik: values.topik || '[topik]',
    audiens: values.audiens || '[audiens]',
    nada: values.nada || '[nada]',
    panjang: values.panjang || '[panjang]',
    platform: values.platform || '[platform]',
    tujuan: values.tujuan || '[tujuan]',
  };
  return prompt.template.replace(/\{(\w+)\}/g, (_, key) => fallback[key] ?? `{${key}}`);
}

function renderResult(text) {
  if (!els.result) return;
  els.result.textContent = text || '';
}

function renderHistory() {
  if (!els.history) return;
  if (!state.requests.length) {
    els.history.replaceChildren();
    const p = document.createElement('p');
    p.className = 'muted small';
    p.textContent = 'Belum ada permintaan AI.';
    els.history.appendChild(p);
    return;
  }

  els.history.replaceChildren(
    ...state.requests.slice(0, 20).map((request) => {
      const row = document.createElement('div');
      row.className = 'agenda-row';
      const when = document.createElement('span');
      when.className = 'agenda-when';
      when.textContent = new Date(request.createdAt).toLocaleString('id-ID');
      const title = document.createElement('span');
      title.className = 'agenda-title';
      title.textContent = `${request.purpose || 'permintaan'} · ${(request.prompt || '').slice(0, 60)}`;
      const badge = document.createElement('span');
      badge.className = request.status === 'ok' ? 'badge badge-ok' : 'badge badge-danger';
      badge.textContent = request.status === 'ok' ? 'Berhasil' : 'Gagal';
      row.append(when, title, badge);
      return row;
    })
  );
}

function renderBackendStatus() {
  if (!els.backend) return;
  if (BACKEND_URL) {
    els.backend.textContent = `Backend aktif: ${BACKEND_URL}`;
    els.backend.className = 'badge badge-ok';
  } else {
    els.backend.textContent = 'Backend belum diisi. AI nonaktif.';
    els.backend.className = 'badge badge-warn';
  }
}

/* ---------------------------------------------------------------- aksi */

async function openPromptForm(item = null) {
  const form = document.createElement('div');
  form.className = 'form-grid';

  form.appendChild(field({
    label: 'Judul prompt',
    name: 'title',
    value: item?.title || '',
    placeholder: 'Contoh: Caption Instagram',
    required: true,
  }));

  form.appendChild(field({
    label: 'Tujuan',
    name: 'purpose',
    value: item?.purpose || 'caption',
    options: PURPOSES,
  }));

  form.appendChild(field({
    label: 'Platform',
    name: 'platform',
    value: item?.platform || '',
    options: [{ value: '', label: 'Semua platform' }, ...PLATFORMS.map((platform) => ({ value: platform.id, label: platform.name }))],
  }));

  form.appendChild(field({
    label: 'Template',
    name: 'template',
    type: 'textarea',
    rows: 5,
    value: item?.template || '',
    placeholder: 'Gunakan placeholder: {topik}, {audiens}, {nada}, {panjang}, {platform}, {tujuan}',
    required: true,
    hint: 'Placeholder ditulis dengan kurung kurawal. Teks di luar placeholder akan dikirim apa adanya.',
  }));

  form.appendChild(field({
    label: 'Tag (pisahkan dengan koma)',
    name: 'tags',
    value: (item?.tags || []).join(', '),
    placeholder: 'caption, instagram',
  }));

  const saved = await openFormModal({
    title: item ? 'Ubah prompt' : 'Prompt baru',
    body: form,
    confirmText: item ? 'Simpan' : 'Tambah',
    onSubmit: async () => {
      const missing = validateRequired(form, ['title', 'template']);
      if (missing) throw new Error(missing);
      const values = readForm(form);
      const payload = {
        title: values.title,
        purpose: values.purpose,
        platform: values.platform,
        template: values.template,
        tags: values.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      };
      if (item) {
        await promptsRepo.update(item.id, payload);
        await auditRepo.append('prompt.update', 'aiPrompts', item.id, { title: payload.title });
      } else {
        const created = await promptsRepo.create(payload);
        await auditRepo.append('prompt.create', 'aiPrompts', created.id, { title: payload.title });
      }
    },
  });

  if (saved) {
    await load();
    renderPromptList();
    if (item && state.selected?.id === item.id) {
      state.selected = state.prompts.find((prompt) => prompt.id === item.id) || null;
      renderBuilder();
    }
    toast(item ? 'Prompt diperbarui.' : 'Prompt ditambahkan.', { type: 'ok' });
  }
}

async function deletePrompt(item) {
  const ok = await confirmDialog(
    `Prompt "${item.title}" akan dihapus.`,
    { title: 'Hapus prompt?', confirmText: 'Hapus', danger: true }
  );
  if (!ok) return;
  await promptsRepo.remove(item.id);
  await auditRepo.append('prompt.delete', 'aiPrompts', item.id, {});
  if (state.selected?.id === item.id) state.selected = null;
  await load();
  renderPromptList();
  renderBuilder();
  toast('Prompt dihapus.', { type: 'ok' });
}

async function copyPrompt() {
  if (!state.selected) return;
  const text = buildPrompt(state.selected);
  try {
    await navigator.clipboard.writeText(text);
    toast('Prompt disalin ke papan klip.', { type: 'ok' });
  } catch (error) {
    console.warn('[assistant] Gagal menyalin:', error);
    toast('Gagal menyalin. Salin manual dari kotak di atas.', { type: 'warn' });
  }
}

async function sendToAi() {
  if (!BACKEND_URL) {
    toast('Backend belum diisi. Isi BACKEND_URL di config/app-config.js lalu deploy Worker.', { type: 'warn', title: 'AI nonaktif' });
    return;
  }
  if (!state.selected) return;

  const prompt = buildPrompt(state.selected);
  const button = els.send;
  button.disabled = true;
  button.textContent = 'Mengirim…';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let status = 'error';
  let responseText = '';
  let errorMessage = '';

  try {
    const response = await fetch(`${BACKEND_URL.replace(/\/$/, '')}/ai/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, purpose: state.selected.purpose }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    responseText = data.text || data.result || '';
    if (!responseText) throw new Error('Respons kosong dari backend.');
    status = 'ok';
    renderResult(responseText);
    toast('Respons AI diterima.', { type: 'ok' });
  } catch (error) {
    errorMessage = error.name === 'AbortError' ? 'Waktu habis.' : (error.message || 'Gagal menghubungi backend.');
    renderResult(`Gagal: ${errorMessage}`);
    toast(errorMessage, { type: 'error', title: 'AI gagal' });
  } finally {
    clearTimeout(timeout);
    button.disabled = false;
    button.textContent = 'Kirim ke AI';

    try {
      await aiRequestsRepo.create({
        prompt,
        purpose: state.selected.purpose,
        status,
        response: responseText,
        error: errorMessage,
      });
      await auditRepo.append('ai.request', 'aiRequests', null, { status, purpose: state.selected.purpose });
      state.requests = (await aiRequestsRepo.list()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      renderHistory();
    } catch (error) {
      console.warn('[assistant] Gagal mencatat permintaan:', error);
    }
  }
}

/* ---------------------------------------------------------------- init */

export function initAssistant() {
  els.promptList = document.getElementById('assistant-prompt-list');
  els.promptSummary = document.getElementById('assistant-prompt-summary');
  els.builder = document.getElementById('assistant-builder');
  els.result = document.getElementById('assistant-result');
  els.history = document.getElementById('assistant-history');
  els.backend = document.getElementById('assistant-backend');
  els.send = document.getElementById('assistant-send');
  els.copy = document.getElementById('assistant-copy');

  renderBackendStatus();

  document.getElementById('assistant-new')?.addEventListener('click', () => openPromptForm(null));

  els.promptList?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.content-card');
    if (!button || !card) return;
    const item = state.prompts.find((row) => row.id === card.dataset.id);
    if (!item) return;
    if (button.dataset.action === 'use') {
      state.selected = item;
      state.values = {};
      renderPromptList();
      renderBuilder();
    }
    if (button.dataset.action === 'edit') openPromptForm(item);
    if (button.dataset.action === 'delete') deletePrompt(item);
  });

  els.copy?.addEventListener('click', copyPrompt);
  els.send?.addEventListener('click', sendToAi);

  if (!BACKEND_URL && els.send) {
    els.send.disabled = true;
    els.send.title = 'Isi BACKEND_URL di config/app-config.js untuk mengaktifkan.';
  }

  document.addEventListener('route:change', (event) => {
    if (event.detail?.name === 'ai-assistant') {
      load().then(() => {
        renderPromptList();
        renderBuilder();
        renderHistory();
        renderBackendStatus();
      });
    }
  });

  load().then(() => {
    renderPromptList();
    renderBuilder();
    renderHistory();
  });
}
